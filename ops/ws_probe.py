"""Can the machine the bot runs on read the two papers? Public posts, nothing is sent, counts and two public examples only."""
import re, sys, time
sys.path.insert(0, ".")
from bot import wire as W, wscreens as S, workshop as WS, wsdata as D
from datetime import datetime
for i in range(3):
    t = time.time(); r = W.pull({})
    print("PULL", i, {k: None if v is None else (len(v[0]), v[1]) for k, v in r.items()}, round(time.time() - t, 1), "s")
    time.sleep(3)
st = {"admins": [], "stopped": []}
W.take(st, r, datetime.now(D.TZ))
print("FRESH", W.fresh(st), "NEW", len(st["wire"]["ev"]))
for s in ("FERC", "SWDY"):
    print(s, re.sub("<[^>]+>", "", S.wh(WS.Ctx(st, 1), s)[0])[:420])
