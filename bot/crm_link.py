"""🔗 Bot side of the private dashboard. The bot lives in GitHub Actions and can't be reached from outside, so it pushes:
every ~30 s it sends the current view, computed from the live state, to the dashboard server (bot/crm_server.py) over
HTTPS with a shared secret. The owner sets both once in private: /crmserver https://host SECRET  (kept in the encrypted state).
Logins: /dashboard signs a link for that admin, valid 5 minutes and once."""
from __future__ import annotations

import base64
import gzip
import hashlib
import hmac
import json
import logging
import secrets
import threading
import time
from urllib.parse import urlparse

log = logging.getLogger(__name__)
EVERY = 25
LOGIN_S = 300
L: dict = {"at": 0.0, "ok": 0.0, "err": "", "busy": False}


def sign(secret: str, text: str) -> str:
    return hmac.new(secret.encode(), text.encode(), hashlib.sha256).hexdigest()


def make_token(secret: str, kind: str, uid: int, seconds: int) -> str:
    body = base64.urlsafe_b64encode(json.dumps([kind, int(uid), int(time.time()) + seconds, secrets.token_hex(8)]).encode()).decode().rstrip("=")
    return f"{body}.{sign(secret, body)}"


def read_token(secret: str, kind: str, token: str) -> tuple[int, str] | None:
    """(admin id, one-time id) if the signature, kind and time are right."""
    try:
        body, mac = token.split(".")
        if not hmac.compare_digest(mac.encode(), sign(secret, body).encode()):
            return None
        k, uid, exp, nonce = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        return (int(uid), nonce) if k == kind and exp > time.time() else None
    except (ValueError, TypeError):
        return None


def conf(state: dict) -> dict:
    from . import crm as CRM
    return CRM.S(state)["cfg"].get("server") or {}


def configure(state: dict, args: list[str]) -> str:
    from . import crm as CRM
    if args == ["off"]:
        CRM.S(state)["cfg"].pop("server", None)
        return "🔌 اللوحة اتفصلت."
    if len(args) != 2:
        return "اكتب كده: <code>/crmserver https://عنوان_السيرفر السر</code>، والفصل: <code>/crmserver off</code>"
    u = urlparse(args[0])
    if u.scheme != "https" or not u.hostname or u.username or len(args[1]) < 32:
        return "❌ لازم العنوان يبدأ بـ https والسر يبقى 32 حرف على الأقل."
    CRM.S(state)["cfg"]["server"] = {"url": f"https://{u.netloc}", "k": args[1]}
    L.update(at=0.0, ok=0.0, err="")
    return "✅ اتسجل، ومسحت رسالتك. أول تحديث هيتبعت خلال نص دقيقة، وبعدها اكتب /dashboard."


def login_url(state: dict, uid: int) -> str | None:
    c = conf(state)
    return f"{c['url']}/login?t={make_token(c['k'], 'login', uid, LOGIN_S)}" if c else None


def status_text() -> str:
    if L["ok"]:
        return f"آخر تحديث اتبعت من {int(time.time() - L['ok'])} ثانية."
    return "⚠️ لسه مفيش تحديث وصل للسيرفر" + (f" ({L['err']})." if L["err"] else ".")


def _send(url: str, key: str, body: bytes) -> None:
    import requests
    try:
        r = requests.post(url + "/push", data=body, timeout=15, allow_redirects=False,
                          headers={"Authorization": f"Bearer {key}", "Content-Encoding": "gzip", "Content-Type": "application/json"})
        if r.status_code == 200:
            L.update(ok=time.time(), err="")
        else:
            L["err"] = f"HTTP {r.status_code}"
    except Exception as e:
        L["err"] = type(e).__name__          # never the URL or the body: the run logs are public
    finally:
        if L["err"]:
            log.warning("dashboard push failed: %s", L["err"])
        L["busy"] = False


def push(state: dict, admins: set) -> bool:
    from . import crm_bot as CB
    c = {} if CB.OFF else conf(state)
    if not c or L["busy"] or time.time() - L["at"] < EVERY:
        return False
    from . import crm_admin as CA
    L.update(at=time.time(), busy=True)
    try:
        body = gzip.compress(json.dumps({"ts": time.time(), "admins": sorted(admins), "data": CA.data(state)}, ensure_ascii=False).encode())
    except Exception:
        L["busy"] = False
        raise
    threading.Thread(target=_send, args=(c["url"], c["k"], body), daemon=True).start()
    return True
