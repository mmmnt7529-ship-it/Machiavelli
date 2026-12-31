"""🧮 The workshop's sums (bot/workshop.py): plain functions, Decimal inside, nothing fetched and nothing guessed. A missing input
gives None or a named reason, never a filled-in number. Rounding belongs to the screens. Tests: tests/test_wcalc.py"""
from __future__ import annotations

from decimal import Decimal as D
from statistics import median

ZERO = D(0)


def d(x) -> D:
    try:
        value = x if isinstance(x, D) else D(str(x))
    except (ValueError, ArithmeticError, TypeError):
        raise ValueError("رقم مش صالح") from None
    if not value.is_finite():
        raise ValueError("رقم مش منتهي")
    return value


# ---------- order book ----------

def fill(levels: list[tuple], qty, side: str = "sell", limit=None, cumulative: bool = False) -> dict:
    """Walks the visible book. side "sell" takes the bids from the highest, "buy" the asks from the lowest. levels = [(qty, price)].
    cumulative: each quantity already includes the better levels. Nothing is assumed beyond what is visible."""
    if side not in ("buy", "sell"):
        raise ValueError("العملية لازم تكون شراء أو بيع")
    qty = d(qty)
    book: dict[D, D] = {}
    for q, p in levels:
        q, p = d(q), d(p)
        if q <= 0 or p <= 0:
            raise ValueError("كل كمية وسعر لازم يكونوا أكبر من صفر")
        if cumulative and p in book:
            raise ValueError("السعر متكرر في كميات تراكمية")
        book[p] = book.get(p, ZERO) + q
    if qty <= 0:
        raise ValueError("الكمية لازم تكون أكبر من صفر")
    rows = sorted(book.items(), reverse=side == "sell")
    if cumulative:
        out, seen = [], ZERO
        for p, q in rows:
            if q < seen:
                raise ValueError("الكميات التراكمية لازم تزيد كل ما تبعد عن أفضل سعر")
            out.append((p, q - seen))
            seen = q
        rows = out
    lim = None if limit is None else d(limit)
    left, cash, used = qty, ZERO, []
    for p, q in rows:
        if lim is not None and (p < lim if side == "sell" else p > lim):
            break
        take = min(left, q)
        if take > 0:
            used.append((take, p))
            cash += take * p
            left -= take
        if not left:
            break
    done = qty - left
    best = rows[0][0] if rows else None
    return {"done": done, "left": left, "cash": cash, "avg": cash / done if done else None, "best": best, "used": used,
            "visible": sum((q for _, q in rows), ZERO), "slip": abs(best * done - cash) if done else ZERO}


# ---------- corporate actions ----------

def split(qty, avg, new, old) -> dict:
    """`new` shares for every `old`. Bonus shares 1 for 4 = split(…, 5, 4). The position's value is held constant by definition."""
    qty, avg, new, old = d(qty), d(avg), d(new), d(old)
    if min(qty, new, old) <= 0 or avg < 0:
        raise ValueError("الأرقام لازم تكون أكبر من صفر")
    raw = qty * new / old
    whole = D(int(raw))
    return {"raw": raw, "qty": whole, "frac": raw - whole, "avg": avg * old / new, "cost": qty * avg, "factor": old / new}


def rights_for(shares, issue, old_total) -> D:
    shares, issue, old_total = map(d, (shares, issue, old_total))
    if old_total <= 0 or issue <= 0 or not 0 <= shares <= old_total:
        raise ValueError("بيانات الحقوق وإجمالي الأسهم مش صالحة")
    return shares * issue / old_total


