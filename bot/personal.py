"""Per-user features: price alerts and a personal portfolio (kept in the encrypted state)."""
import logging
import re
from math import isfinite
from html import escape

import yfinance as yf

from .symbols import px
from .symbols import display

log = logging.getLogger(__name__)

MAX_ALERTS = 10
MAX_POSITIONS = 20


def prices(symbols: list[str]) -> dict[str, float]:
    """Latest price for each symbol. Yahoo's EGX close is often a session behind (2026-12-29: «السعر دلوقتي 127.61»
    when COMI was 126.50), so TradingView's price is used when it is tied to Yahoo's last close (same close, or
    Yahoo = TradingView's previous close, or two sessions back); otherwise Yahoo's close, as before."""
    y = _yahoo_prices(symbols)
    if not y:
        return y
    try:
        from .market import tv_snapshot, TV_TOL
        tv = tv_snapshot()
    except Exception:
        return y
    out = {}
    for s, yl in y.items():
        t = tv.get(s) if tv else None
        if t and yl:
            price, _chg, chg_abs, _vol = t
            back = getattr(tv, "back", {}).get(s, [])
            if (abs(price - yl) <= TV_TOL * yl or abs(price - chg_abs - yl) <= TV_TOL * yl
                    or (len(back) == 2 and abs(back[1][1] - yl) <= 0.005 * yl)):
                out[s] = float(price)
                continue
        out[s] = yl
    return out


def _yahoo_prices(symbols: list[str]) -> dict[str, float]:
    """Yahoo's latest close for each symbol (one batched request)."""
    syms = sorted({s.upper() for s in symbols})
    if not syms:
        return {}
    try:
        data = yf.download([f"{s}.CA" for s in syms], period="5d", interval="1d",
                           progress=False, auto_adjust=False, group_by="column")["Close"]
    except Exception:
        log.exception("price fetch failed")
        return {}
    if hasattr(data, "columns"):
        out = {}
        for col in data.columns:
            s = data[col].dropna()
            if len(s):
                out[str(col).removesuffix(".CA")] = float(s.iloc[-1])
        return out
    s = data.dropna()
    return {syms[0]: float(s.iloc[-1])} if len(s) else {}


def _num(x: str) -> float | None:
    try:
        n = float(x.replace(",", "").replace("٫", ".").replace("٬", ""))
        return n if isfinite(n) else None
    except (ValueError, OverflowError):
        return None


