"""Why does the whole-exchange scan fail from here sometimes? Public data, nothing is sent."""
import sys, time, requests, logging
sys.path.insert(0, ".")
from bot import wsdata as W
from bot.market import TV_URL
body = lambda cols: {"filter": [{"left": "type", "operation": "equal", "right": "stock"}], "columns": cols, "range": [0, 1000]}
half = len(W.COLS) // 2
kinds = {"all": [W.COLS], "two": [["name"] + W.COLS[:half], ["name"] + W.COLS[half:]], "small": [["name", "close", "change", "time"]]}
for i in range(10):
    for k, parts in kinds.items():
        for c in parts:
            t = time.time()
            try:
                r = requests.post(TV_URL, timeout=20, json=body(c))
                n = len(r.json().get("data", [])) if r.ok else r.text[:120]
                print(i, k, r.status_code, n, len(r.content), round(time.time() - t, 2), {h: r.headers[h] for h in r.headers if "limit" in h.lower() or "retry" in h.lower()})
            except Exception as e:
                print(i, k, type(e).__name__, str(e)[:160], round(time.time() - t, 2))
    time.sleep(2)
