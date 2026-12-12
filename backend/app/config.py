"""Application settings loaded from environment variables."""

from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root if present (local dev)
ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


def _default_database_path() -> str:
    explicit = os.getenv("DATABASE_PATH", "").strip()
    # Vercel serverless filesystems are read-only outside /tmp
    if os.getenv("VERCEL") or os.getenv("VERCEL_ENV"):
        if explicit and explicit.startswith(tempfile.gettempdir()):
            return explicit
        return str(Path(tempfile.gettempdir()) / "unitriage.db")
    if explicit:
        return explicit
    return str(ROOT_DIR / "backend" / "unitriage.db")


def _default_http_referer() -> str:
    explicit = os.getenv("LLM_HTTP_REFERER", "").strip()
    if explicit:
        return explicit
    vercel_url = os.getenv("VERCEL_URL", "").strip()
    if vercel_url:
        return f"https://{vercel_url}"
    return "http://127.0.0.1:8000"


@dataclass
class Settings:
    llm_api_key: str = os.getenv("LLM_API_KEY", "").strip()
    llm_base_url: str = os.getenv("LLM_BASE_URL", "https://openrouter.ai/api/v1").strip().rstrip("/")
    llm_model: str = os.getenv("LLM_MODEL", "openai/gpt-4o").strip()
    llm_auth_mode: str = os.getenv("LLM_AUTH_MODE", "bearer").strip().lower()
    llm_http_referer: str = _default_http_referer()
    llm_app_title: str = os.getenv("LLM_APP_TITLE", "Solace").strip()
    llm_timeout_seconds: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "15"))
    database_url: str = os.getenv("DATABASE_URL", "").strip()
    database_path: str = _default_database_path()

    def masked_key(self) -> str:
        if not self.llm_api_key:
            return "not-configured"
        if len(self.llm_api_key) <= 10:
            return "***"
        return f"{self.llm_api_key[:6]}...{self.llm_api_key[-4:]}"


settings = Settings()
