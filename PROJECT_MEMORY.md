# PROJECT_MEMORY.md — Genshin Theater Coach

## Current Goal

Tách riêng phần coach Imaginarium Theater (cảnh báo counter quái) khỏi repo `genshin-ai-agent`
thành 1 project độc lập, chạy như local web app: double-click `run.bat` → mở `localhost` → UI
phong cách macOS. Không phụ thuộc code UID/Abyss/DB/LLM/Enka của repo cũ.

## Current Progress

- [x] `Architecture.md` — đã chốt: 4 lớp (Data / Domain / API / Presentation), FastAPI + static
      HTML/CSS/JS, `run.bat` launcher.
- [x] `Tasks.md` — đã chia 12 task nhỏ (1–3 file/task, có tiêu chí test).
- [x] `CLAUDE.md` — đã chốt quy tắc làm việc.
- [x] Task 1 — `app/enemy_data.py`: trích `ENEMY_DATA` (101 entry) verbatim khỏi
      `abyss_planner.py` của repo cũ, file độc lập, không còn import Abyss/DB/LLM/Enka.
      Đã verify: import OK, diff với bản gốc identical.
- [x] Task 2 — `app/theater_collector.py`: copy verbatim từ repo cũ (diff identical,
      zero change — file không có internal import nào cần sửa). Đã verify offline
      (7/7 test `parse_wikitext` với fixture giả lập) + mạng: `get_current_period_title()`
      trả đúng `Imaginarium Theater/Seasons/2026-08-01`, `get_current_theater_data()` trả
      12 act (mùa 2026-08 đã có Battles). Thêm `tests/test_theater_collector.py`.
- [x] Task 3 — `app/theater_cache.py` + `tests/test_theater_cache.py`: copy nguyên, 2 sửa
      logic (CACHE_FILE + `_ensure_dir`, xem Decisions). Test pass 4/4 (round-trip put/get,
      put xoá key cũ, get miss trả None, `_save` tạo thư mục `cache/theater/` lồng nhau).
- [x] Task 4 — `app/theater_pipeline.py` + `tests/test_theater_pipeline.py`: copy verbatim,
      sửa 2 import trỏ về `app.theater_cache` + `app.theater_collector`. Test pass 4/4 (mock
      collector: force_refresh ghi cache, lần 2 `force_refresh=False` đọc cache không gọi lại
      collector, serialize/deserialize round-trip, `TheaterDataError` propagate).
- [x] Task 5 — `app/theater_planner.py` + `tests/test_theater_planner.py`: copy verbatim,
      đổi `from genshin_agent.abyss_planner import ENEMY_DATA` → `from app.enemy_data import
      ENEMY_DATA`. Test pass 4/4 (ActData giả 1 act/1 battle/1 variant/2 quái: quái có trong
      `ENEMY_DATA` → `unknown=False` + use/avoid đúng; quái lạ → `unknown=True`; advantage/
      target/level carry-through; `format_warnings` chạy không lỗi tiếng Việt).
- [ ] Task 6–12 (chưa bắt đầu code) — Layer Domain (pipeline/planner) đã xong, tiếp theo là
      Layer API/Presentation: Task 6 (`main.py` FastAPI) → Task 7 (`api.py`) → Task 8/9
      frontend → Task 10 `run.bat` → Task 11 README/pyproject → Task 12 error UI (xem `Tasks.md`).

## Known Bugs

- Không có bug-known nào ở layer Data/Domain. Tasks 3/4/5 test tự động đều pass (4/4 mỗi file,
  mock collector nên không cần mạng). Lưu ý dài hạn: `theater_collector.py` parse wikitext
  seasonal — mùa sau wiki có thể đổi cấu trúc `{{Domain Enemies}}` và làm gãy parser; khi đó
  cần re-test thủ công Task 2 (`get_current_theater_data` cần mạng), không có test tự động cho
  phần fetch thật.

## Decisions

- **Phạm vi**: chỉ tách enemy-warning thuần theo quái, **không** mở rộng cá nhân hoá theo
  roster/đội hình người dùng (đã hỏi và chốt).
