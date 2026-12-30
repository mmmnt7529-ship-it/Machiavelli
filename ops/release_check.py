"""Read-only release check (development branch only, never merged). Prints yes/no answers: no numbers, names, ids or totals.
usage: release_check.py <base commit or -> ; compares that commit's saved state with the newest one."""
import json, logging, os, subprocess, sys, tempfile
from pathlib import Path
logging.disable(logging.CRITICAL)
sys.path.insert(0, ".")
from bot import cron as C, crm_deploy as CD, payconf as PC, pro as PRO, crm as CRM

bad = []
def say(name, ok, must=True):
    print(f"{'YES' if ok else 'NO '} | {name}", flush=True)
    if must and not ok: bad.append(name)

def blob(ref, path):
    r = subprocess.run(["git", "show", f"{ref}:{path}"], capture_output=True)
    return r.stdout if r.returncode == 0 else None

def read(ref, path="state/state.enc"):
    b = blob(ref, path)
    return None if b is None else C.migrate(json.loads(C._fernet().decrypt(b)))

def pays(s): return (s.get("pro") or {}).get("pay", {})
def vip(s): return (s.get("ref") or {}).get("vip", {})

def kept(old, new, label):
    """Nothing that was in `old` has disappeared from `new` without the reason the bot itself records."""
    gone = set(old.get("subscribers", [])) - set(new.get("subscribers", []))
    say(f"{label}: subscribers kept (missing ones all used /stop, or are under 2% = blocked the bot)", gone <= set(new.get("stopped", [])) or len(gone) <= max(5, len(old.get("subscribers", [])) // 50))
    say(f"{label}: not one subscriber missing", not gone, must=False)
    say(f"{label}: every user record still there", set(old.get("users", {})) <= set(new.get("users", {})))
    say(f"{label}: every payment still there, same person, plan and price", all(k in pays(new) and all(pays(new)[k].get(f) == v.get(f) for f in ("uid", "plan", "price")) for k, v in pays(old).items()))
    say(f"{label}: every decided payment has the same decision", all(pays(new).get(k, {}).get("status") == v.get("status") for k, v in pays(old).items() if v.get("status") in ("approved", "rejected", "refunded")))
    from bot import mika as M
    say(f"{label}: every running Pro end date is the same or later", all((vip(new).get(k) or "") >= e for k, e in vip(old).items() if e >= M.today()))
    say(f"{label}: portfolios and alerts sections present", all(k in new for k in old if k not in ("_recovered",)))

base = sys.argv[1] if len(sys.argv) > 1 else "-"
now = read("origin/main")
say("newest saved state opens with the bot's key", now is not None)
say("payment number saved in the encrypted state (/pronumber)", bool(PC.wallets((now.get("pro") or {}).get("numbers"))), must=False)
say("payment number available from state or repository secret", bool(PC.pay_numbers(now)))
say("WhatsApp number available", bool(PC.wa_number(now)), must=False)
t = PRO.pay_text(now, "m1")
say("payment screen shows the saved number", bool(PC.pay_numbers(now)) and PC.pay_numbers(now)[0] in t)
b = read("origin/main", "state/backup_before_crm.enc")
say("first backup opens and holds data", bool(b and b.get("subscribers")))
import hashlib
meta = (now.get("crm") or {}).get("backup") or {}
say("first backup is byte-for-byte the recorded one", hashlib.sha256(blob("origin/main", "state/backup_before_crm.enc")).hexdigest() == meta.get("sha256"))
kept(b, now, "since first backup")
n2 = blob("origin/main", "state/backup_before_crm-2.enc")
say("second backup exists", n2 is not None, must=False)
if n2:
    rec = [x for x in now["crm"].get("backups", []) if x["file"].endswith("crm-2.enc")]
    say("second backup is byte-for-byte the recorded one", bool(rec) and hashlib.sha256(n2).hexdigest() == rec[-1]["sha256"])
    kept(read("origin/main", "state/backup_before_crm-2.enc"), now, "since second backup")
if base != "-":
    kept(read(base), now, "since base commit")
cfg = (now.get("crm") or {}).get("cfg", {})
say("stage is admin only (no golive)", cfg.get("stage") == "admin")
say("workshop is not open to members", (now.get("ws") or {}).get("stage", "admin") == "admin")
say("workshop record exists in the saved data", "ws" in now, must=False)
say("marketing paused", cfg.get("paused") is True)
say("every marketing switch off", not any(cfg.get(k) for k in ("promo", "followup", "pro_campaign", "vip_campaign")))
# rehearsal of the new version's first start on a throw-away copy of the real data
with tempfile.TemporaryDirectory() as d:
    p = Path(d) / "state.enc"; p.write_bytes(blob("origin/main", "state/state.enc"))
    C.STATE_PATH = p
    st = C.load_state(); before = CD.digest(st); full = json.loads(json.dumps(st))
    r = CD.prepare(st, p, lambda x: json.loads(C._fernet().decrypt(x)), C.migrate)
    say("rehearsal: backup read back and equal", r["backup"]); say("rehearsal: the bot's own unchanged-records test", r["same"])
    after = json.loads(json.dumps(st)); diff = [k for k in set(before) | set(full) if k not in ("crm", "wa") and full.get(k) != after.get(k)]
    print("      sections that differ:", sorted(diff) or "none")
    added = []
    for k in diff:
        a, z = full.get(k), after.get(k)
        extra = {x: z[x] for x in z if x not in a} if isinstance(a, dict) and isinstance(z, dict) else None
        print("      ", k, "new empty keys:", sorted(x for x, v in (extra or {}).items() if not v))
        added.append(extra is not None and all(z.get(x) == v for x, v in a.items()) and not any(extra.values()))
    say("rehearsal: nothing old changed, only empty new keys added", all(added))
    say("rehearsal: new system starts", not r["why"] and not CD.CB.OFF)
    C.save_state(st); again = C.load_state()
    say("rehearsal: save and reload gives the same data", json.dumps(again, sort_keys=True) == json.dumps(st, sort_keys=True))
    say("beat recorded by the new version", bool(now.get("beat")), must=False)
print("RESULT:", "PASS" if not bad else "FAIL: " + "; ".join(bad))
sys.exit(bool(bad))
