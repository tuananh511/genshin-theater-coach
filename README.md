# Genshin Theater Coach

Local web app cảnh báo counter quái cho **Imaginarium Theater** (Genshin Impact) — tách riêng từ
[`genshin-ai-agent`](https://github.com/tuananh511/genshin-ai-agent), chỉ giữ đúng phần enemy
warning thuần (không UID/Abyss/DB/LLM/Enka).

Với mỗi mùa Theater hiện tại, tool crawl dữ liệu Act/Battle/Variant từ
`genshin-impact.fandom.com` và tra bảng `ENEMY_DATA` để gợi ý nên dùng hệ nào / tránh hệ nào cho
từng quái, kèm icon và bản Việt hoá mô tả stage effect. Có thêm panel roster để tự chia đội theo
Vigor và các Act Boss (xem `PROJECT_MEMORY.md` — Task 9.7 — số liệu Vigor/Boss lấy từ guide cộng
đồng, chưa tự verify qua wiki chính thức của project).

## Yêu cầu

- Windows (đã test), có mạng (crawl `genshin-impact.fandom.com` khi vào app hoặc bấm "Cập nhật
  mùa mới").
- Python ≥ 3.12.
- [`uv`](https://docs.astral.sh/uv/getting-started/installation/) — trình quản lý package/venv
  dùng cho project này.

## Chạy nhanh

1. Cài `uv` theo link ở trên (chỉ cần làm 1 lần).
2. Double-click `run.bat`.

`run.bat` tự làm 3 việc: `uv sync` (cài dependency vào `.venv/`, chỉ mất thời gian ở lần chạy
đầu), chạy server (`uv run uvicorn app.main:app --port 8000`), rồi tự mở trình duyệt vào
`http://localhost:8000`. Đóng cửa sổ terminal đó lại là server dừng.

## Chạy thủ công (không dùng `run.bat`)

```bash
uv sync
uv run uvicorn app.main:app --port 8000
```

Sau đó tự mở `http://localhost:8000`. Trên Windows, server **bắt buộc** chạy với biến môi trường
`PYTHONUTF8=1` (một số module in tiếng Việt ra stdout, console mặc định cp1252 sẽ crash server ở
lần fetch đầu tiên — xem `PROJECT_MEMORY.md`, mục Decisions):

```powershell
$env:PYTHONUTF8 = "1"
uv run uvicorn app.main:app --port 8000
```

## Chạy test

```bash
uv run pytest
```

Toàn bộ test chạy offline (network calls tới wiki đều được mock) — không cần mạng, không đụng
file cache thật.

## Cấu trúc project

```
app/            Data + Domain + API layer (FastAPI): crawl/cache/planner/route
static/         Frontend tĩnh (HTML/CSS/JS thuần, không build step)
tests/          Test cho app/ (pytest)
cache/theater/  Cache runtime theo mùa (tự tạo khi chạy, không commit — xem .gitignore)
```

Chi tiết kiến trúc: `Architecture.md`. Danh sách task đã chia nhỏ: `Tasks.md`. Lịch sử quyết
định + tiến độ: `PROJECT_MEMORY.md`.