def positive(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and isfinite(x) and x > 0


# ---------- alerts ----------

def add_alert(state: dict, uid: int, sym: str, target: float) -> str:
    from . import pro
    if not positive(target):
        return "⚠️ سعر التنبيه لازم يكون رقم موجب."
    mine = [a for a in state["alerts"] if a["uid"] == uid]
    if any(a["sym"] == sym and abs(a["price"] - target) < 1e-9 for a in mine):
        return f"🔔 التنبيه ده موجود عندك بالفعل: {escape(sym)} عند {px(target)}\n\nشوف تنبيهاتك: /alerts"
    cap = pro.limit(state, uid, "alerts")
    if len(mine) >= cap:
        return f"⚠️ عندك {cap} تنبيهات بالفعل. امسح واحد من /alerts الأول." + pro.upsell(state, uid, "alerts")
    now = prices([sym]).get(sym)
    if not positive(now):
        return f"⚠️ مش لاقي سعر للسهم {escape(sym)}. اتأكد من الكود."
    direction = "up" if target > now else "down"
    state["alerts"].append({"uid": uid, "sym": sym, "price": target, "dir": direction})
    arrow = "⬆️ يطلع لـ" if direction == "up" else "⬇️ ينزل لـ"
    return (f"🔔 تمام! هبعتلك أول ما <b>{escape(display(sym))} ({sym})</b> {arrow} {px(target)}\n"
            f"السعر دلوقتي: {now:,.2f}\n\nشوف كل تنبيهاتك: /alerts")


def list_alerts(state: dict, uid: int) -> tuple[str, list[tuple[int, str]]]:
    """Text + [(global index, label)] for delete buttons."""
    rows = [(i, a) for i, a in enumerate(state["alerts"]) if a["uid"] == uid]
    if not rows:
        return ("🔕 مفيش تنبيهات.\n\nعلشان تعمل تنبيه اكتب مثلًا:\n<code>نبهني COMI 90</code>\n"
                "وأنا أبعتلك أول ما السهم يوصل للسعر ده."), []
    lines = ["🔔 <b>تنبيهاتك:</b>", ""]
    btns = []
    for i, a in rows:
        arrow = "⬆️" if a["dir"] == "up" else "⬇️"
        lines.append(f"{arrow} {a['sym']} عند {a['price']:,.2f}")
        btns.append((i, f"🗑 {a['sym']} {a['price']:,.2f}"))
    lines += ["", "دوس على التنبيه علشان تمسحه 👇"]
    return "\n".join(lines), btns


def due_alerts(state: dict) -> list[tuple[int, str]]:
    """Check all alerts; remove the triggered ones and return (uid, message)."""
    if not state["alerts"]:
        return []
    from .market import tv_quote, cairo_today, PRICE_TOL
    now = prices([a["sym"] for a in state["alerts"]])
    fired, keep, checked = [], [], {}

    def crossed(a, p):
        return p is not None and (p >= a["price"] if a["dir"] == "up" else p <= a["price"])

    for a in state["alerts"]:
        p = now.get(a["sym"])
        hit = crossed(a, p)
        if hit:  # confirm with a second, separate fetch before alerting anyone
            if a["sym"] not in checked:   # a separate TradingView fetch: today's bar, traded, same price
                q = tv_quote(a["sym"])
                checked[a["sym"]] = (q["close"],) if q and q["day"] == cairo_today() and q["volume"] > 0 else None
            c = checked[a["sym"]]
            hit = bool(c and abs(c[0] - p) <= PRICE_TOL * p and crossed(a, c[0]))
            if not hit:
                log.warning("alert %s %s held back: second check didn't confirm", a["sym"], a["price"])
        if hit:
            word = "وصل" if a["dir"] == "up" else "نزل لـ"
            fired.append((a["uid"], f"🚨 <b>تنبيه!</b>\n\n{escape(display(a['sym']))} ({a['sym']}) "
                                    f"{word} {px(a['price'])}\n💵 السعر دلوقتي: <b>{px(p)}</b>"))
        else:
            keep.append(a)
    state["alerts"] = keep
    return fired


# ---------- portfolio ----------

def buy(state: dict, uid: int, sym: str, qty: float, price: float) -> str:
    from . import pro
    if not positive(qty) or not positive(price):
        return "⚠️ الكمية والسعر لازم يكونوا أرقام موجبة ومنتهية."
    pf = state["pf"].setdefault(str(uid), {})
    cap = pro.limit(state, uid, "positions")
    if sym not in pf and len(pf) >= cap:
        return f"⚠️ محفظتك فيها {cap} سهم بالفعل." + pro.upsell(state, uid, "positions")
    q0, p0 = pf.get(sym, [0, 0])
    q = q0 + qty
    avg = (q0 * p0 + qty * price) / q
    if not positive(q) or not positive(avg) or not positive(q * avg):
        return "⚠️ الكمية أو إجمالي التكلفة أكبر من النطاق المدعوم."
    pf[sym] = [q, avg]
    return (f"✅ اتضاف لمحفظتك: {qty:,.0f} سهم {escape(display(sym))} ({sym}) بسعر {px(price)}\n"
            f"متوسط سعرك دلوقتي: {pf[sym][1]:,.2f} · الكمية: {q:,.0f}\n\nشوف محفظتك: /portfolio")


def sell(state: dict, uid: int, sym: str, qty: float | None) -> str:
    pf = state["pf"].get(str(uid), {})
    if sym not in pf:
        return f"⚠️ {sym} مش في محفظتك."
    if qty is not None and (not positive(qty) or qty > pf[sym][0]):
        return "⚠️ كمية البيع لازم تكون أكبر من صفر ومش أكتر من اللي في محفظتك."
    if qty is None or qty == pf[sym][0]:
        del pf[sym]
        return f"🗑 اتشال {sym} من محفظتك."
    pf[sym][0] -= qty
    return f"✅ اتشال {qty:,.0f} سهم من {sym}. الباقي: {pf[sym][0]:,.0f}"


def portfolio_text(state: dict, uid: int) -> str | None:
    pf = state["pf"].get(str(uid), {})
    if not pf:
        return None
    now = prices(list(pf))
    lines = ["💼 <b>محفظتك:</b>", ""]
    cost_t = value_t = covered_cost = 0.0
    missing = []
    for sym, (q, avg) in sorted(pf.items()):
        p = now.get(sym)
        cost = q * avg
        cost_t += cost
        if not positive(p):
            lines.append(f"⚪ {sym}: {q:,.0f} × {avg:,.2f} (السعر مش متاح؛ خارج التقييم)")
            missing.append(sym)
            continue
        covered_cost += cost
        val = q * p
        value_t += val
        pl = val - cost
        pct = pl / cost * 100 if cost else 0
        icon = "🟢" if pl > 0 else "🔴" if pl < 0 else "⚪"
        lines.append(f"{icon} <b>{sym}</b> {q:,.0f} سهم · شراء {px(avg)} ← {px(p)}\n"
                     f"      ربح/خسارة: {pl:+,.0f} ج ({pct:+.1f}%)")
    tot = value_t - covered_cost
    pct = tot / covered_cost * 100 if covered_cost else 0
    icon = "🟢" if tot > 0 else "🔴" if tot < 0 else "⚪"
    if missing:
        lines += ["", f"⚠️ تقييم جزئي: {len(pf)-len(missing)}/{len(pf)} أسهم. التكلفة الكلية {cost_t:,.0f} ج."]
        if covered_cost:
            lines += [f"قيمة الجزء المتاح بس: {value_t:,.0f} ج · تكلفته {covered_cost:,.0f} ج",
                      f"{icon} نتيجة الجزء المتاح: {tot:+,.0f} ج ({pct:+.1f}%)"]
        lines.append("مفيش قيمة أو ربح/خسارة إجمالية مؤكدة لحد ما الأسعار الناقصة تتوفر.")
    else:
        lines += ["", f"💰 القيمة: <b>{value_t:,.0f}</b> ج · التكلفة: {cost_t:,.0f} ج",
                  f"{icon} <b>الإجمالي: {tot:+,.0f} ج ({pct:+.1f}%)</b>"]
    lines += ["", "<i>الأسعار آخر بيانات متاحة، ممكن تكون متأخرة. ضيف: اشتريت 100 COMI ب 85 · شيل: بعت COMI</i>"]
    return "\n".join(lines)


# ---------- free-text parsing ----------

SYM_RE = r"([A-Za-z]{3,5})"
NUM_RE = r"([\d.,٫]+)"


def _clean(text: str) -> str:
    return re.sub(r"^/\w+(@\w+)?\s*", "", text.strip())


def _nums(text: str) -> list[float | None]:
    # Preserve zero/negative entries so a mistyped quantity cannot turn into
    # the no-quantity command (which deliberately removes the whole position).
    return [_num(x.replace("−", "-")) for x in re.findall(r"[-−+]?\d[\d.,٫٬]*", text)]


def parse_alert(text: str) -> tuple[str, float] | None:
    """'نبهني COMI 90' / 'نبهني لو جلاكسو وصل 90' / '/alert COMI 90'."""
    from .symbols import resolve
    text = _clean(text)
    sym, exact = resolve(re.sub(r"[-−+]?\d[\d.,٫٬]*", " ", text))
    nums = _nums(text)
    return (sym, nums[0]) if sym and exact and len(nums) == 1 and positive(nums[0]) else None


def parse_buy(text: str) -> tuple[str, float, float] | None:
    """'اشتريت 100 COMI ب 85' / 'اشتريت 100 سهم طلعت مصطفى بسعر 55' / '/buy COMI 100 85'."""
    from .symbols import resolve
    text = _clean(text)
    sym, exact = resolve(re.sub(r"[-−+]?\d[\d.,٫٬]*", " ", text))
    nums = _nums(text)
    return (sym, nums[0], nums[1]) if sym and exact and len(nums) == 2 and all(positive(n) for n in nums) else None


def parse_sell(text: str) -> tuple[str, float | None] | None:
    """'بعت COMI' / 'بعت 20 سهم جهينة'."""
    from .symbols import resolve
    text = _clean(text)
    sym, exact = resolve(re.sub(r"[-−+]?\d[\d.,٫٬]*", " ", text))
    nums = _nums(text)
    if not sym or not exact or len(nums) > 1 or (nums and not positive(nums[0])):
        return None
    return sym, nums[0] if nums else None


# ---------- daily changes for many symbols ----------

def day_changes(symbols: list[str]) -> dict[str, tuple[float, float]]:
    """symbol -> (last price, % change today) in one batched request."""
    syms = sorted({s.upper() for s in symbols})
    if not syms:
        return {}
    try:
        data = yf.download([f"{s}.CA" for s in syms], period="10d", interval="1d",
                           progress=False, auto_adjust=False, group_by="column")["Close"]
    except Exception:
        log.exception("change fetch failed")
        return {}
    from .market import cairo_today
    today = cairo_today()  # "moving today" must use today's bar, never the last close
    cols = data.columns if hasattr(data, "columns") else [syms[0]]
    out = {}
    for col in cols:
        s = (data[col] if hasattr(data, "columns") else data).dropna()
        if len(s) >= 2 and s.iloc[-2] and s.index[-1].strftime("%Y-%m-%d") == today:
            out[str(col).removesuffix(".CA")] = (float(s.iloc[-1]), (float(s.iloc[-1]) / float(s.iloc[-2]) - 1) * 100)
    return out


def confirm_move(sym: str, last: float, pct: float) -> bool:
    """A big-move heads-up goes out only if a second, separate fetch shows the same numbers FOR TODAY.
    2026-12-28 (owner: «الشرقية طلع امبارح وعمل إشعار تاني النهارده»): the second look used to be Yahoo again, with no
    date check, and Yahoo often labels yesterday's EGX bar as today's, so yesterday's move went out as today's.
    Now the second look is TradingView's own bar, which carries its session date: it must be today's, have volume,
    and show the same price and change."""
    from .market import MAX_DAY_MOVE, tv_live_ok
    return abs(pct) <= MAX_DAY_MOVE and tv_live_ok(sym, last, pct)