def rights(count, use, price, fee_in_price=True, fee=0, right_price=None, shares=0, old_total=None, issue=None) -> dict:
    """Use `use` of `count` rights and sell the rest. A sold right never also becomes a share."""
    count, use, shares = d(count), d(use), d(shares)
    if not 0 <= use <= count:
        raise ValueError("اللي هتستعمله لازم يكون بين صفر وعدد الحقوق")
    price, fee = d(price), d(fee)
    if shares < 0 or price <= 0 or fee < 0 or (right_price is not None and d(right_price) < 0):
        raise ValueError("قيمة الاكتتاب والرسوم والأسهم مش صالحة")
    if (old_total is None) != (issue is None):
        raise ValueError("محتاج إجمالي الأسهم وعدد الإصدار مع بعض")
    if old_total is not None and (d(old_total) <= 0 or d(issue) <= 0 or shares > d(old_total)):
        raise ValueError("بيانات رأس المال مش صالحة")
    each = price + (ZERO if fee_in_price else fee)
    sold = count - use
    out = {"use": use, "sold": sold, "pay": use * each, "each": each, "get": None if right_price is None else sold * d(right_price), "shares": shares + use}
    if old_total and issue:
        out["pct0"] = shares / d(old_total) * 100
        out["pct1"] = (shares + use) / (d(old_total) + d(issue)) * 100
    return out


def terp(cum_price, old_total, issue, price) -> dict:
    """Theoretical price after the rights and value of one right, from the last price WITH the right."""
    p, o, n, s = d(cum_price), d(old_total), d(issue), d(price)
    if min(p, o, n, s) <= 0:
        raise ValueError("السعر وإجمالي الأسهم والإصدار لازم يكونوا أكبر من صفر")
    t = (p * o + s * n) / (o + n)
    return {"after": t, "right": max(ZERO, t - s)}


# ---------- ownership and per-share profit ----------

def stake(sh0, tot0, sh1, tot1) -> dict:
    sh0, tot0, sh1, tot1 = map(d, (sh0, tot0, sh1, tot1))
    if min(tot0, tot1) <= 0 or not 0 <= sh0 <= tot0 or not 0 <= sh1 <= tot1:
        raise ValueError("نسبة الملكية أو إجمالي الأسهم مش صالح")
    a, b = sh0 / tot0 * 100, sh1 / tot1 * 100
    # what the share would be had only the total changed: the rest is his own buying or selling
    mid = sh0 / tot1 * 100
    return {"p0": a, "p1": b, "pp": b - a, "shares": sh1 - sh0, "dilution": mid - a, "own": b - mid}


def growth(new, old) -> D | None:
    """% change, or None when the base is zero or negative (then only the difference means something)."""
    if new is None or old is None or d(old) <= 0:
        return None
    return (d(new) / d(old) - 1) * 100


def eps(p0, s0, p1, s1) -> dict:
    p0, s0, p1, s1 = map(d, (p0, s0, p1, s1))
    if min(s0, s1) <= 0:
        raise ValueError("متوسط الأسهم لازم يكون أكبر من صفر")
    e0, e1 = p0 / s0, p1 / s1
    return {"e0": e0, "e1": e1, "profit": growth(p1, p0), "eps": growth(e1, e0), "shares": growth(s1, s0)}


def profit_bridge(rev0, ni0, rev1, ni1) -> dict | None:
    """Change in net profit = sales effect (at the old margin) + margin effect (on the new sales). They add up exactly."""
    if None in (rev0, ni0, rev1, ni1) or d(rev0) <= 0 or d(rev1) <= 0:
        return None
    r0, n0, r1, n1 = map(d, (rev0, ni0, rev1, ni1))
    m0, m1 = n0 / r0, n1 / r1
    return {"m0": m0 * 100, "m1": m1 * 100, "sales": (r1 - r0) * m0, "margin": r1 * (m1 - m0), "total": n1 - n0}


# ---------- average cost ----------

