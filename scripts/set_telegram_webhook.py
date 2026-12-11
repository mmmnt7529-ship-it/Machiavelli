"""تشغيل مرة واحدة بعد الرفع: python -m scripts.set_telegram_webhook https://your-app.up.railway.app"""
import asyncio
import sys

from app.config import get_settings
from app.telegram import Telegram


async def main(base_url: str) -> None:
    s = get_settings()
    tg = Telegram(s.telegram_bot_token, s.telegram_chat_id)
    print(await tg.set_webhook(base_url.rstrip("/") + "/tg/webhook", s.telegram_webhook_secret))


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
