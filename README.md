# Genshin Theater Coach

> Cảnh báo hệ khắc chế cho từng quái trong Imaginarium Theater theo đúng mùa hiện tại, giúp bạn
> chọn Wondrous Boon và chia đội đúng ngay từ Act đầu tiên thay vì dò lại wiki mỗi lần chơi.

[![Release](https://img.shields.io/github/v/release/tuananh511/genshin-theater-coach?include_prereleases&sort=semver)](https://github.com/tuananh511/genshin-theater-coach/releases)
[![License](https://img.shields.io/github/license/tuananh511/genshin-theater-coach)](LICENSE)
[![Build](https://img.shields.io/github/actions/workflow/status/tuananh511/genshin-theater-coach/tests.yml?branch=main&label=build)](https://github.com/tuananh511/genshin-theater-coach/actions/workflows/tests.yml)

## Overview

Local web app cảnh báo counter quái cho **Imaginarium Theater** (Genshin Impact) — tách riêng từ
[`genshin-ai-agent`](https://github.com/tuananh511/genshin-ai-agent), chỉ giữ đúng phần enemy
warning thuần (không UID/Abyss/DB/LLM/Enka).

Với mỗi mùa Theater hiện tại, tool crawl dữ liệu Act/Battle/Variant từ
`genshin-impact.fandom.com` và tra bảng `ENEMY_DATA` để gợi ý nên dùng hệ nào / tránh hệ nào cho
từng quái, kèm icon và bản Việt hoá mô tả stage effect. Có thêm panel roster để tự chia đội theo
Vigor và các Act Boss (xem `PROJECT_MEMORY.md` — Task 9.7/9.10 — số liệu Vigor/Boss lấy từ guide
cộng đồng, chưa tự verify qua wiki chính thức của project).

Chạy hoàn toàn local (`localhost`), không cần tài khoản, không gửi dữ liệu roster của bạn đi đâu —
roster lưu trong `localStorage` của trình duyệt.

## Features

- Cảnh báo hệ khắc chế theo từng quái, từng Act, tự cập nhật theo mùa Theater hiện tại (crawl
  trực tiếp từ wiki, không hardcode theo mùa cũ).
- Gợi ý Wondrous Boon nên nâng trước mỗi Act, đặc biệt trước 4 Act Boss (Act 3/6/8/10).
- Panel tự chia đội theo roster của bạn: theo dõi Vigor còn lại từng nhân vật, ưu tiên để dành
  carry cho Act Boss, và (từ Task 9.10) chỉ gợi ý đúng nhân vật Opening/Trial Cast cho Act 1 nếu
  bạn đánh dấu "có sẵn từ đầu".
- Icon quái + bản Việt hoá mô tả stage effect, không dùng AI/LLM (substring-replace + dict tay).
- UI phong cách macOS, không cần build step (HTML/CSS/JS thuần).
- Trạng thái loading/lỗi/rỗng rõ ràng trên UI — API lỗi (vd wiki chưa có dữ liệu mùa mới) hiển thị
  thông báo thân thiện thay vì màn trắng, nút "Cập nhật mùa mới" luôn bấm lại được.

## Installation

**Yêu cầu:**

- Windows (đã test), có mạng (crawl `genshin-impact.fandom.com` khi vào app hoặc bấm "Cập nhật
  mùa mới").
- Python ≥ 3.12.
- [`uv`](https://docs.astral.sh/uv/getting-started/installation/) — trình quản lý package/venv
  dùng cho project này.

**Cài đặt:**

```bash
git clone https://github.com/tuananh511/genshin-theater-coach
cd genshin-theater-coach
uv sync
```

## Usage

**Cách nhanh nhất (Windows):** double-click `run.bat`. File này tự làm 3 việc: `uv sync` (chỉ mất
thời gian ở lần chạy đầu), chạy server (`uv run uvicorn app.main:app --port 8000`), rồi tự mở
trình duyệt vào `http://localhost:8000`. Đóng cửa sổ terminal đó lại là server dừng.

**Chạy thủ công (không dùng `run.bat`):**

```bash
uv run uvicorn app.main:app --port 8000
```

Sau đó tự mở `http://localhost:8000`. Trên Windows, server **bắt buộc** chạy với biến môi trường
`PYTHONUTF8=1` (một số module in tiếng Việt ra stdout, console mặc định cp1252 sẽ crash server ở
lần fetch đầu tiên — xem `PROJECT_MEMORY.md`, mục Decisions):

```powershell
$env:PYTHONUTF8 = "1"
uv run uvicorn app.main:app --port 8000
```

**Chạy test:**

```bash
uv run pytest
```

Toàn bộ test chạy offline (network calls tới wiki đều được mock) — không cần mạng, không đụng
file cache thật. CI (`.github/workflows/tests.yml`) chạy đúng lệnh này trên mỗi push/PR vào
`main`.

**Cấu trúc project:**

```
app/            Data + Domain + API layer (FastAPI): crawl/cache/planner/route
static/         Frontend tĩnh (HTML/CSS/JS thuần, không build step)
tests/          Test cho app/ (pytest)
cache/theater/  Cache runtime theo mùa (tự tạo khi chạy, không commit — xem .gitignore)
```

Chi tiết kiến trúc: `Architecture.md`. Danh sách task đã chia nhỏ: `Tasks.md`. Lịch sử quyết
định + tiến độ: `PROJECT_MEMORY.md`.

## Roadmap

Toàn bộ 12 task nền tảng trong `Tasks.md` đã xong. Hướng còn mở, xem chi tiết ở `PROJECT_MEMORY.md`
(mục "Known Bugs" và các Task 9.x):

- Việt hoá mô tả stage effect mới coverage một phần (dict tay, không AI) — cần bổ sung dần khi
  gặp entry chưa dịch.
- Fix Task 9.9 (icon quái đôi khi vẫn hiện sai kích thước do Fandom generate thumbnail bất đồng
  bộ) mới suy luận từ triệu chứng, **chưa verify được qua network thật trong môi trường phát
  triển** — cần người dùng tự xác nhận lại bằng browser thật, có mạng.
- Task 9.10 (roster chỉ dùng Opening/Trial Cast ở Act 1) mới dừng ở mức user tự khai báo qua
  checkbox — chưa mô phỏng được chính xác thời điểm từng Alternate Cast được thêm vào (vốn ngẫu
  nhiên phía game, tránh đoán dữ liệu game theo đúng nguyên tắc của project).
- Đóng gói standalone executable (đang dừng ở chạy qua `uv`/`run.bat`, chưa đóng gói).

## License

[MIT](LICENSE) — xem file `LICENSE` để biết chi tiết.
