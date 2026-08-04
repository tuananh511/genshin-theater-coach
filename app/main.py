"""
main.py — FastAPI application entry point for the Genshin Theater Coach.

Creates the FastAPI app, registers the API router (api.py) under ``/api``, and
mounts the SPA frontend directory ``static/`` at the site root. Run with::

    python -m uvicorn app.main:app --port 8000

The API router is registered *before* the static mount so that ``/api/*`` paths
are matched first and never shadowed by a static file of the same name. The
static directory is created at runtime if missing: an empty ``static/`` dir
means ``GET /`` returns a clean 404 (Task 8 has not added ``index.html`` yet)
rather than crashing the mount at startup.
"""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api import router as api_router

# Project root is the parent of this file's package (app/).
_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

app = FastAPI(title="Genshin Theater Coach", version="0.1.0")

# API routes live under /api; register them before the static catch-all mount.
app.include_router(api_router, prefix="/api")

# Ensure the static dir exists so StaticFiles does not raise on construction
# when Task 8 has not scaffolded the frontend yet.
_STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/", StaticFiles(directory=_STATIC_DIR, html=True), name="static")
