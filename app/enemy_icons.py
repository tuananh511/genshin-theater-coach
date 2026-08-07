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

Task 9.8 — bug report: icon vẫn không hiện lần đầu / F5, chỉ hiện sau khi
paste URL thẳng vào address bar. Root cause: Task 9.6 chỉ gọi
`_warm_up_thumbnail()` trên nhánh **cache-miss** (`get_enemy_icon_url` trả về
sớm ngay khi `enemy_name in cache`, không đụng tới warm-up). Vì cache này
**"CACHED INDEFINITELY"** (xem docstring trên) và hầu hết enemy đã có sẵn
trong `cache/theater/enemy_icons.json` **từ trước khi Task 9.6 tồn tại**,
mọi lần gọi sau đó với các enemy đó luôn đi nhánh cache-hit → không bao giờ
được warm — bug y hệt trước khi có Task 9.6, chỉ khác là chỉ *enemy hoàn
toàn mới* (chưa từng có trong cache) mới được warm đúng. Fix: cache value
đổi từ `str | None` sang `{"url": str | None, "warmed": bool}`, và cache-hit
giờ cũng warm (rồi đánh dấu `warmed: true`) nếu chưa từng được warm — vẫn giữ
đúng tinh thần "network hit chỉ 1 lần/enemy trong suốt vòng đời cache", chỉ
sửa lại *khi nào* lần warm đó xảy ra. Entry cache cũ (giá trị thô là
`str | None`, chưa có field `warmed`) được tự nhận diện là "chưa warm" khi
đọc file — không cần xoá tay `enemy_icons.json` cũ, tự nâng cấp dần khi mỗi
enemy được yêu cầu lại.

Task 9.9 — bug report (từ 9.5 tới giờ vẫn còn, tái hiện bằng tay bởi user,
có ảnh chụp): mở link icon trực tiếp trên trình duyệt lần đầu → ảnh tải
thành công (HTTP 200) nhưng **sai kích thước/tỉ lệ thật** (vd 300×171 thay
vì đúng 200×200 mà `pithumbsize=200` yêu cầu) → icon trong UI coi như vỡ.
F5 (soft reload) KHÔNG sửa được — vẫn ra đúng bản 300×171 cũ. Chỉ khi mở lại
*đúng URL đó* sau một lúc (gõ lại vào address bar, Enter) mới ra đúng bản
200×200. Điều này khác hẳn giả thuyết ban đầu của Task 9.6/9.8 ("chỉ cần 1
request kích generate là xong, request sau chắc chắn đúng") — thực tế
generate là **bất đồng bộ phía Fandom**: 1 request warm-up duy nhất có thể
nhận về ngay response 200 nhưng là bản **chưa generate xong** (fallback/ảnh
gốc chưa resize), và Task 9.6/9.8 đều coi response 200 đó là "đã warm xong"
rồi không bao giờ đụng tới URL đó nữa — icon vỡ vĩnh viễn dù cache đã đúng
tinh thần "chỉ hit mạng 1 lần/enemy".
Không thể verify giả thuyết này qua network thật trong sandbox này
(`genshin-impact.fandom.com` / `static.wikia.nocookie.net` không nằm trong
allowlist mạng) — đây là suy luận từ đúng triệu chứng user mô tả + báo cáo
gốc của Task 9.6, KHÔNG phải xác nhận bằng request thật. User cần tự verify
lại bằng browser thật sau khi deploy.
Fix: `_warm_up_thumbnail()` đổi từ **1 GET duy nhất, quăng luôn** thành
**GET đầu (kích generate) + tối đa `_WARMUP_EXTRA_ATTEMPTS` GET nữa, mỗi lần
cách nhau `_WARMUP_RETRY_DELAY_SECONDS`** trước khi coi là "đã warm" — cho
Fandom đủ thời gian generate xong thật sự trước khi bất kỳ browser nào từng
chạm tới URL này. Vẫn best-effort (mọi lỗi mạng bị nuốt, không bao giờ raise
ra ngoài) và vẫn chỉ tốn thời gian chờ này **đúng 1 lần trong đời cache** cho
mỗi enemy (chạy lúc server-side, không chặn response tới browser).
Cache value thêm field `"warm_version": int` (so với `warmed: bool` cũ của
Task 9.8) để tự nâng cấp: entry cũ được warm bởi logic 1-GET (Task
9.6/9.8, `warm_version` vắng mặt hoặc = 1) — đúng là loại entry user đang
gặp lỗi — sẽ tự động được warm lại bằng logic mới (`warm_version = 2`) ở
lần cache-hit kế tiếp, không cần xoá tay `enemy_icons.json` cũ.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import requests

API_BASE = "https://genshin-impact.fandom.com/api.php"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
ICON_CACHE_FILE = Path(__file__).resolve().parent.parent / "cache" / "theater" / "enemy_icons.json"

# Task 9.9: current warm-up logic version. Bump this (and the warm-up logic
# below) again in the future if another "warm-up wasn't actually enough"
# bug shows up — every cache entry with an older/missing warm_version gets
# transparently re-warmed on its next cache-hit, no manual cache wipe needed.
WARM_VERSION = 2
_WARMUP_EXTRA_ATTEMPTS = 2
_WARMUP_RETRY_DELAY_SECONDS = 1.5


def _ensure_dir() -> None:
    ICON_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)


