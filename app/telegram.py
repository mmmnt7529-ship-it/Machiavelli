"""واجهة الموبايل: Telegram Bot API مباشرة عبر httpx."""
from __future__ import annotations

import logging

import httpx

log = logging.getLogger(__name__)


class Telegram:
    def __init__(self, token: str, chat_id: str):
        self.chat_id = chat_id
        self.base = f"https://api.telegram.org/bot{token}"
        self.enabled = bool(token and chat_id)
        self.http = httpx.AsyncClient(timeout=15)

    async def _call(self, method: str, **payload) -> dict | None:
        if not self.enabled:
            log.info("[telegram disabled] %s %s", method, payload.get("text", ""))
            return None
        try:
            r = await self.http.post(f"{self.base}/{method}", json=payload)
            data = r.json()
            if not data.get("ok"):
                log.error("Telegram %s failed: %s", method, data)
            return data
        except httpx.HTTPError as e:
            log.error("Telegram %s error: %s", method, e)
            return None

    async def send(self, text: str, buttons: list[list[tuple[str, str]]] | None = None) -> None:
        payload: dict = {"chat_id": self.chat_id, "text": text, "parse_mode": "HTML",
                         "disable_web_page_preview": True}
        if buttons:
            payload["reply_markup"] = {
                "inline_keyboard": [[{"text": t, "callback_data": d} for t, d in row] for row in buttons]
            }
        await self._call("sendMessage", **payload)

    async def edit(self, chat_id: int | str, message_id: int, text: str) -> None:
        await self._call("editMessageText", chat_id=chat_id, message_id=message_id,
                         text=text, parse_mode="HTML")

    async def answer_callback(self, callback_id: str, text: str = "") -> None:
        await self._call("answerCallbackQuery", callback_query_id=callback_id, text=text)

    async def set_webhook(self, url: str, secret: str) -> dict | None:
        return await self._call("setWebhook", url=url, secret_token=secret,
                                allowed_updates=["message", "callback_query"])
