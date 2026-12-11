"""إعدادات البوت - كلها من متغيرات البيئة (.env)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Claude
    claude_model: str = "claude-opus-5-5"
    claude_effort: str = "high"

    # Telegram
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    telegram_webhook_secret: str = ""

    # Security
    tv_passphrase: str = ""
    ea_token: str = ""

    # Risk
    trading_mode: str = "confirm"  # confirm | auto
    risk_percent: float = 1.0
    max_open_positions: int = 3
    min_confidence: int = 70
    signal_ttl_seconds: int = 300
    max_slippage_atr: float = 0.3

    symbols: str = "XAUUSD,EURUSD,GBPUSD,US30"
    timeframes: str = "M15,H1,H4,D1"
    db_path: str = "machiavelli.db"

    @property
    def symbol_list(self) -> list[str]:
        return [s.strip().upper() for s in self.symbols.split(",") if s.strip()]

    @property
    def timeframe_list(self) -> list[str]:
        return [t.strip().upper() for t in self.timeframes.split(",") if t.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
