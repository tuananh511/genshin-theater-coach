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
- [x] Task 6 — `app/main.py`: FastAPI app, include `api` router ở prefix `/api` TRƯỚC khi mount
      `static/` (html=True) ở root, `_STATIC_DIR.mkdir` runtime nếu thiếu → `GET /` trả 404 sạch
      (không 500) khi chưa có `index.html`. Code mới viết nên comment tiếng Anh. Test pass.
- [x] Task 7 — `app/api.py` + `tests/test_api.py`: `APIRouter` với `GET /health` + `GET /theater?
      force_refresh=bool`. Gọi `get_theater_data` + `generate_theater_warnings`, serialize
      `ActWarning`→JSON `{period_title, acts:[...]}`. `TheaterDataError`→HTTP 422 kèm `detail`
      (không 500). Test pass 5/5 (TestClient, mock pipeline: health ok, root không 500, serialize
      đúng cấu trúc end-to-end, 422+message khi raise, `force_refresh` truyền đúng).
- [x] **Smoke test thật** (milestone M1 xong): chạy `PYTHONUTF8=1 uvicorn app.main:app` thực,
      curl `/api/theater` → HTTP 200, crawl thật fandom wiki mùa `2026-08-01` trả 12 act đầy đủ
      (Act 9 có `is_bounty_target: true`, quái lạ `unknown: true`, note tiếng Việt serialize sạch).
      `/`, `/api/health`, `/docs` đều 200/404 đúng. Toàn test suite: 17/17 pass (4+4+4+5).
- [x] **Task 8** — `static/index.html` + `static/style.css` (macOS-style: `-apple-system` font
      stack, header sticky có backdrop-filter vibrancy, card bo góc + shadow đa lớp, badge
      use/avoid/bounty, chip variant, badge unknown, responsive `@media(max-width:640px)` +
      `prefers-reduced-motion`). Khung HTML có 1 `<article class="act" data-demo="placeholder">`
      tĩnh che đủ mọi cấp lồng (act→battle→variant→wave→enemy+badges) để verify CSS trước khi có
      JS. `#status` + `#acts` + `#btn-refresh` + `#period-title` có id cho Task 9 móc vào; chưa có
      `app.js`. **Verify thật:** `PYTHONUTF8=1 uvicorn app.main:app` → `GET /` HTTP 200 `text/html`
      4462 bytes (= `index.html`, không còn 404 như Task 6), `GET /style.css` HTTP 200 `text/css`
      11536 bytes (mimeType đúng), `GET /api/health` 200. Test thủ công browser (layout demo card +
      responsive thu hẹp cửa sổ): CSS dùng `max-width:880px` + `flex-wrap` ở các vùng dễ tràn
      (`season-bar`, `variant__meta`, `enemy__head`, `enemy__badges`) — user mở `localhost:8000`
      xác nhận trực quan. File demo chứa `'''Sample stage effect'''` (wiki markup) + `aura: Sắc bén`
      làm mẫu, Task 9 thay bằng data thật từ `/api/theater`.
