"""🧲 Owner-only lead finder: public Telegram channels/groups about the Egyptian stock market.

Starts from known public channels, reads only their public t.me pages, keeps the Egypt-stock ones and follows the
channels they mention. Stores what the page itself publishes (name, size, description, contact handle in the
description). It never messages anyone: the owner writes to each person himself.
"""
import html
import logging
import re
import time
from datetime import datetime, timezone

log = logging.getLogger("leads")

SEEDS = ["sharkborsa", "TheBosla", "Borsa_Daily", "bursa_academy_channel", "nourabdalwahab2", "lokafree",
         "kashifindex", "egxtiks", "+2gLjv2idz-gzN2I8"]   # each looked at by hand
PAGES = 25          # channels read per search
MIN_SIZE = 200
STALE_DAYS = 30
MAX_QUEUE = 400
NAME = re.compile(r"^(?:[A-Za-z][A-Za-z0-9_]{4,31}|\+[A-Za-z0-9_-]{12,24})$")   # @name or a public invite link
SKIP = {"share", "joinchat", "addstickers", "proxy", "telegram", "iv", "login", "setlanguage", "contact", "addlist", "boost"}
EGYPT = re.compile(r"البورص[ةه] المصري[ةه]|بورص[ةه] مصر|[اأ]سهم مصري[ةه]|[اأ]لاسهم المصري[ةه]|الأسهم المصري[ةه]|السوق المصر[يى]|للاسواق المصري[ةه]|\bEGX\s?\d*\b|egyptian (?:stock|exchange)", re.I)
TICKER = re.compile(r"\b(?:COMI|TMGH|FWRY|HRHO|ABUK|SWDY|EAST|ETEL|EFIH|AMOC|SKPC|ESRS|ORAS|PHDC|MNHD|JUFO|CCAP|BTFH|HELI|EKHO|ISPH|ORWE)\b")
COMPANY = re.compile(r"طلعت مصطف[ىي]|بالم هيلز|حديد عز|هيرم[يى]س|[اأ]بو ?قير|التجار[يى] الدول[يى]|السويد[يى] اليكتريك|مدين[ةه] مصر|"
                     r"المصري[ةه] للاتصالات|موبكو|سيد[يى] كرير|القلع[ةه] القابض[ةه]|[اأ]وراسكوم|بلتون|جهين[ةه]")
PAID = re.compile(r"\bVIP\b|اشتراك|الاشتراك|باق[ةه]|فودافون كاش|انستا ?باي|instapay", re.I)


def _get(url: str) -> str:
    import requests
    r = requests.get(url, timeout=15, headers={"Accept-Language": "en"})
    r.raise_for_status()
    return r.text


def _text(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s)
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def _div(page: str, cls: str) -> str:
    m = re.search(rf'<div class="[^"]*\b{cls}\b[^"]*"[^>]*>(.*?)</div>', page, re.S)
    return m.group(1) if m else ""


def _size(s: str) -> int:
    m = re.search(r"([\d.,\s\u00a0]+)([KM]?)\s*(?:subscriber|member)", _text(s), re.I)
    if not m:
        return 0
    n = re.sub(r"[\s\u00a0,]", "", m.group(1))
    try:
        return int(float(n) * {"": 1, "K": 1000, "M": 1_000_000}[m.group(2).upper()])
    except ValueError:
        return 0


def links(page: str) -> list[str]:
    """Public usernames linked in a page (posts, forwards, description)."""
    out = []
    for n in re.findall(r"(?:https?://)?\b(?:t|telegram)\.me/(?:s/)?(\+[A-Za-z0-9_-]{12,24}|[A-Za-z][A-Za-z0-9_]{4,31})(?![A-Za-z0-9_-])", page):
        if n.lower() not in SKIP and not n.lower().endswith("bot"):
            out.append(n)
    return list(dict.fromkeys(out))