def _normalize_entry(raw: dict | str | None) -> dict:
    """Task 9.8/9.9: accept the pre-9.8 raw ``str | None`` shape, the 9.8
    ``{"url", "warmed"}`` shape, and the current ``{"url", "warm_version"}``
    shape — anything below the current ``WARM_VERSION`` (missing entirely,
    or the old boolean ``warmed`` field) comes back as ``warm_version=0`` so
    the next cache-hit (re-)warms it with the current logic instead of
    trusting a possibly-incomplete older warm-up."""
    if isinstance(raw, dict):
        return {"url": raw.get("url"), "warm_version": int(raw.get("warm_version") or 0)}
    return {"url": raw, "warm_version": 0}


def _load_cache() -> dict[str, dict]:
    if ICON_CACHE_FILE.exists():
        try:
            raw = json.loads(ICON_CACHE_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}
        return {name: _normalize_entry(entry) for name, entry in raw.items()}
    return {}


def _save_cache(data: dict[str, dict]) -> None:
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
    """Task 9.9: an initial GET to kick off Fandom's thumb resizer, then up
    to `_WARMUP_EXTRA_ATTEMPTS` more GETs of the *same* URL spaced
    `_WARMUP_RETRY_DELAY_SECONDS` apart, so generation has real wall-clock
    time to finish server-side before a browser ever requests this URL —
    Task 9.6/9.8's single GET could itself get back a 200 that isn't the
    finished thumbnail yet (see Task 9.9 module docstring). Best-effort:
    every attempt swallows its own exception (timeout, non-200, network
    down) — worst case we're back to the pre-9.6 race for this one icon,
    never a crash."""
    total_attempts = 1 + _WARMUP_EXTRA_ATTEMPTS
    for attempt in range(total_attempts):
        try:
            requests.get(url, headers=HEADERS, timeout=10)
        except Exception:
            pass
        if attempt < total_attempts - 1:
            time.sleep(_WARMUP_RETRY_DELAY_SECONDS)


def get_enemy_icon_url(enemy_name: str) -> str | None:
    """Cached lookup: the `pageimages` network call only happens the first
    time this enemy_name is ever seen (not per-season, not per-request).

    Task 9.8/9.9: the warm-up is independent of that — it must run (with the
    current `WARM_VERSION` logic) exactly once per enemy over the cache's
    lifetime, but it can legitimately still be outstanding on a cache *hit*
    (an entry saved before Task 9.6 existed, or warmed by an older/weaker
    version of the warm-up logic), so it is checked on every call regardless
    of hit/miss."""
    cache = _load_cache()
    if enemy_name in cache:
        entry = cache[enemy_name]
        if entry["url"] and entry["warm_version"] < WARM_VERSION:
            _warm_up_thumbnail(entry["url"])
            entry["warm_version"] = WARM_VERSION
            cache[enemy_name] = entry
            _save_cache(cache)
        return entry["url"]

    url = _fetch_icon_url(enemy_name)
    warm_version = 0
    if url:
        _warm_up_thumbnail(url)
        warm_version = WARM_VERSION
    cache[enemy_name] = {"url": url, "warm_version": warm_version}
    _save_cache(cache)
    return url
