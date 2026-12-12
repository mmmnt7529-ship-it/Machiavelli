"""Bot settings, read from environment variables."""
import os
from pathlib import Path

BOT_NAME = "ميكافيلي البورصة"

# Required: token from @BotFather
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")

# Website link shown in every message
WEBSITE_URL = (os.environ.get("WEBSITE_URL") or "").strip()  # optional

# Comma-separated Telegram user IDs allowed to use admin commands
ADMIN_IDS = {
    int(x) for x in os.environ.get("ADMIN_IDS", "").replace(" ", "").split(",") if x
}

# Optional: a group/channel chat id to also post the daily report to (e.g. -1001234567890)
GROUP_CHAT_ID = os.environ.get("GROUP_CHAT_ID", "").strip() or None

# Daily report time, Cairo time, HH:MM (default: after the EGX close at 14:30)
DAILY_TIME = os.environ.get("DAILY_TIME", "15:30")
TIMEZONE = os.environ.get("TZ_NAME", "Africa/Cairo")

# Days to send (python-telegram-bot: 0=Sun, 1=Mon ... 6=Sat). EGX trades Sun–Thu.
DAILY_DAYS = tuple(
    int(d) for d in os.environ.get("DAILY_DAYS", "0,1,2,3,4").split(",") if d.strip()
)

# Where the subscribers database lives (mount a volume here in production)
DATA_DIR = Path(os.environ.get("DATA_DIR", "data"))
DB_PATH = DATA_DIR / "subscribers.db"

LOGO_PATH = Path(__file__).resolve().parent.parent / "assets" / "logo.jpg"
