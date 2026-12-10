"""Application settings loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root (d:\servicenow\.env) if present
ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


@dataclass
class Settings:
    llm_api_key: str = os.getenv("LLM_API_KEY", "").strip()
    llm_base_url: str = os.getenv("LLM_BASE_URL", "https://openrouter.ai/api/v1").strip().rstrip("/")
    llm_model: str = os.getenv("LLM_MODEL", "openai/gpt-4o").strip()
    llm_auth_mode: str = os.getenv("LLM_AUTH_MODE", "bearer").strip().lower()
    llm_http_referer: str = os.getenv("LLM_HTTP_REFERER", "http://127.0.0.1:8000").strip()
    llm_app_title: str = os.getenv("LLM_APP_TITLE", "Student_Help ai").strip()
    llm_timeout_seconds: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "15"))
    database_path: str = os.getenv("DATABASE_PATH", str(ROOT_DIR / "backend" / "unitriage.db"))

    def masked_key(self) -> str:
        if not self.llm_api_key:
            return "not-configured"
        if len(self.llm_api_key) <= 10:
            return "***"
        return f"{self.llm_api_key[:6]}...{self.llm_api_key[-4:]}"


settings = Settings()