- [x] **Task 9** — `static/app.js`: fetch `GET /api/theater` (+ `?force_refresh=true` khi bấm
      `#btn-refresh`), render accordion Act→Battle(stage effects)→Variant(advantage/target/level
      chip)→Wave→Enemy(badge use/avoid/bounty, dòng "chưa có dữ liệu" khi `unknown=true`). Xử lý
      wiki markup ở đúng 1 chỗ (frontend, per Known Bug đã ghi ở Task 8): `<br>`→`<br>` thật,
      `'''bold'''`→`<strong>`; `escapeHtml` trước khi tái chèn tag để an toàn XSS với dữ liệu wiki.
      Toggle accordion bằng inline `style.display` trên `.act__body` + class `is-open` (không sửa
      CSS — nằm ngoài phạm vi file Task 9). Status region (`#status`) xử lý loading/error (đọc
      `detail` từ HTTP 422)/empty.
      **Đổi 1 dòng ngoài phạm vi file Task 9**: thêm `<script src="app.js"></script>` vào cuối
      `static/index.html` (bắt buộc phải có để app.js chạy được, comment cũ ở Task 8 đã dự kiến
      việc này: "app.js (Task 9) ... Not part of Task 8").
      **Test**: không có test framework JS trong repo (đúng Decision "vanilla, không build step"
      — không thêm Jest/npm vào project). Viết `static/test-app.html` — nạp `app.js` làm classic
      script + 1 fixture JSON cố định (2 act/3 battle/4 variant/6 enemy, 2 unknown) inline, gọi
      thẳng `renderActs()`, tự assert số lượng `.act/.battle/.variant/.enemy` + case unknown +
      wiki markup bằng JS thuần, in PASS/FAIL ra trang (mở bằng browser, cùng kiểu "test thủ công
      qua browser" như Task 8, khác là có assertion tự động thay vì chỉ nhìn mắt).
      **Đã verify (ngoài repo, qua Node+jsdom tạm thời, không commit)**: chạy `test-app.html` →
      8/8 assertion PASS. Ngoài ra lấy dữ liệu thật từ `cache/theater/theater_cache.json` (mùa
      2026-08-01, 12 act) chạy qua `generate_theater_warnings` + `_serialize_act` rồi feed vào
      `renderActs()` thật — render sạch 12 act/76 enemy/27 unknown/4 bounty, không crash.
      (Không test được `/api/theater` qua server thật trong sandbox này vì
      `genshin-impact.fandom.com` không nằm trong allowlist mạng của sandbox → 403 ngay ở bước
      lấy `period_title`; đây là giới hạn môi trường, không phải bug — Task 2 đã verify mạng thật
      lúc trước rồi.)

- [x] **Task 9.5** — Fix bug thật (không phải Known Bug cũ đã ghi): `buildChip()` chèn value bằng
      `document.createTextNode()` nên `<br>` luôn hiện literal dù `wikiToHtml()` đã viết đúng —
      đổi sang `innerHTML` + `wikiToHtml()`. `act.description` cũng bị sót (còn dùng `textContent`)
      — sửa tương tự. Cả 2 chỗ này KHÔNG nằm trong `test-app.html` fixture cũ (fixture demo không
      có `<br>` thật trong description/chip) nên 8/8 assertion cũ vẫn PASS dù bug tồn tại — bài học:
      fixture test phải cố tình có `<br>` trong mọi field raw-markup, không chỉ `stage_effects`.
    - **Icon quái** (`app/enemy_icons.py`, mới): lookup ảnh qua chính Fandom đang crawl
      (`action=query&prop=pageimages`, khớp theo `enemy_name` = page title), cache **vĩnh viễn**
      trong `cache/theater/enemy_icons.json` (file riêng, KHÔNG dùng chung `theater_cache.py` vì
      `put()` ở đó xoá hết mùa cũ mỗi lần gọi — icon phải sống lâu hơn 1 mùa). Wire vào
      `api.py::_serialize_enemy` → field `icon_url` (None nếu miss, không raise). `app.js` render
      `<img class="enemy__icon">` trong `.enemy__name-group` nếu có `icon_url`.
    - **Việt hoá** (`app/vi_localize.py`, mới) — **không dùng AI/LLM**, đúng quyết định Architecture.md
      ("thuần code, không dùng AI"): 2 cơ chế tách biệt —
      1. `target`/`level_raw`/`advantage`: substring-replace nhãn template cố định lặp lại mỗi Act
         ("Easy Mode", "Defeat all opponents", "X reactions have an advantage"...) — an toàn vì
         là từ vựng cố định, không phải câu văn tự do.
      2. `description`/`stage_effects`: exact-match dict `TEXT_VI` (cùng convention `enemy_data.py`
         — "chỉ hardcode đã xác nhận"), vì đây là văn Fandom editor tự viết, không phải chuỗi gốc
         game, không có cách dịch mảnh an toàn nếu không dùng AI. Text chưa có trong dict → giữ
         nguyên tiếng Anh (không crash, không dịch sai). Tên nguyên tố/phản ứng (Pyro, Electro-
         Charged...) **cố tình không dịch** — khớp convention sẵn có trong `enemy_data.py` (note
         tiếng Việt vẫn giữ tên nguyên tố tiếng Anh).
      Wire vào `api.py`: `_serialize_act`/`_serialize_battle` gọi `localize()` (mechanism 2),
      `_serialize_variant` gọi `localize(..., short=True)` (mechanism 1).
    - Test mới: `tests/test_vi_localize.py` (7 test), `tests/test_enemy_icons.py` (3 test, mock
      `requests.get` + redirect `ICON_CACHE_FILE` sang temp dir — không đụng cache thật/mạng).
      `tests/test_api.py` cập nhật: patch `get_enemy_icon_url` (tránh gọi mạng thật khi test), sửa
      assertion `target` theo bản dịch mới, và fix riêng 1 test cũ đã lỗi thời (`test_root_is_not_
      a_500_when_no_index` giả định `static/` rỗng — sai từ khi Task 8 thêm `index.html`, `GET /`
      giờ trả 200 chứ không phải 404 — đổi tên thành `test_root_is_not_a_500`, assert 200).
      **Full suite: 32/32 pass offline** (không tính network thật, sandbox này không có
      `genshin-impact.fandom.com` trong allowlist mạng nên không smoke-test `/api/theater` qua
      server thật được — verify trên máy Windows có mạng khi chạy `run.bat`).

- [ ] Task 10–12 — Task 10 `run.bat` (nhớ `PYTHONUTF8=1` trước `uvicorn`) → Task 11 `README.md` +
      `pyproject.toml` → Task 12 error UI polish. Task 9 cần thêm 1 bước test thủ công còn lại:
      mở `localhost:8000` thật bằng browser (Windows, có mạng) để xác nhận accordion/badge/wiki
      markup hiển thị đúng bằng mắt — `test-app.html` mới chỉ verify DOM structure, chưa verify
      CSS áp đúng trong browser thật.

## Known Bugs

- Không có bug-known nào ở layer Data/Domain/API. Toàn test suite (32 test) đều pass offline.
  Lưu ý dài hạn: `theater_collector.py` parse wikitext seasonal — mùa sau wiki có thể đổi cấu
  trúc `{{Domain Enemies}}` và làm gãy parser; khi đó cần re-test thủ công Task 2 + curl thật
  `/api/theater` (cần mạng), không có test tự động cho phần fetch thật.
- **Việt hoá (Task 9.5) — coverage một phần, có chủ đích**: `TEXT_VI` trong `vi_localize.py`
  chỉ dịch text đã hardcode; Act/Arcana Challenge mới xuất hiện mùa sau sẽ hiện tiếng Anh cho
  đến khi ai đó thêm bản dịch tay vào dict (đúng convention `enemy_data.py`). Đây là quyết định
  đã chốt (không dùng AI), không phải bug — xem "Decisions" bên dưới.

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
  sau (cần mạng/LLM có in tiếng Việt) phải dùng cùng pattern này.
- **`PYTHONUTF8=1` cho server thật (Task 6/7)** — cùng root cause như UTF-8 stdout test runner
  ở trên: `theater_pipeline.py`/`theater_planner.py` (copy verbatim) có `print()` tiếng Việt
  trên stdout. Khi chạy uvicorn server thật trên Windows (stdout mặc định cp1252), chính
  `print(f"[Theater] Fetch mới...")` raise `UnicodeEncodeError` → ASGI lỗi → `GET /api/theater`
  trả **HTTP 500** (test dùng TestClient không bắt được vì mock pipeline → không gọi `print`).
  Fix: chạy server với **Python UTF-8 mode** (`PYTHONUTF8=1`) — biến môi trường, **không sửa**
  production code. Đây là lý do `run.bat` (Task 10) **bắt buộc** set `PYTHONUTF8=1` trước khi
  `uvicorn` — nếu quên, server 500 ngay lần fetch đầu. Đã verify: `PYTHONUTF8=1 uvicorn
  app.main:app` → `/api/theater` HTTP 200, crawl thật trả 12 act, note tiếng Việt sạch.
- **Task 9.5 — không dùng AI/LLM cho việt hoá**: giữ đúng quyết định Architecture.md ("phần này
  vốn đã không dùng LLM"). Việt hoá bằng substring-replace (nhãn cố định) + exact-match dict
  (văn tự do, hardcode tay từng entry) thay vì gọi Gemini/model nào dịch tự động — đổi lại là
  coverage một phần (xem Known Bugs), nhưng không kéo thêm dependency AI/API key vào project vốn
  chủ đích "thuần code".
- **HTTP 422 cho `TheaterDataError` (Task 7)** — chọn 422 (Unprocessable Entity) thay vì 409 vì
  request hợp lệ nhưng dữ liệu mùa hiện tại chưa tạo ra được (vd wiki chưa có `Battles` cho tháng
  mới). 422 tách biệt với lỗi server generic (500) và bad request (400), mang `detail` text gốc
  cho frontend hiển thị. Cùng tinh thần "không fallback dữ liệu cũ" đã chốt.
