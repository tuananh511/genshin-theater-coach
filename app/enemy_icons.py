"""
enemy_icons.py — Enemy icon lookup via Fandom's MediaWiki `pageimages` API.

Same site theater_collector.py already crawls (genshin-impact.fandom.com), so
this adds no new external dependency — just one more read-only endpoint on a
site we already trust and already have a User-Agent convention for.

Icon URLs are looked up by enemy display name (matches the wiki page title in
the vast majority of cases — Fandom pages are titled after the enemy). Cached
INDEFINITELY in its own file: enemy icons essentially never change and the
same enemies reappear across many seasons, unlike theater_cache.py's
per-period cache (which intentionally discards the previous season on every
put() — see that file's docstring). Sharing that cache would mean losing all
icon lookups every time a new Theater season starts.

A lookup miss (page has no image, name doesn't match a page, network error)
returns None rather than raising — a missing icon is cosmetic, never worth
breaking the whole /api/theater response over.

Task 9.6 — thumbnail warm-up (fix "icon doesn't show on first load, works
after a manual reload" bug): `pageimages` only gives back a *URL* for a
`scale-to-width-down/N` thumbnail; Fandom's image resizer (thumb.php) builds
that specific size lazily, on the first time that exact URL is requested. If
the browser is the one making that first request, the resizer can serve a
still-generating/wrong-aspect-ratio response before the real thumbnail is
ready (confirmed by hand: reloading the *same* URL a moment later — not a
hard F5 — loads fine). Fix: do one throwaway GET of the thumbnail URL here,
server-side, right after we learn it and before we ever hand it to the
frontend — so by the time a browser asks for it, Fandom has already finished
generating it. Best-effort: failure here is silently ignored, same spirit as
everything else in this module — a slow/failed warm-up just means the old
race is still possible for that one enemy, not a crash.
"""
from __future__ import annotations

import json
from pathlib import Path

import requests

API_BASE = "https://genshin-impact.fandom.com/api.php"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
ICON_CACHE_FILE = Path(__file__).resolve().parent.parent / "cache" / "theater" / "enemy_icons.json"


def _ensure_dir() -> None:
    ICON_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)


def _load_cache() -> dict[str, str | None]:
    if ICON_CACHE_FILE.exists():
        try:
            return json.loads(ICON_CACHE_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def _save_cache(data: dict[str, str | None]) -> None:
    _ensure_dir()
    ICON_CACHE_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def _fetch_icon_url(enemy_name: str) -> str | None:
    """One network call: ask Fandom for the page's thumbnail. Never raises."""
    try:
        resp = requests.get(
            API_BASE,
            params={
                "action": "query",
                "titles": enemy_name,
                "prop": "pageimages",
                "format": "json",
                "pithumbsize": "200",
            },
            headers=HEADERS,
            timeout=10,
        )
        resp.raise_for_status()
        pages = resp.json().get("query", {}).get("pages", {})
        for page in pages.values():
            thumb = (page.get("thumbnail") or {}).get("source")
            if thumb:
                return thumb
    except Exception:
        # Network hiccup / unexpected shape — treat exactly like "no icon
        # found", never let this take down enemy serialization.
        return None
    return None


def _warm_up_thumbnail(url: str) -> None:
    """One throwaway GET so Fandom's thumb resizer finishes generating this
    exact size *before* a browser ever requests it. Best-effort: any failure
    (timeout, non-200, network down) is swallowed — worst case we're back to
    the original race for this one icon, never a crash."""
    try:
        requests.get(url, headers=HEADERS, timeout=10)
    except Exception:
        pass


def get_enemy_icon_url(enemy_name: str) -> str | None:
    """Cached lookup: network hit only the first time this enemy_name is ever
    seen (not per-season, not per-request)."""
    cache = _load_cache()
    if enemy_name in cache:
        return cache[enemy_name]
    url = _fetch_icon_url(enemy_name)
    if url:
        _warm_up_thumbnail(url)
    cache[enemy_name] = url
    _save_cache(cache)
    return url
