"""
api.py — HTTP API layer for the Genshin Theater Coach.

Exposes two routes on an APIRouter that main.py mounts under ``/api``:

- ``GET /api/health``        → ``{"status": "ok"}``
- ``GET /api/theater``       → serialized theater warnings for the current season
  (optional ``?force_refresh=true`` to bypass cache and re-fetch).

The theater route calls the domain layer:
  theater_pipeline.get_theater_data()  → (period_title, list[ActData])
  theater_planner.generate_theater_warnings() → list[ActWarning]
then serializes each ActWarning (a dataclass) into a plain dict for JSON.

``TheaterDataError`` (e.g. the current season has no ``Battles`` section on the
wiki yet) is mapped to HTTP 422 with a clear ``detail`` message — never a bare
500, and never a silent fallback to an older season (see Architecture.md /
the collector's "no fallback" decision).
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.theater_collector import TheaterDataError
from app.theater_pipeline import get_theater_data
from app.theater_planner import (
    ActWarning,
    BattleWarning,
    EnemyWarning,
    VariantWarning,
    generate_theater_warnings,
)

router = APIRouter()


# --- Serialization: ActWarning dataclass tree → plain dict for JSON ---

def _serialize_enemy(e: EnemyWarning) -> dict:
    return {
        "enemy_name": e.enemy_name,
        "count": e.count,                 # -1 = continuous / unlimited
        "aura": e.aura,
        "is_bounty_target": e.is_bounty_target,
        "use": e.use,
        "avoid": e.avoid,
        "note": e.note,
        "unknown": e.unknown,
    }


def _serialize_variant(v: VariantWarning) -> dict:
    return {
        "variant_index": v.variant_index,  # 1-based
        "target": v.target,
        "level_raw": v.level_raw,
        "advantage": v.advantage,
        "waves": [[_serialize_enemy(e) for e in wave] for wave in v.waves],
    }


def _serialize_battle(b: BattleWarning) -> dict:
    return {
        "battle_name": b.battle_name,
        "stage_effects": b.stage_effects,
        "variants": [_serialize_variant(v) for v in b.variants],
    }


def _serialize_act(a: ActWarning) -> dict:
    return {
        "act_name": a.act_name,
        "description": a.description,
        "battles": [_serialize_battle(b) for b in a.battles],
    }


@router.get("/health")
def health() -> dict:
    """Liveness probe — returns ok without touching network or cache."""
    return {"status": "ok"}


@router.get("/theater")
def get_theater(force_refresh: bool = Query(default=False)) -> dict:
    """
    Return the current season's theater warnings as JSON:
    ``{"period_title": str, "acts": [...]}``.

    ``force_refresh=true`` bypasses the cache and re-fetches from the wiki.
    A ``TheaterDataError`` from the domain layer becomes HTTP 422 with the
    error text in ``detail``.
    """
    try:
        period_title, acts = get_theater_data(force_refresh=force_refresh)
    except TheaterDataError as exc:
        # 422 Unprocessable Entity: the request itself is fine, but the current
        # season's data cannot be produced yet (e.g. wiki has no Battles
        # section for the new month). Stable, distinct from a generic 500, and
        # carries a human-readable reason for the frontend to display.
        raise HTTPException(status_code=422, detail=str(exc))

    warnings = generate_theater_warnings(acts)
    return {
        "period_title": period_title,
        "acts": [_serialize_act(a) for a in warnings],
    }