- **Cách chạy**: local web app qua `run.bat`, không phải desktop app PySide6 như bản cũ.
- **UI**: web, phong cách macOS (bo góc, đổ bóng nhẹ, `-apple-system` font stack).
- **Backend**: FastAPI + Uvicorn, không dùng framework frontend nặng (React/Vue) — vanilla
  HTML/CSS/JS vì chỉ là 1 SPA đơn giản, không cần build step.
- **`ENEMY_DATA`**: trích riêng ra `app/enemy_data.py`, tách khỏi `abyss_planner.py` của repo cũ
  để project mới không kéo theo code Abyss.
- **Nguồn dữ liệu**: giữ nguyên crawl từ `genshin-impact.fandom.com` (MediaWiki Action API) như
  repo cũ — không đổi nguồn.
- **Không fallback mùa cũ**: nếu mùa Theater hiện tại chưa có `Battles` trên wiki, báo lỗi rõ ràng
  (`TheaterDataError` → HTTP 4xx), giữ đúng hành vi đã chốt ở repo cũ, không tự lấy dữ liệu mùa
  trước để thay thế.
- **Cache**: giữ convention cache JSON theo `period_title`, copy nguyên `theater_cache.py`.
- **Task 3 — `theater_cache.py`: 2 thay đổi logic so với bản gốc `genshin_agent/theater_cache.py`
  (lý do: project mới là local web app, không có `genshin_agent/paths.py` + không đóng gói
  PyInstaller như repo cũ):**
  1. `from genshin_agent.paths import app_base_dir` + `CACHE_FILE = app_base_dir() / "theater_cache.json"`
     → đổi thành `from pathlib import Path` +
     `CACHE_FILE = Path(__file__).resolve().parent.parent / "cache" / "theater" / "theater_cache.json"`.
     Trỏ về thư mục `cache/theater/` đã có sẵn trong `.gitignore` (không commit dữ liệu runtime).
  2. Thêm `_ensure_dir()` gọi `CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)` trước khi ghi
     trong `_save()` — bản gốc dựa vào `app_base_dir()` (thư mục project gốc) luôn tồn tại, nhưng
     thư mục con `cache/theater/` thì chưa chắc có ở lần chạy đầu → phải tạo, nếu không `write_text`
     raise `FileNotFoundError`. Phần `_load/_save/get/put` còn lại copy nguyên.
- **Convention copy Task 2–5** (file parser/cache/pipeline/planner): copy **byte-identical**
  từ repo cũ, chỉ sửa import nội bộ trỏ sai đường dẫn package mới — KHÔNG dịch/đ viết lại
  docstring hay inline comment tiếng Việt sẵn có (dù CLAUDE.md nói "comment trong code:
  tiếng Anh"). Lý do: quy tắc "copy nguyên logic, không viết lại trừ khi cần" được ưu tiên
  cho các file parser phức tạp (wikitext, đếm độ sâu ngoặc) — dịch comment dễ sinh risk
  logic drift mà không tăng giá trị. Quy tắc "comment tiếng Anh" áp dụng cho **code mới
  viết** (Task 6 trở đi: `main.py`, `api.py`, frontend) và cho file được **trích rời** sang
  ngữ cảnh mới (Task 1 `enemy_data.py`: đã dịch module docstring sang tiếng Anh).
- **UTF-8 stdout trong test runner (Task 4/5)** — `theater_pipeline.py` và
  `theater_planner.py` (copy verbatim) có `print()` text tiếng Việt ("Dùng cache",
  "chưa có dữ liệu..."). Windows console mặc định cp1252 không encode được → test runner
  crash ở chính `print()` của production code. Fix: đầu mỗi test file gọi
  `sys.stdout.reconfigure(encoding="utf-8")` nếu có. **KHÔNG sửa** production code (giữ
  byte-identical theo convention Task 2–5) — chỉ đổi môi trường runner. Các test file về
  sau (cần sieci/LLM có in tiếng Việt) phải dùng cùng pattern này.