def lots(buys: list[tuple], sell=None, sell_price=None, method: str | None = None, fees=0, now=None) -> dict:
    """buys = [(qty, price)] in order. A partial sale needs the broker's method: "avg" or "fifo"; without it → need="method"."""
    b = [(d(q), d(p)) for q, p in buys]
    if not b or any(q <= 0 or p <= 0 for q, p in b):
        raise ValueError("كل كمية وسعر لازم يكونوا أكبر من صفر")
    fees, qty = d(fees), sum(q for q, _ in b)
    if fees < 0 or (sell_price is not None and d(sell_price) <= 0) or (now is not None and d(now) <= 0):
        raise ValueError("الرسوم أو السعر مش صالح")
    raw = sum(q * p for q, p in b)
    cost = raw + fees
    out = {"qty": qty, "raw": raw / qty, "avg": cost / qty, "cost": cost, "fees": fees, "even": cost / qty, "realized": None, "open": None, "need": None}
    s = ZERO if sell is None else d(sell)
    if not 0 <= s <= qty:
        raise ValueError("كمية البيع لازم تكون بين صفر واللي معاك")
    if s > 0:
        same = len({p for _, p in b}) == 1 or s == qty
        if method not in ("avg", "fifo") and not same:
            return out | {"need": "method"}
        if method == "fifo" and not same:
            left, c = s, ZERO
            for q, p in b:
                take = min(left, q)
                c += take * (p + fees * p / raw)          # buying fees follow the value of each lot
                left -= take
        else:
            c = cost / qty * s
        rest = qty - s
        out |= {"qty": rest, "cost": cost - c, "avg": (cost - c) / rest if rest else None, "even": (cost - c) / rest if rest else None, "sold": s}
        if sell_price is not None:
            out["realized"] = s * d(sell_price) - c
    if now is not None and out["qty"]:
        out["open"] = out["qty"] * d(now) - out["cost"]
    return out


# ---------- volume ----------

def without_biggest(total, biggest, med_total=None, med_rest=None) -> dict:
    """«شيل أكبر صفقة»: today's rest is compared with the same rest on other days, never with their whole total."""
    t, b = d(total), d(biggest)
    if t <= 0 or b < 0 or b > t:
        raise ValueError("أكبر صفقة لازم تكون أصغر من أو تساوي الإجمالي")
    return {"share": b / t * 100, "rest": t - b, "raw_x": t / d(med_total) if med_total else None, "rest_x": (t - b) / d(med_rest) if med_rest else None}


def same_time(today: list[tuple[str, float]], past: list[list[tuple[str, float]]], need: int = 10, keep: int = 20) -> dict:
    """Volume so far against the median of the same clock time on earlier sessions. Each session = [("HH:MM", volume)], completed bars only."""
    if not today:
        return {"x": None, "n": 0, "why": "مفيش فترات مكتملة النهارده"}
    end = max(t for t, _ in today)
    now = sum((d(v) for _, v in today), ZERO)
    ok, bad = [], 0
    for s in past[-keep:]:
        if not s or max(t for t, _ in s) < end:          # a short or halted session has no comparable moment
            bad += 1
            continue
        v = sum((d(v) for t, v in s if t <= end), ZERO)
        if v > 0:
            ok.append(v)
        else:
            bad += 1
    if len(ok) < need:
        return {"x": None, "n": len(ok), "bad": bad, "end": end, "now": now, "why": f"العينة {len(ok)} جلسة بس، والحد الأدنى {need}"}
    return {"x": now / median(ok), "n": len(ok), "bad": bad, "end": end, "now": now, "why": ""}


def concentration(bars: list[tuple]) -> dict | None:
    """bars = [(price, volume)] of one session. The biggest bar's and five biggest bars' share of the traded value (bars, not trades)."""
    v = sorted((d(p) * d(q) for p, q in bars if q and p), reverse=True)
    t = sum(v, ZERO)
    if not t:
        return None
    return {"top1": v[0] / t * 100, "top5": sum(v[:5], ZERO) / t * 100, "active": len(v), "total": t}


# ---------- breakouts ----------

