"""Environment configuration shared by the API and Telegram bot."""

import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")


def required_env(name: str) -> str:
    """Return a required value without including secrets in errors."""
    value = os.environ.get(name, "").strip()
    if not value:
        raise ValueError(f"Set {name} in the environment or .env file")
    return value


BOT_TOKEN: str = required_env("BOT_TOKEN")
ADMIN_CHAT_ID: int = int(required_env("ADMIN_CHAT_ID"))
ADMIN_IDS: set[int] = {
    int(value.strip()) for value in required_env("ADMIN_IDS").split(",")
}
WEBAPP_URL: str = required_env("WEBAPP_URL")
DATABASE_PATH: Path = Path(
    os.environ.get("DATABASE_PATH", "").strip()
    or PROJECT_ROOT / "backend" / "bookings.db"
)
LOCAL_ADMIN_NAME: str = (
    os.environ.get("LOCAL_ADMIN_NAME", "").strip()
    or "Локальный администратор"
)
