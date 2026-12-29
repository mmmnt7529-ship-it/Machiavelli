"""🛟 First start of the CRM on the live data: back up, verify, add, verify again. Any doubt → the CRM stays off and the bot
runs exactly as before. The run logs are public, so only counts already printed there and yes/no results are logged."""
from __future__ import annotations

import hashlib
import json
import logging
import os
from pathlib import Path

from . import crm as CRM, crm_bot as CB

log = logging.getLogger("crm-deploy")
NAME = "backup_before_crm.enc"
VERSION = "crm-1"      # raise it to send the owner a new deployment report (the commit changes with every state save)
SAFE = ("subscribers", "users", "pf", "alerts", "stopped", "ref", "pro", "care", "challenge", "calls", "channels", "main")


def digest(state: dict, skip=("crm",)) -> dict:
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
            r["backup"] = all(now.get(k) == v for k, v in back.items() if k != "crm")
        before = digest(state)
        c = CRM.S(state)
        r["same"] = digest(state) == before
        if r["first"] and r["backup"] and r["same"]:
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
    first = ("🚀 <b>النسخة الجديدة اشتغلت</b>\n\n" + f"الإصدار: {code}\nالنسخة الاحتياطية: ✅ اتعملت واتقارنت ({CRM.cairo(b.get('at'))})\n"
             f"المشتركين قبل وبعد: {b.get('subs', r['subs']):,} ← {len(state['subscribers']):,}\nباقي السجلات: ✅ ما اتغيرتش\nالقناة: {right}\n\n"
             "دلوقتي النظام <b>للأدمن بس</b>. الناس شايفة البوت زي ما هو، والتسويق موقوف.\n\n<b>جرب بنفسك:</b>\n1. اكتب «الاشتراك بكام»\n2. اكتب «دفعت ومحدش ضافني»\n"
             "3. افتح /menu ودوس «الاشتراك والمساعدة»\n4. أكد البرايفت: <code>/private 535 30 اللي بياخده المشترك</code>\n\nلو كله تمام اكتب /golive وهيشتغل للناس. وللرجوع: <code>/golive off</code>")
    for a in owners:
        await send(bot, a, first)
        await send(bot, a, CA.audience_text(state))
        await send(bot, a, "📝 <b>مسودة أول بوست</b>، مش هتنزل في أي مكان\n\n" + CA.draft(state))
