"""
character_data.py — Auto-crawl danh sách playable character + element/weapon/
quality từ genshin-impact.fandom.com, để làm DB cho UI chọn nhân vật nhanh.

Task 9.8 — quyết định: KHÔNG hardcode danh sách nhân vật (khác `enemy_data.py`
là bảng counter cố định, hiếm đổi). Nhân vật mới ra mỗi ~6 tuần (patch), nếu
hardcode sẽ phải sửa code mỗi lần — đi ngược đúng cái mục đích ban đầu của DB
này (chọn nhanh, không phải thêm việc bảo trì). Nên: crawl + cache có TTL, tự
làm mới định kỳ, không cần sửa code khi có nhân vật mới.

Cấu trúc dữ liệu đã verify bằng probe thật (không đoán — probe script + kết
quả nằm trong hội thoại Task 9.8, KHÔNG lưu trong repo):
  1. Trang `Character/List` KHÔNG chứa bảng nhân vật trong wikitext — bảng đó
     được sinh bởi template `{{Characters by Category Table|Playable
     Characters|...}}` (Lua/DPL, mở rộng lúc render) → không parse được từ
     wikitext thô của trang này.
  2. Hướng đúng: `action=query&list=categorymembers&cmtitle=Category:Playable
     Characters` → danh sách tên trang thật (135 trang tại thời điểm probe).
  3. Wikitext của TỪNG trang nhân vật (vd. "Diluc") có khối
     `{{Character Infobox\n|quality = 5\n|weapon = Claymore\n|element = Pyro
     \n|name = Diluc\n...}}` — field phẳng `key = value` mỗi dòng, đứng ngay
     đầu trang (section 0, trước heading đầu tiên) → parse bằng regex theo
     dòng, không cần cân ngoặc `{{ }}` lồng nhau.
  4. Batch bằng `action=query&titles=A|B|C...&prop=revisions&rvprop=content
     &rvsection=0` (rvsection=0 chỉ lấy phần trước heading đầu — luôn chứa đủ
     Infobox) để không phải bắn 135 request riêng lẻ — gộp tối đa
     BATCH_SIZE trang/request.

Cache: giống enemy_icons.py về format ({"characters": [...], "fetched_at":
ISO timestamp}), nhưng có TTL (mặc định 7 ngày) chứ KHÔNG "cached
indefinitely" — vì đây là dữ liệu thay đổi theo patch, khác icon quái vốn
gần như không đổi.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

API_BASE = "https://genshin-impact.fandom.com/api.php"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
CACHE_FILE = Path(__file__).resolve().parent.parent / "cache" / "character_data.json"
CACHE_TTL = timedelta(days=7)
BATCH_SIZE = 50  # giới hạn an toàn cho query đa trang không cần bot flag

_INFOBOX_FIELD_RE = re.compile(r"^\|\s*(name|quality|weapon|element)\s*=\s*(.+?)\s*$", re.MULTILINE)


def _ensure_dir() -> None:
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)


def _load_cache() -> dict | None:
    if not CACHE_FILE.exists():
        return None
    try:
        return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def _save_cache(characters: list[dict]) -> None:
    _ensure_dir()
    payload = {
        "characters": characters,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
    }
    CACHE_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def _is_stale(cache: dict) -> bool:
    try:
        fetched_at = datetime.fromisoformat(cache["fetched_at"])
    except (KeyError, ValueError):
        return True
    return datetime.now(timezone.utc) - fetched_at > CACHE_TTL


def _fetch_playable_character_titles() -> list[str]:
    """`Category:Playable Characters` → tên trang thật (đã verify: 135 trang,
    gồm cả "Aether"/"Lumine" tách riêng, không có entry "Traveler" gộp)."""
    resp = requests.get(
        API_BASE,
        params={
            "action": "query",
            "list": "categorymembers",
            "cmtitle": "Category:Playable Characters",
            "cmlimit": "500",
            "format": "json",
        },
        headers=HEADERS,
        timeout=15,
    )
    resp.raise_for_status()
    data = resp.json()
    members = data.get("query", {}).get("categorymembers", [])
    # ns=0 (trang thường) — phòng khi category lỡ chứa page khác namespace
    return [m["title"] for m in members if m.get("ns") == 0]


def _fetch_wikitext_batch(titles: list[str]) -> dict[str, str]:
    """Batch `titles` (tối đa BATCH_SIZE/lần) → {title: wikitext section 0}.
    rvsection=0 = phần trước heading đầu tiên, luôn chứa đủ Character Infobox."""
    resp = requests.get(
        API_BASE,
        params={
            "action": "query",
            "titles": "|".join(titles),
            "prop": "revisions",
            "rvprop": "content",
            "rvsection": "0",
            "format": "json",
        },
        headers=HEADERS,
        timeout=20,
    )
    resp.raise_for_status()
    data = resp.json()
    pages = data.get("query", {}).get("pages", {})
    out: dict[str, str] = {}
    for page in pages.values():
        title = page.get("title")
        revisions = page.get("revisions")
        if title and revisions:
            out[title] = revisions[0].get("*", revisions[0].get("slots", {}).get("main", {}).get("*", ""))
    return out


def _parse_character_infobox(title: str, wikitext: str) -> dict | None:
    """Trả về {"name", "quality", "weapon", "element"} hoặc None nếu trang
    không có Character Infobox (vd. trang lạc trong category do lỗi wiki)."""
    infobox_idx = wikitext.find("{{Character Infobox")
    if infobox_idx == -1:
        return None
    # Infobox luôn nằm ở đầu section 0 -> cắt từ đó tới hết là đủ an toàn,
    # field name/quality/weapon/element luôn nằm sớm trong block (đã verify
    # qua "Diluc" — 4 field này nằm trước bất kỳ template lồng nhau nào như
    # {{Relative Type|...}} ở phần Family phía sau).
    block = wikitext[infobox_idx:]
    fields = dict(_INFOBOX_FIELD_RE.findall(block))
    quality_raw = fields.get("quality")
    try:
        quality = int(quality_raw) if quality_raw else None
    except ValueError:
        quality = None
    element = fields.get("element")
    weapon = fields.get("weapon")
    if not element or not weapon:
        # Không đủ field cốt lõi -> coi như parse thất bại, bỏ qua (best-effort,
        # không muốn 1 trang lỗi format làm hỏng cả roster).
        return None
    return {
        "name": fields.get("name") or title,
        "quality": quality,
        "weapon": weapon,
        "element": element,
    }


def _fetch_character_roster() -> list[dict]:
    titles = _fetch_playable_character_titles()
    characters: list[dict] = []
    for i in range(0, len(titles), BATCH_SIZE):
        batch = titles[i : i + BATCH_SIZE]
        wikitext_by_title = _fetch_wikitext_batch(batch)
        for title in batch:
            wikitext = wikitext_by_title.get(title)
            if not wikitext:
                continue
            parsed = _parse_character_infobox(title, wikitext)
            if parsed:
                characters.append(parsed)
    characters.sort(key=lambda c: c["name"])
    return characters


def get_character_roster(force_refresh: bool = False) -> list[dict]:
    """Danh sách nhân vật {"name", "quality", "weapon", "element"} cho UI chọn
    nhanh. Cache TTL 7 ngày — patch mới ra thì lần gọi đầu sau TTL sẽ tự crawl
    lại, không cần sửa code. Best-effort: nếu crawl lỗi (mất mạng, wiki đổi
    cấu trúc, v.v.) mà vẫn còn cache cũ (dù đã stale) thì trả cache cũ thay vì
    raise — có DB hơi cũ vẫn tốt hơn là app sập."""
    cache = _load_cache()
    if cache and not force_refresh and not _is_stale(cache):
        return cache["characters"]

    try:
        characters = _fetch_character_roster()
    except (requests.RequestException, ValueError):
        if cache:
            return cache["characters"]
        return []

    if not characters and cache:
        # Crawl chạy nhưng ra rỗng (vd. wiki đổi cấu trúc Infobox) -> nghi ngờ
        # lỗi hơn là thật sự 0 nhân vật, giữ cache cũ thay vì xoá sạch DB.
        return cache["characters"]

    _save_cache(characters)
    return characters
