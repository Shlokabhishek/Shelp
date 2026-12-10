"""Vercel FastAPI service entrypoint (delegates to app.main:app)."""

from app.main import app

__all__ = ["app"]
