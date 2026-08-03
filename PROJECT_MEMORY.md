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
- [ ] Task 3–12 (chưa bắt đầu code) — xem `Tasks.md` để biết thứ tự phụ thuộc.

## Known Bugs

_(chưa có — chưa bắt đầu code)_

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
- **Convention copy Task 2–5** (file parser/cache/pipeline/planner): copy **byte-identical**
  từ repo cũ, chỉ sửa import nội bộ trỏ sai đường dẫn package mới — KHÔNG dịch/đ viết lại
  docstring hay inline comment tiếng Việt sẵn có (dù CLAUDE.md nói "comment trong code:
  tiếng Anh"). Lý do: quy tắc "copy nguyên logic, không viết lại trừ khi cần" được ưu tiên
  cho các file parser phức tạp (wikitext, đếm độ sâu ngoặc) — dịch comment dễ sinh risk
  logic drift mà không tăng giá trị. Quy tắc "comment tiếng Anh" áp dụng cho **code mới
  viết** (Task 6 trở đi: `main.py`, `api.py`, frontend) và cho file được **trích rời** sang
  ngữ cảnh mới (Task 1 `enemy_data.py`: đã dịch module docstring sang tiếng Anh).
