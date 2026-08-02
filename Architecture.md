# Architecture.md — Genshin Theater Coach (tách từ genshin-ai-agent)

## Bối cảnh

Repo cũ [`genshin-ai-agent`](https://github.com/tuananh511/genshin-ai-agent) hiện có 3 luồng phân tích độc lập
(`services.py`: `analyze_uid`, `analyze_abyss`, `analyze_theater`), dùng chung DB/Enka/LLM/report template
trong 1 app PySide6 duy nhất. Phần "coach" cho Imaginarium Theater (nhà hát giả tưởng) nằm rải trong 4 module:

- `theater_collector.py` — crawl + parse dữ liệu quái/màn từ genshin-impact.fandom.com (MediaWiki API)
- `theater_cache.py` — cache theo `period_title` (mùa)
- `theater_pipeline.py` — orchestrate fetch/cache, raise `TheaterDataError` nếu mùa mới chưa có dữ liệu
- `theater_planner.py` — sinh cảnh báo counter (dùng hệ gì / tránh hệ gì) cho từng quái, dựa vào bảng
  `ENEMY_DATA` hiện đang **tái dùng chung với Abyss** (import từ `abyss_planner.py`)

Đặc điểm quan trọng của phần này (khác Abyss/UID):
- **Không cần LLM, không cần Enka UID, không cần DB** — thuần crawl wiki + tra bảng dữ liệu tĩnh + logic code.
- Cảnh báo là **generic theo quái**, không cá nhân hoá theo roster người chơi (giữ nguyên như bản cũ).

## Requirements

- Tách phần coach Theater thành **project độc lập**, không phụ thuộc code UID/Abyss/DB/LLM của repo cũ.
- Giữ nguyên phạm vi tính năng: cảnh báo counter quái theo Act/Battle/Variant của mùa Theater hiện tại
  (không mở rộng cá nhân hoá theo đội hình — chốt: enemy warning thuần).
- Gỡ phụ thuộc chéo: trích riêng phần `ENEMY_DATA` liên quan khỏi `abyss_planner.py` thay vì import cả module Abyss.
- Cách chạy: **double-click 1 file `.bat`** → tự khởi động local server → tự mở trình duyệt vào `localhost`.
  Không yêu cầu người dùng tự mở terminal.
- Giao diện: web UI phong cách **macOS** (bo góc, đổ bóng nhẹ, font hệ San Francisco, layout gọn — không phải
  giao diện PySide6/desktop cũ).
- Vẫn giữ nguyên tắc cũ của repo: dữ liệu tính được bằng code (crawl, parse, tra bảng) dùng code thuần,
  không dùng AI cho phần này (theater vốn đã không dùng LLM).
- Không fallback dữ liệu mùa cũ khi mùa mới chưa có `Battles` trên wiki — giữ nguyên hành vi báo lỗi rõ ràng.

## Output

### 1. Folder structure

```
genshin-theater-coach/
├── run.bat                      # double-click: kích hoạt venv, start server, mở browser
├── pyproject.toml
├── uv.lock
├── README.md
├── app/
│   ├── main.py                  # tạo FastAPI app, mount static, đăng ký router
│   ├── api.py                   # route GET /api/theater, GET /api/health
│   ├── theater_collector.py     # copy nguyên từ repo cũ (crawl MediaWiki)
│   ├── theater_cache.py         # copy nguyên từ repo cũ
│   ├── theater_pipeline.py      # copy nguyên từ repo cũ
│   ├── theater_planner.py       # copy từ repo cũ, sửa import trỏ sang enemy_data.py mới
│   └── enemy_data.py            # ENEMY_DATA trích riêng ra khỏi abyss_planner.py — không còn phụ thuộc Abyss
├── static/
│   ├── index.html               # SPA 1 trang
│   ├── style.css                # theme macOS: rounded card, vibrancy, SF font stack
│   └── app.js                   # fetch /api/theater, render Act → Battle → Variant → Enemy
└── cache/
    └── theater/                 # file cache JSON theo period_title (giữ nguyên convention cũ)
```

### 2. Tech stack

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Backend | Python 3.12+, FastAPI + Uvicorn | Nhẹ, tự có docs `/docs`, dễ chạy local qua `uv run` |
| Package manager | `uv` | Đồng bộ convention với repo cũ |
| Crawl dữ liệu | `requests` (giữ nguyên `theater_collector.py`) | Đã chạy ổn ở repo cũ, không có lý do đổi |
| Cache | File JSON local (giữ nguyên `theater_cache.py`) | Đơn giản, không cần DB cho 1 tính năng generic |
| Frontend | HTML/CSS/JS thuần (không framework) | UI 1 trang, không cần build step — mở trực tiếp qua server local |
| UI style | macOS-style: rounded corners, subtle shadow, `-apple-system` font stack, light theme mặc định | Theo yêu cầu hình thức chạy |
| Khởi chạy | file `.bat` gọi `uv run uvicorn app.main:app` rồi `start http://localhost:8000` | Double-click, không cần terminal thủ công |

### 3. Architecture

Kiến trúc 4 lớp, tách rời để lớp trên không biết chi tiết lớp dưới:

```
┌─────────────────────────────────────────────┐
│ Presentation Layer                           │
│ static/index.html + app.js + style.css       │
│ (macOS-style SPA, gọi API bằng fetch)        │
└───────────────────┬───────────────────────────┘
                    │ HTTP GET /api/theater
┌───────────────────▼───────────────────────────┐
│ API Layer                                     │
│ app/api.py (FastAPI router)                   │
│ - nhận request, gọi Domain Layer               │
│ - serialize kết quả ra JSON                    │
│ - map TheaterDataError -> HTTP 4xx kèm message │
└───────────────────┬───────────────────────────┘
                    │
┌───────────────────▼───────────────────────────┐
│ Domain Layer (logic coach)                     │
│ app/theater_pipeline.py  — orchestrate         │
│ app/theater_planner.py   — sinh cảnh báo        │
│ app/enemy_data.py        — bảng use/avoid/note  │
└───────────────────┬───────────────────────────┘
                    │
┌───────────────────▼───────────────────────────┐
│ Data Layer                                     │
│ app/theater_collector.py — crawl + parse wiki  │
│ app/theater_cache.py     — đọc/ghi cache JSON  │
│ (nguồn: genshin-impact.fandom.com MediaWiki API)│
└─────────────────────────────────────────────┘
```

Nguyên tắc tách lớp:
- **Data Layer** không biết gì về cảnh báo/counter — chỉ trả về dữ liệu quái/màn thô (`ActData`).
- **Domain Layer** không biết gì về HTTP — nhận `ActData`, trả về `ActWarning`, có thể test độc lập không cần server chạy.
- **API Layer** chỉ làm nhiệm vụ chuyển đổi request/response, không chứa logic nghiệp vụ.
- **Presentation Layer** không gọi thẳng Python — chỉ nói chuyện qua JSON API, nên sau này có thể đổi UI
  (vd. desktop lại) mà không đụng backend.

### 4. Data flow

1. Người dùng double-click `run.bat` → script `uv run uvicorn app.main:app --port 8000` khởi động server,
   sau đó lệnh `start http://localhost:8000` mở trình duyệt mặc định.
2. Trình duyệt load `index.html` → `app.js` gọi `GET /api/theater` (mặc định `force_refresh=false`).
3. `api.py` nhận request → gọi `theater_pipeline.get_theater_data()`.
4. `theater_pipeline` kiểm tra cache theo `period_title` hiện tại (qua `theater_cache.py`):
   - **Cache hit** → deserialize JSON → trả `(period_title, acts)` ngay, không gọi mạng.
   - **Cache miss** → gọi `theater_collector.get_current_theater_data()` → crawl MediaWiki API của
     genshin-impact.fandom.com → parse wikitext (`{{Domain Enemies}}`, xử lý biến thể/bounty/nested template)
     → trả `ActData` → ghi lại cache.
   - Nếu mùa hiện tại chưa có section `Battles` trên wiki → raise `TheaterDataError` (không fallback mùa cũ).
5. `theater_planner.generate_theater_warnings(acts)` map từng `EnemyEntry` qua `enemy_data.ENEMY_DATA`
   (bảng dùng hệ gì / tránh hệ gì / ghi chú), sinh `list[ActWarning]`.
6. `api.py` serialize `ActWarning` → JSON, trả về frontend (hoặc trả lỗi rõ ràng nếu gặp `TheaterDataError`).
7. `app.js` render UI dạng accordion: Act → Battle (kèm stage effects) → Variant (kèm hệ lợi thế) → từng
   quái (icon cảnh báo bounty, badge hệ nên dùng/nên tránh), theme macOS.
8. Nút "Cập nhật mùa mới" trên UI gọi lại `GET /api/theater?force_refresh=true` để bỏ qua cache.

### 5. Milestones

**M0 — Trích xuất code nền**
- Copy nguyên `theater_collector.py`, `theater_cache.py`, `theater_pipeline.py`, `theater_planner.py` từ repo cũ.
- Trích riêng `ENEMY_DATA` từ `abyss_planner.py` thành `enemy_data.py` độc lập — xoá mọi import Abyss/DB/LLM/Enka.
- Chạy thử `theater_pipeline.get_theater_data()` + `theater_planner.generate_theater_warnings()` bằng script
  nhỏ để xác nhận logic vẫn đúng sau khi tách, chưa cần server.

**M1 — Backend API**
- Dựng FastAPI: `GET /api/theater`, `GET /api/health`.
- Xử lý `TheaterDataError` → trả HTTP response có message rõ ràng thay vì crash.
- Cache JSON ghi vào `cache/theater/` theo đúng convention cũ.

**M2 — Frontend macOS-style**
- `index.html` + `style.css` (rounded card, shadow nhẹ, `-apple-system` font, spacing kiểu macOS)
  + `app.js` fetch API và render accordion Act/Battle/Variant/Enemy.
- Badge/icon cho bounty target và hệ nguyên tố lợi thế.

**M3 — Local launcher**
- Viết `run.bat`: activate `uv`, chạy `uvicorn`, tự mở `http://localhost:8000`.
- Test double-click trên máy sạch (chưa mở terminal, chưa cài gì ngoài Python/uv).

**M4 — Hoàn thiện**
- README hướng dẫn cài đặt (`uv sync`, double-click `run.bat`).
- UI hiển thị đẹp trạng thái "mùa mới chưa có dữ liệu" thay vì lỗi thô.
- (Tuỳ chọn, để sau) đóng gói thành file thực thi độc lập nếu muốn phân phối không cần cài Python.
