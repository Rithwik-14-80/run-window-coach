"""Vercel serverless entrypoint for the Run Window Coach FastAPI backend."""

from backend.server import app

__all__ = ["app"]
