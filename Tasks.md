# Tasks.md — Genshin Theater Coach

Chia nhỏ từ `Architecture.md`. Mỗi task: 1–3 file, làm được độc lập (mock input nếu task sau
chưa có), có tiêu chí test rõ ràng.

---

## Task 1 — Trích `enemy_data.py` độc lập khỏi Abyss

**Files:** `app/enemy_data.py`

Copy phần `ENEMY_DATA` (dict quái → use/avoid/note) đang nằm trong `abyss_planner.py` của repo cũ
sang file mới, đứng một mình, không import gì từ Abyss/DB/LLM/Enka.

**Test:**
- `python -c "from app.enemy_data import ENEMY_DATA; print(len(ENEMY_DATA))"` chạy được, không lỗi import.
- Không có dòng `import` nào trỏ tới module có chữ `abyss` trong file này.

---

## Task 2 — Copy `theater_collector.py`

**Files:** `app/theater_collector.py`

Copy nguyên file từ repo cũ, giữ nguyên logic crawl + parse wikitext từ genshin-impact.fandom.com.
Không sửa logic, chỉ sửa nếu có import nội bộ trỏ sai đường dẫn package mới.

**Test:**
- Chạy độc lập: `get_current_period_title()` trả về chuỗi đúng định dạng `YYYY-MM-01`.
- Gọi `get_current_theater_data()` (cần mạng) → trả `(period_title, list[ActData])` hoặc raise
  `TheaterDataError` nếu mùa mới chưa có `Battles` — không crash ngoài 2 kết quả này.

---

## Task 3 — Copy `theater_cache.py`

**Files:** `app/theater_cache.py`

Copy nguyên file, trỏ thư mục cache sang `cache/theater/` của project mới.

**Test:**
- `put("test-period", {"acts": []})` rồi `get("test-period")` trả lại đúng dict vừa lưu (round-trip).
- `get("khong-ton-tai")` trả `None`, không raise lỗi.

---

## Task 4 — Copy & nối `theater_pipeline.py`

**Files:** `app/theater_pipeline.py`

Copy từ repo cũ, sửa import trỏ về `app.theater_cache` và `app.theater_collector` (Task 2, 3).

**Test:**
- Mock `theater_collector.get_current_theater_data` trả sẵn dữ liệu giả → gọi
  `get_theater_data(force_refresh=True)` → kiểm tra `theater_cache` có ghi lại đúng cache.
- Gọi lần 2 với `force_refresh=False` → xác nhận đọc từ cache, không gọi lại mock collector.

---

## Task 5 — Nối `theater_planner.py` với `enemy_data.py`

**Files:** `app/theater_planner.py`

Copy từ repo cũ, đổi `from genshin_agent.abyss_planner import ENEMY_DATA` thành
`from app.enemy_data import ENEMY_DATA` (Task 1).

**Test:**
- Dựng 1 `ActData` giả (1 act, 1 battle, 1 variant, 2 quái: 1 quái có trong `ENEMY_DATA`,
  1 quái không có) → `generate_theater_warnings()` → quái có data trả `unknown=False` kèm
  use/avoid đúng, quái lạ trả `unknown=True`.

---

## Task 6 — Khung FastAPI (`main.py`)

**Files:** `app/main.py`

Tạo FastAPI app, mount thư mục `static/` làm static files, đăng ký router từ `api.py` (Task 7
có thể làm song song, để trống router tạm nếu chưa xong).

**Test:**
- `uv run uvicorn app.main:app` khởi động không lỗi.
- `GET /` trả về `index.html` (hoặc 404 tạm nếu Task 8 chưa xong — không phải lỗi 500).

---

## Task 7 — Route `GET /api/theater`

**Files:** `app/api.py`

Endpoint gọi `theater_pipeline.get_theater_data()` + `theater_planner.generate_theater_warnings()`,
serialize kết quả ra JSON. Bắt `TheaterDataError` → trả HTTP 409 (hoặc 4xx phù hợp) kèm message.

**Test:**
- Mock pipeline trả dữ liệu giả → gọi `GET /api/theater` (dùng `TestClient` của FastAPI) →
  JSON trả về đúng cấu trúc `{period_title, acts}`.
- Mock pipeline raise `TheaterDataError` → response có status lỗi + message, không phải HTTP 500 thô.

---

## Task 8 — Khung frontend tĩnh (macOS-style)

**Files:** `static/index.html`, `static/style.css`

Dựng layout rỗng: header, khu vực nội dung, nút "Cập nhật mùa mới". CSS theo phong cách macOS
(bo góc, đổ bóng nhẹ, `-apple-system` font stack).

**Test:**
- Mở `index.html` trực tiếp trên trình duyệt (không cần server) → layout hiển thị đúng, không vỡ CSS.
- Kiểm tra responsive cơ bản (thu nhỏ cửa sổ không bị tràn ngang).

---

## Task 9 — Logic fetch & render (`app.js`)

**Files:** `static/app.js`

Fetch `GET /api/theater`, render accordion Act → Battle (kèm stage effects) → Variant (kèm hệ
lợi thế) → từng quái (badge use/avoid, icon bounty).

**Test:**
- Dùng 1 JSON mẫu cố định (fixture) thay cho API thật → gọi hàm render → kiểm tra DOM sinh ra
  đúng số lượng Act/Battle/Variant/Enemy như fixture.
- Test riêng case quái `unknown=True` → hiển thị đúng dòng "chưa có dữ liệu".

---

## Task 10 — `run.bat`

**Files:** `run.bat`

Script: activate `uv`, chạy `uv run uvicorn app.main:app --port 8000`, sau đó
`start http://localhost:8000`.

**Test:**
- Double-click trên máy sạch (chưa mở terminal, đã cài Python + uv) → server chạy, trình duyệt
  tự mở đúng trang, không có cửa sổ terminal nào bị đóng đột ngột.

---

## Task 11 — `README.md` + `pyproject.toml`

**Files:** `README.md`, `pyproject.toml`

Khai báo dependency (`fastapi`, `uvicorn`, `requests`), hướng dẫn cài đặt (`uv sync`) và chạy
(double-click `run.bat`).

**Test:**
- Clone repo vào thư mục trống, chạy đúng theo README từ đầu đến lúc thấy UI trên `localhost` —
  không bước nào bị thiếu hoặc sai lệnh.

---

## Task 12 — Trạng thái lỗi/rỗng trên UI [DONE — xem PROJECT_MEMORY.md]

**Files:** `static/app.js`, `static/style.css`

Xử lý case API trả lỗi (mùa mới chưa có dữ liệu — `TheaterDataError`): hiển thị thông báo thân
thiện thay vì màn hình trắng hoặc lỗi console thô.

**Test:**
- Mock API trả lỗi 409 → UI hiển thị đúng thông báo, nút "Cập nhật mùa mới" vẫn bấm lại được.

---

## Thứ tự phụ thuộc (tham khảo, không bắt buộc làm tuần tự)

```
Task 1 ─┐
Task 2 ─┼─→ Task 4 ─┐
Task 3 ─┘           ├─→ Task 6 ─┐
Task 1 ──→ Task 5 ───┘          ├─→ Task 7 ─┐
                                 │           ├─→ Task 10 ─→ Task 11
Task 8 ──────────────────────→ Task 9 ──────┘
                                 └─→ Task 12
```

Task 1, 2, 3, 8 có thể làm song song ngay từ đầu vì không phụ thuộc file nào khác trong danh sách.
