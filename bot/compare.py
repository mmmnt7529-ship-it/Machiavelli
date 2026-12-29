"""⚖️ قارن ميكا + 🔥 الأكثر سؤالًا + 🎯 متابعاتك بالسعر العادل (owner 2026-12-27: «تطوير قوي للعام + مخصوص لميكا برو»).

Compare = the same checked numbers as the fundamentals card (TradingView + Yahoo must agree, else the row says so),
side by side. Neutral: no «الأحسن», no winner, no advice. Free: 2 stocks; Pro: up to 4 + quality rows.
"""
from html import escape

from .symbols import px

FREE_N, PRO_N = 2, 4
FOOT = "\n\n<i>مقارنة أرقام من مصدرين متفقين، مش توصية بشرا أو بيع.</i>"


def _listed(chunk: str, sym) -> bool:
    """A ticker typed as-is that is a real EGX listing (all ~298, not only the bot's 141): «ICID» = exact."""
    from .phonetic import EGX_ALL
    c = chunk.strip().upper()
    return bool(sym) and c.isascii() and c.isalpha() and c == sym and c in EGX_ALL


def unknown_words(text: str, resolve, found: list[str]) -> list[str]:
    """Words of the request that didn't become a stock (to tell the member what wasn't understood)."""
    import re
    out = []
    for w in re.split(r"[\s,،/|]+", text):
        w = w.strip()
        if not w or w in ("و", "vs", "ضد", "مع"):
            continue
        s, e = resolve(w)
        if not (s and (e or _listed(w, s)) and s in found):
            out.append(w)
    return out


def split_syms(text: str, resolve) -> list[str]:
    """«COMI ETEL» / «التجاري الدولي و المصرية للاتصالات» / «COMI, ETEL» → tickers (unique, in order)."""
    import re
    t = re.sub(r"\s+(و|vs|ضد|مع)\s+", ",", " " + text.strip() + " ").strip()
    parts = [p.strip() for p in re.split(r"[,،/|]+", t) if p.strip()]
    if len(parts) == 1:   # «COMI ETEL» / «فوري جهينة»: best split = most stocks, fewest leftover words
        words = parts[0].split()
        best = {len(words): (0, 0, 0, [])}   # position → (stocks, -leftover, -segments, chunks)
        for i in range(len(words) - 1, -1, -1):
            opts = [(best[i + 1][0], best[i + 1][1] - 1, best[i + 1][2], best[i + 1][3])]   # leave word i unmatched
            for n in (1, 2, 3):
                if i + n > len(words):
                    break
                chunk = " ".join(words[i:i + n])
                sym, exact = resolve(chunk)
                exact = exact or _listed(chunk, sym)
                if sym and exact:
                    nxt = best[i + n]
                    opts.append((nxt[0] + 1, nxt[1], nxt[2] - 1, [chunk] + nxt[3]))
            best[i] = max(opts, key=lambda o: o[:3])
        parts = best[0][3]
    out = []
    for p in parts:
        s = resolve(p)[0]
        if s and s not in out:
            out.append(s)
    return out


def _v(x, fmt):
    return fmt.format(x) if x is not None else "—"


