"""🛟 First start of the CRM on the live data: back up, verify, add, verify again. Any doubt → the CRM stays off and the bot
runs exactly as before. The run logs are public, so only counts already printed there and yes/no results are logged."""
from __future__ import annotations

import hashlib
import json
import logging
import os
from pathlib import Path

from . import crm as CRM, crm_bot as CB, vip as V

log = logging.getLogger("crm-deploy")
NAME = "backup_before_crm.enc"          # the first one, kept forever
VERSION = "crm-2"      # raise it to send the owner a new deployment report (the commit changes with every state save)
NEXT = f"backup_before_{VERSION}.enc"      # a second, separate file: the state exactly as it was before this version touched it
SAFE = ("subscribers", "users", "pf", "alerts", "stopped", "ref", "pro", "care", "challenge", "calls", "channels", "main")


def digest(state: dict, skip=("crm", "wa")) -> dict:
    """One fingerprint per record, so «nothing else changed» is checked, not assumed."""
    return {k: hashlib.sha256(json.dumps(v, sort_keys=True, ensure_ascii=False).encode()).hexdigest() for k, v in state.items() if k not in skip}


def prepare(state: dict, path: Path, decrypt, follow=lambda x: x) -> dict:
    """Called once per run, before anything touches state["crm"]. `decrypt` = bytes → dict, `follow` = the loader's own migration."""
    r = {"first": not (state.get("crm") or {}).get("backup"), "backup": True, "same": True, "subs": len(state.get("subscribers", [])), "why": ""}
    CB.OFF = False
    try:
        if r["first"]:
            r["backup"] = False
            raw = path.read_bytes()
            dst = path.with_name(NAME)
            dst.write_bytes(raw)          # no start has succeeded yet, so the newest data is the one to keep
            back, now = digest(follow(decrypt(dst.read_bytes()))), digest(state)
            # keys the loader adds empty when they are missing are not a difference
            r["backup"] = all(now.get(k) == v for k, v in back.items() if k not in ("crm", "wa"))
        elif state["crm"].get("ver") != VERSION:
            r["backup"] = False
            raw = path.read_bytes()
            dst = path.with_name(NEXT)
            dst.write_bytes(raw)
            back = decrypt(dst.read_bytes())
            r["backup"] = digest(follow(back)) == digest(state) and back.get("crm") == state["crm"]      # the customer records are in it too
        before = digest(state)
        c = CRM.S(state)
        if not r["first"] and r["backup"] and c.get("ver") != VERSION:
            c["ver"] = VERSION
            c.setdefault("backups", []).append({"at": CRM.utc(), "file": f"state/{NEXT}", "sha256": hashlib.sha256(raw).hexdigest(), "subs": r["subs"]})
            V.S(state)
        r["same"] = digest(state) == before
        if r["first"] and r["backup"] and r["same"]:
            c["ver"] = VERSION
            c["backup"] = {"at": CRM.utc(), "file": f"state/{NAME}", "sha256": hashlib.sha256(path.with_name(NAME).read_bytes()).hexdigest(),
                           "subs": r["subs"], "code": os.environ.get("GITHUB_SHA", "")[:7], "records": {k: before[k][:12] for k in SAFE if k in before}}
        if not (r["backup"] and r["same"]):
            r["why"] = "backup does not match" if not r["backup"] else "another record changed"
    except Exception as e:
        r["why"] = type(e).__name__
        log.exception("crm start check failed")
    if r["why"]:
        CB.OFF = True
        if r["first"]:
            state.pop("crm", None)          # the next run starts from the untouched state and tries again
    try:
        _log(state, r)
    except Exception:              # a report line must never stop the bot
        log.exception("crm start report failed")
    return r


def _log(state: dict, r: dict) -> None:
    o = CRM.origin(state)
    fake = CRM.evidence(state)[-1][1] if not CB.OFF else None
    CB.sync_menu(state)
    log.info("crm start: code=%s env=%s first=%s backup=%s others_unchanged=%s subscribers=%d->%d test_records=%s stage=%s marketing=%s on=%s %s", o["code"], o["env"],
             r["first"], r["backup"], r["same"], r["subs"], len(state.get("subscribers", [])), fake,
             "-" if CB.OFF else CRM.S(state)["cfg"]["stage"], "-" if CB.OFF else "paused" if CRM.S(state)["cfg"]["paused"] else "allowed", not CB.OFF, r["why"])


async def tell_owner(bot, state: dict, r: dict, owners: set, send) -> None:
    """Once per VERSION: the owner's real report, in private."""
    code = CRM.origin(state)["code"]
    if CB.OFF:
        for a in owners:
            await send(bot, a, f"⚠️ النظام الجديد ما اشتغلش ({r['why']}). البوت القديم شغال عادي وبياناتك زي ما هي.")
        return
    c = CRM.S(state)
    if c.get("told") == VERSION:
        return
    c["told"] = VERSION
    from . import crm_admin as CA
    b = c.get("backup") or {}
    right = await CB.channel_rights(bot)
    from . import crm_ops as OPS
    new = (c.get("backups") or [{}])[-1]
    v = CRM.S(state)["cfg"]["private"]
    first = ("🚀 <b>النسخة الجديدة اشتغلت</b>\n\n" + f"الإصدار: {code}\nالنسخة الاحتياطية: ✅ {new.get('file') or b.get('file')} ({CRM.cairo(new.get('at') or b.get('at'))})\n"
             f"المشتركين قبل وبعد: {new.get('subs') or b.get('subs', r['subs']):,} ← {len(state['subscribers']):,}\nباقي السجلات: ✅ ما اتغيرتش\nالقناة: {right}\n\n"
             f"النظام شغال لـ: {'كل الناس' if c['cfg']['stage'] == 'all' else 'الأدمن بس'} · التسويق: {'موقوف' if c['cfg']['paused'] else 'مش موقوف'}\n\n<b>المطلوب منك:</b>\n"
             + ("" if v["what"] else "1. اكتب اللي بياخده عضو جروب واتساب: <code>/private 535 30 الوصف</code>\n")
             + "2. استورد الأعضاء الحاليين: /vipimport\n3. جرب بنفسك: اكتب «الاشتراك بكام» و«حولت ومحدش ضافني»\n4. لو كله تمام: /golive\n\nكل الأوامر: /crm و/viphelp")
    for a in owners:
        await send(bot, a, first)
        for t in (OPS.audit(state), OPS.abandoned(state), OPS.revenue_more(state).strip() or "💰 مفيش مبيعات متسجلة.", OPS.conversion(state)):
            await send(bot, a, t if len(t) < 4000 else t[:t.rfind("\n", 0, 3900)] + "\n…")
        await send(bot, a, "📝 <b>مسودة أول بوست</b>، مش هتنزل في أي مكان\n\n" + CA.draft(state))
