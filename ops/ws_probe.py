"""Which stocks have Yahoo daily / 5-minute candles, and what the workshop shows with them. Public data, nothing is sent."""
import re, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, ".")
from bot import workshop as WS, wscreens as S, wsdata as W

import requests
from bot.market import TV_URL
for i in range(6):
    r = requests.post(TV_URL, timeout=20, json={"columns": ["name", "close"], "range": [0, 2000]})
    print("SCAN", i, r.status_code, "" if r.ok else r.text[:200], dict(r.headers).get("Retry-After"))
    if i == 0:
        x = W.exchange()
        print("EXCHANGE", bool(x))
if not x:
    sys.exit("no scan")
rows = sorted(x["rows"].values(), key=lambda r: -(r.get("Value.Traded") or 0))
syms = [r["name"] for r in rows]
t0 = time.time()


def one(s):
    t = time.time()
    d, m = W.daily(s), W.minutes(s)
    q = W.quote(s)
    return s, len(d or []), len(m or {}), bool(m and q["day"] in m), W.second(s, q["close"], q["day"]), d[-1][0] if d else None, time.time() - t


with ThreadPoolExecutor(12) as p:
    out = list(p.map(one, syms[:299]))
print("SECONDS", round(time.time() - t0, 1), "of", len(out))
print("DAILY >=60:", sum(o[1] >= 60 for o in out), "ANY:", sum(o[1] > 0 for o in out), "LAST:", Counter(o[5] for o in out).most_common(4))
print("MINUTES days>=11:", sum(o[2] >= 11 for o in out), "today:", sum(o[3] for o in out), "BOTH SOURCES AGREE:", sum(o[4] for o in out))
print("MEDIAN SECONDS PER STOCK", sorted(o[6] for o in out)[len(out) // 2])
print("NO DAILY:", " ".join(o[0] for o in out if not o[1])[:600])
st = {"users": {}, "pf": {}, "admins": [], "subscribers": [], "stopped": [], "ref": {"vip": {}}}
bad = Counter()
for s in syms[:40]:
    for k in ("why", "vo", "bk", "sp"):
        try:
            t = S.SCREENS[k](WS.Ctx(st, 1), s)[0]
            if re.search(r"\bNone\b|\bnan\b", t):
                bad[k, "none"] += 1
        except Exception as e:
            bad[k, repr(e)[:80]] += 1
print("SCREEN ERRORS", dict(bad))
for s, k in (("COMI", "vo"), ("COMI", "bk"), ("FWRY", "bk"), ("RUBX", "vo"), ("RUBX", "bk"), ("RUBX", "why")):
    print("\n==", s, k, "\n" + S.SCREENS[k](WS.Ctx(st, 1), s)[0])
# py 3.12, like production
j = Counter()
with ThreadPoolExecutor(12) as p:
    js = list(p.map(W.joined, syms))
for s, v in zip(syms, js):
    j["none" if v is None else "tradingview candle added" if v[1] else "yahoo current" if v[0][-1][0] == W.quote(s)["day"] else "older"] += 1
print("CANDLES", dict(j), "| READ AT", W.exchange()["at"].strftime("%H:%M"))
print(S.SCREENS["bk"](WS.Ctx(st, 1), "COMI")[0])