def breakouts(rows: list[tuple], window: int = 20, margin=0, hold: int = 5) -> dict | None:
    """rows = [(day, high, low, close)] of COMPLETED sessions, oldest first. Level = highest high of the `window` sessions BEFORE the day.
    States: touch (reached it), wick (went above, closed under), close (closed above + margin). Past closes above are followed `hold`
    sessions without overlap; only what was known that day is used for the level."""
    if len(rows) < window + 2:
        return None
    m = d(margin) / 100
    hi, lo, cl = [d(r[1]) for r in rows], [d(r[2]) for r in rows], [d(r[3]) for r in rows]

    def level(i):
        return max(hi[i - window:i])
    n = len(rows) - 1
    lv = level(n)
    state = "close" if cl[n] > lv * (1 + m) else "wick" if hi[n] > lv else "touch" if hi[n] == lv else "below"
    out = {"level": lv, "state": state, "day": rows[n][0], "low": min(lo[n - window + 1:n + 1]), "last": cl[n], "since": None}
    # the most recent close above its own level, and whether it is still alive
    for i in range(n, max(window, n - 60) - 1, -1):
        if cl[i] > level(i) * (1 + m) and not cl[i - 1] > level(i) * (1 + m):
            back = next((j for j in range(i + 1, n + 1) if cl[j] < level(i)), None)
            out["since"] = {"day": rows[i][0], "level": level(i), "lived": (back if back is not None else n) - i, "back": rows[back][0] if back is not None else None}
            break
    ev, i = [], window
    while i <= n:
        if cl[i] > level(i) * (1 + m):
            if i + hold > n:
                break                               # its result isn't known yet
            after = cl[i + 1:i + hold + 1]
            ev.append({"ret": (cl[i + hold] / cl[i] - 1) * 100, "dd": (min(lo[i + 1:i + hold + 1]) / cl[i] - 1) * 100, "fail": min(after) < level(i)})
            i += hold
        i += 1
    if ev:
        r = sorted(e["ret"] for e in ev)
        q = lambda f: r[min(len(r) - 1, max(0, round(f * (len(r) - 1))))]      # noqa: E731
        out["past"] = {"n": len(ev), "fail": sum(e["fail"] for e in ev), "med": median(r), "q1": q(.25), "q3": q(.75), "worst": min(e["dd"] for e in ev)}
    return out


# ---------- portfolio against the market ----------

def contribution(items: list[tuple], index=None, cash=0) -> dict:
    """items = [(name, start value, % change or None)]. Weights are the START weights; an unpriced holding stays in the total and is named."""
    cash = d(cash)
    total = sum((d(v) for _, v, _ in items), ZERO) + cash
    if total <= 0:
        raise ValueError("القيمة لازم تكون أكبر من صفر")
    rows = [(n, d(v) / total * 100, None if c is None else d(v) / total * d(c), c) for n, v, c in items]
    ret = sum((r[2] for r in rows if r[2] is not None), ZERO)
    return {"rows": rows, "ret": ret, "cash": cash / total * 100, "missing": [r[0] for r in rows if r[2] is None],
            "covered": sum((r[1] for r in rows if r[2] is not None), ZERO) + cash / total * 100, "gap": None if index is None else ret - d(index)}


def weights(pcts: list[tuple], index=None) -> dict:
    """[(name, weight %, change %)] → the same thing from weights."""
    return contribution([(n, w, c) for n, w, c in pcts], index, cash=max(ZERO, 100 - sum((d(w) for _, w, _ in pcts), ZERO)))


# ---------- two prices that don't match ----------

def price_gap(a, b, factors: list[tuple[str, object]] = ()) -> dict:
    """a, b = the two prices. factors = [(why, factor)]: documented adjustments; the one that explains the most is reported, with what is left."""
    a, b = d(a), d(b)
    if min(a, b) <= 0:
        raise ValueError("السعر لازم يكون أكبر من صفر")
    out = {"diff": b - a, "pct": (b / a - 1) * 100, "why": None, "left": b - a}
    for why, f in factors:
        left = b - a * d(f)
        if abs(left) < abs(out["left"]):
            out |= {"why": why, "left": left}
    return out