def text(ds: list[dict], pro: bool) -> str:
    syms = [d["sym"] for d in ds]
    head = " ⚖️ ".join(f"<b>{escape(d['sym'])}</b>" for d in ds)
    L = [f"⚖️ <b>قارن ميكا</b>: {head}", ""]
    L += [f"• <b>{escape(d['sym'])}</b>: {escape(d['name'])} (إغلاق {d['date']})" for d in ds]
    L.append("")

    def row(label, vals):
        L.append(f"📌 <b>{label}</b>")
        L.extend(f"   {escape(s)}: {v}" for s, v in zip(syms, vals))

    row("آخر سعر", [f"{px(d['price'])} ج" for d in ds])
    row("تغير آخر جلسة", [_v(d.get("chg"), "{:+.2f}٪") for d in ds])
    rng = []
    for d in ds:
        if d.get("hi") and d.get("lo") and d["hi"] > d["lo"]:
            pos = (d["price"] - d["lo"]) / (d["hi"] - d["lo"]) * 100
            rng.append(f"{px(d['lo'])} ← {px(d['hi'])} (السعر عند {pos:.0f}٪ من المدى)")
        else:
            rng.append("— (المصدرين مش متفقين)")
    row("مدى 52 أسبوع", rng)
    row("مكرر الربحية", [_v(d.get("pe"), "{:.1f}") if d.get("ni_ok")
                         else f"{d['pe_tv']:.1f} (TradingView بس، Yahoo لسه على ربع أقدم)" if d.get("pe_tv")
                         else "— (أرقام الربح مش متاحة)" for d in ds])
    row("عائد التوزيعات", [_v(d.get("yield"), "{:.1f}٪") for d in ds])
    row("نمو صافي الربح (سنوي)", [_v(d.get("ni_g"), "{:+.0f}٪") for d in ds])
    fr = []
    for d in ds:
        f = d.get("fair")
        if f:
            gap = (d["price"] / f["mid"] - 1) * 100
            fr.append(f"{px(f['low'])} – {px(f['high'])} · السعر {'أقل' if gap < 0 else 'أعلى'} من المتوسط بـ {abs(gap):.0f}٪")
        else:
            fr.append("— (مفيش تقدير متأكد)")
    row("نطاق السعر العادل (تقدير)", fr)
    if pro:
        tvk = (("return_on_equity", "العائد على حقوق الملكية", "{:.0f}٪"), ("net_margin", "هامش صافي الربح", "{:.0f}٪"),
               ("debt_to_equity", "الديون ÷ حقوق الملكية", "{:.2f}"), ("price_book_ratio", "السعر ÷ القيمة الدفترية", "{:.2f}"),
               ("current_ratio", "نسبة السيولة", "{:.2f}"))
        L += ["", "👑 <b>مؤشرات الجودة (ميكا برو، TradingView)</b>"]
        for k, lab, fmt in tvk:
            row(lab, [_v(d["tv"].get(k), fmt) for d in ds])
        from . import fundcard as FC
        med = []
        for d in ds:
            ms = sorted(v for _, v in FC.methods(d))
            if ms:
                n = len(ms)
                m = ms[n // 2] if n % 2 else (ms[n // 2 - 1] + ms[n // 2]) / 2
                med.append(f"{px(m)} ج (وسيط {n} طرق)")
            else:
                med.append("—")
        row("وسيط طرق التقييم", med)
    else:
        L += ["", f"👑 في ميكا برو: قارن لحد {PRO_N} أسهم مرة واحدة + العائد على حقوق الملكية والهوامش والديون ووسيط 6 طرق تقييم (/pro)"]
    L.append("\n«—» يعني الرقم مش متاح أو المصدرين مش متفقين عليه، فمش بنكتبه.")
    return "\n".join(L) + FOOT


HELP = ("⚖️ <b>قارن ميكا</b>\n\nابعت كلمة «قارن» وبعدها سهمين، كده:\n"
        "<code>قارن COMI ETEL</code>\nأو بالأسامي: «قارن التجاري الدولي و المصرية للاتصالات»\n\n"
        f"هتطلعلك الأرقام جنب بعض: السعر، المدى، المكرر، التوزيعات، نمو الربح، ونطاق السعر العادل.\n"
        f"👑 ميكا برو: لحد {PRO_N} أسهم + مؤشرات الجودة." + FOOT)


# ---------- 🔥 the most asked-about stocks in the bot (real counts of people) ----------

def trending(state: dict, day: str, yday: str, n: int = 10) -> list[tuple[str, int]]:
    cnt = {}
    for mine in (state.get("interest") or {}).get("asked", {}).values():
        for sym, d in mine.items():
            if d >= yday:
                cnt[sym] = cnt.get(sym, 0) + 1
    return sorted(cnt.items(), key=lambda x: -x[1])[:n]


def trending_text(rows: list[tuple[str, int]]) -> str:
    from .symbols import NAMES
    if not rows:
        return "🔥 لسه محدش سأل عن أسهم النهارده وامبارح. ابعت اسم أي سهم وهتبقى أول واحد 😄"
    L = ["🔥 <b>أكتر الأسهم اللي الناس سألت عنها في البوت</b>", "<i>آخر يومين، عدد الأشخاص مش عدد الرسايل</i>", ""]
    for i, (s, c) in enumerate(rows, 1):
        L.append(f"{i}. <b>{escape(s)}</b> {escape(NAMES.get(s, ''))}: {c} {'شخص' if c > 10 or c == 1 else 'أشخاص'}")
    L.append("\nدوس على أي سهم تحت علشان تشوف أرقامه المتأكدة.\n\n<i>كتر السؤال عن سهم مش معناه إنه هيطلع أو ينزل، ومش توصية.</i>")
    return "\n".join(L)


# ---------- 🎯 Pro: your watched / held stocks vs the fair-value range, once a day after the 180 list ----------

def fair_watch_text(state: dict, uid: int) -> str | None:
    rows = (state.get("fair") or {}).get("rows", {})
    k = str(uid)
    syms = list(dict.fromkeys(((state.get("users", {}).get(k) or {}).get("watch") or [])
                              + list((state.get("pf") or {}).get(k, {}))))
    mine = [rows[s] for s in syms if s in rows and rows[s].get("mid")]
    if not mine:
        return None
    mine.sort(key=lambda r: r["p"] / r["mid"])
    L = ["🎯 <b>متابعاتك ومحفظتك بالسعر العادل</b> · ميكا برو", f"<i>إغلاق {mine[0]['date']}، أرقام من مصدرين متفقين</i>", ""]
    for r in mine:
        gap = (r["p"] / r["mid"] - 1) * 100
        tag = " ⬇️ تحت أقل تقدير" if r["p"] < r["lo"] else (" ⬆️ فوق أعلى تقدير" if r["p"] > r["hi"] else "")
        L.append(f"• <b>{escape(r['sym'])}</b>: {px(r['p'])} ج · النطاق {px(r['lo'])}–{px(r['hi'])} · "
                 f"{'أقل' if gap < 0 else 'أعلى'} من المتوسط بـ {abs(gap):.0f}٪{tag}")
    missing = [s for s in syms if s not in rows]
    if missing:
        L.append(f"\nمفيش تقدير متأكد لـ: {escape(' '.join(missing[:10]))} (برا أكبر 180 أو المصدرين مش متفقين).")
    L.append("\n<i>النطاق تقدير على افتراضات مكتوبة في كارت كل سهم (/fund SYM)، مش هدف سعري ولا توصية.</i>")
    return "\n".join(L)