def parse(name: str, about: str, posts: str = "") -> dict | None:
    """One lead from the public page (+ the channel's public posts); None if it isn't a sized channel/group."""
    extra = _text(_div(about, "tgme_page_extra"))
    size = _size(extra)
    if not size:
        return None         # a person, a bot, or a name that doesn't exist
    title = _text(_div(about, "tgme_page_title"))
    desc_html = _div(about, "tgme_page_description")
    desc = _text(desc_html)
    body = "\n".join(_text(x) for x in re.findall(
        r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', posts, re.S))
    dates = re.findall(r'<time datetime="([^"]+)"', posts)
    head = f"{title}\n{desc}"
    score = 3 * len(EGYPT.findall(head)) + min(6, len(EGYPT.findall(body))) + min(6, len(set(TICKER.findall(body + head)) | set(COMPANY.findall(body + head))))
    contacts = [c for c in dict.fromkeys(re.findall(r"@([A-Za-z][A-Za-z0-9_]{4,31})", desc) + links(desc_html))
                if c.lower() != name.lower()]
    return {"u": name, "title": title[:80], "size": size, "kind": "group" if "member" in extra.lower() else "channel",
            "desc": desc[:200], "contact": contacts[:2], "score": score, "paid": bool(PAID.search(head + body)),
            "last": max(dates)[:10] if dates else ""}


def good(r: dict, forced: bool = False) -> bool:
    """`forced` = a seed or a channel the owner added himself: its topic is already known."""
    if (r["score"] < 3 and not forced) or r["size"] < MIN_SIZE:
        return False
    if r["last"]:
        age = datetime.now(timezone.utc).date() - datetime.strptime(r["last"], "%Y-%m-%d").date()
        return age.days <= STALE_DAYS
    return True


def S(state: dict) -> dict:
    d = state.setdefault("leads", {})
    d.setdefault("rows", {})     # username (lower) -> lead + "st": new / shown / done / no
    d.setdefault("queue", list(SEEDS))
    d.setdefault("seen", [])
    d.setdefault("mine", [])     # names the owner added himself
    d.setdefault("day", "")
    return d


def add(state: dict, text: str) -> int:
    """The owner can feed it any channel he sees: links or @names."""
    d, n = S(state), 0
    for u in links(text) + re.findall(r"@([A-Za-z][A-Za-z0-9_]{4,31})", text):
        if u.lower() in d["seen"]:
            d["seen"].remove(u.lower())
        if u.lower() not in d["rows"] and u.lower() not in [q.lower() for q in d["queue"]]:
            d["queue"].insert(0, u)
            d["mine"] = (d["mine"] + [u.lower()])[-300:]
            n += 1
    return n


def spotted(state: dict, page: str) -> None:
    """Channels advertised in our groups (posts the anti-spam deletes): candidates, checked like any other."""
    d = S(state)
    known = set(d["seen"]) | set(d["rows"]) | {q.lower() for q in d["queue"]}
    d["queue"] = ([u for u in links(page) if u.lower() not in known] + d["queue"])[:MAX_QUEUE]


def crawl(queue: list[str], seen: list[str], own: set[str], mine: list[str] = (), pages: int = PAGES, get=_get,
          pause: float = 1.0) -> dict:
    """Runs in a thread on copies: the state itself is only changed on the event loop (`merge`)."""
    queue, seen_set = list(queue), {s.lower() for s in seen} | {o.lower() for o in own}
    known = {x.lower() for x in SEEDS} | set(mine)
    rows, done, read, failed = [], [], 0, 0
    while queue and read < pages and failed < 5:
        u = queue.pop(0)
        if not NAME.match(u) or u.lower() in seen_set:
            continue
        seen_set.add(u.lower())
        read += 1
        try:
            about = get(f"https://t.me/{u}")
            posts = get(f"https://t.me/s/{u}") if "subscriber" in about else ""
        except Exception as e:
            failed += 1
            log.warning("lead page %s failed: %s", u, type(e).__name__)
            continue            # not marked done: tried again next time
        done.append(u.lower())
        r = parse(u, about, posts)
        if r and good(r, u.lower() in known):
            rows.append(r)
        if r and (r["score"] >= 3 or u.lower() in known):      # only Egypt-stock channels lead to more of the same
            queue += [x for x in links(_div(about, "tgme_page_description") + posts) if x.lower() not in seen_set]
        time.sleep(pause)
    return {"rows": rows, "done": done, "queue": list(dict.fromkeys(queue))[:MAX_QUEUE], "read": read, "failed": failed}


def merge(state: dict, res: dict) -> int:
    d, n = S(state), 0
    d["seen"] = (d["seen"] + [x for x in res["done"] if x not in d["seen"]])[-3000:]
    seen = set(d["seen"])
    # names the owner added while the search was running stay in the queue
    d["queue"] = [q for q in dict.fromkeys(d["queue"] + res["queue"]) if q.lower() not in seen][:MAX_QUEUE]
    for r in res["rows"]:
        k = r["u"].lower()
        if k not in d["rows"]:
            n += 1
        d["rows"][k] = {**r, "st": d["rows"].get(k, {}).get("st", "new")}
    return n


def nxt(state: dict, n: int = 5) -> list[dict]:
    """The best leads not handled yet: never-shown first, then groups/paid ones, then size."""
    rows = [r for r in S(state)["rows"].values() if r["st"] in ("new", "shown")]
    rows.sort(key=lambda r: (r["st"] != "new", not r["paid"], -r["size"]))
    return rows[:n]


def message(r: dict, bot_username: str) -> str:
    return (f"أهلًا، أنا صاحب بوت ميكافيلي البورصة. شفت «{r['title']}» وعجبني اهتمامكم بالبورصة المصرية. "
            + ("البوت بيرد على أسئلة الأعضاء عن الأسهم بأرقام متراجعة من مصدرين، وبينزل ملخص الجلسة بعد القفل، "
               "وبيمسح الإعلانات. إضافته مجانية" if r["kind"] == "group" else
               "البوت بينزل في القناة ملخص الجلسة بعد القفل وتحركات الأسهم بأرقام متراجعة من مصدرين. إضافته مجانية")
            + ("، ولو عندكم 300 عضو أو أكتر ليك 30 يوم ميكا برو هدية" if r["size"] >= 300 else "")
            + f". تحب تجربه؟ t.me/{bot_username}")


def card(r: dict, bot_username: str) -> str:
    e = html.escape
    who = " · ".join("@" + c for c in r["contact"]) or "مش مكتوب، ادخل واسأل عن الأدمن"
    return (f"🧲 <b>{e(r['title'])}</b>\nt.me/{r['u']}\n"
            f"{'👥 جروب' if r['kind'] == 'group' else '📢 قناة'} · {r['size']:,} "
            f"{'عضو' if r['kind'] == 'group' else 'مشترك'}"
            + (" · 💰 غالبًا فيه اشتراك مدفوع" if r["paid"] else "")
            + (f"\n🕒 آخر بوست: {r['last']}" if r["last"] else "")
            + f"\n📩 حسابات مكتوبة في الوصف: {e(who)}"
            + f"\n\nرسالة جاهزة (دوس تتنسخ، وزود سطر من عندك):\n<code>{e(message(r, bot_username))}</code>")


def mark(state: dict, u: str, st: str) -> bool:
    r = S(state)["rows"].get(u.lower())
    if r:
        r["st"] = st
    return bool(r)


def summary(state: dict) -> str:
    d = S(state)
    c = [r["st"] for r in d["rows"].values()]
    return (f"🧲 <b>عملاء محتملين</b>\nلقينا {len(c)} · مستنيين {c.count('new') + c.count('shown')} · "
            f"كلمتهم {c.count('done')} · استبعدتهم {c.count('no')}\nلسه هيتفحص: {len(d['queue'])} قناة\n\n"
            "تضيف قناة شفتها: <code>/leads t.me/اسم_القناة</code>")
