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

- [x] **Task 10** — `run.bat`: kiểm tra `uv` đã cài (`where uv`), `uv sync`, set `PYTHONUTF8=1`,
      mở trình duyệt tới `http://localhost:8000` trong 1 cửa sổ `cmd` phụ ẩn (`start "" /min cmd
      /c "timeout /t 2 >nul & start ... http://localhost:8000"`) rồi mới chạy `uv run uvicorn
      app.main:app --port 8000` ở foreground. **Khác literal task text** ("chạy uvicorn sau đó
      start browser" — không khả thi vì `uvicorn` block foreground mãi): browser phải mở **song
      song** (delay 2s chờ server sẵn sàng) chứ không phải tuần tự sau khi uvicorn "chạy xong".
      CRLF line ending (theo convention `genshin-ai-agent/run_gui.bat`), không dùng dấu tiếng
      Việt trong `echo` (console Windows cp1252 mặc định không hiển đúng, khác với `print()` của
      `app/` chạy dưới `PYTHONUTF8=1`).
      Test: verify logic tương đương trên Linux sandbox (`PYTHONUTF8=1 uv run uvicorn ... &` rồi
      `curl GET /` + `GET /api/health` → cả 2 đều 200) — không test được `.bat` thật (cần Windows),
      user cần tự double-click verify trên máy Windows thật (tiêu chí Task 10 yêu cầu máy sạch).

- [x] **Task 11** — `README.md` + `pyproject.toml`: khai báo dependency runtime (`fastapi`,
      `uvicorn[standard]`, `requests`) + dev (`pytest`, `httpx` — `starlette.testclient` cần
      `httpx`), `requires-python = ">=3.12"`, thêm `.python-version` (`3.12`, theo convention
      `genshin-ai-agent/`). README: yêu cầu cài đặt, chạy nhanh qua `run.bat`, chạy thủ công +
      lý do bắt buộc `PYTHONUTF8=1`, chạy test, sơ đồ cấu trúc thư mục.
      **Bug thật bắt được lúc verify theo đúng README** (không phải đoán): `uv run pytest` (không
      chỉ định thư mục, đúng như README hướng dẫn) tự động collect luôn
      `genshin-ai-agent/tests/*` (repo cũ nằm cạnh trong cùng cây thư mục, xem `.gitignore`) →
      4 file lỗi import (thiếu dependency LLM/DB của repo cũ, không cài trong project mới) →
      `pytest` thoát với `Interrupted: 4 errors during collection`, không chạy được test nào cả.
      Fix: thêm `testpaths = ["tests"]` vào `[tool.pytest.ini_options]` — giới hạn pytest chỉ quét
      `tests/` của project này. Verify lại bằng clone giả lập thật (tar-copy sang thư mục sạch,
      không mang theo `.venv`/`.git` cũ) → làm đúng từng bước README từ đầu (`uv sync` → `uv run
      pytest` → `uv run uvicorn` → `curl GET /` + `GET /api/health`) → tất cả pass, khớp tiêu chí
      Task 11 ("không bước nào bị thiếu hoặc sai lệnh"). Thêm `.pytest_cache/` vào `.gitignore`
      (thiếu sót cũ, phát hiện khi chạy `uv run pytest` tạo thư mục rác chưa được ignore).

- [x] **Task 12** — error/empty UI: hoá ra `loadTheater()`/`setStatus()` (Task 9) **đã** xử lý
      đúng cả 3 case (loading/error/empty, `status--*` CSS đã có sẵn trong `style.css`) — phần
      còn thiếu thật sự của Task 12 chỉ là **chưa có test nào chứng minh việc đó**, nên không tự
      tick "done" mà viết test trước. `static/test-error-state.html` (theo đúng convention
      `test-app.html`/`test-team-plan.html`: mock cố định, tự assert, in PASS/FAIL) — mock
      `window.fetch` (đặt **trước** khi `app.js` load, vì DOMContentLoaded auto-wire của app.js
      tự gọi `loadTheater(false)` ngay khi thấy `#btn-refresh`, dùng chính lần gọi tự động đó làm
      Scenario 1) qua 4 kịch bản: (1) HTTP 422 kèm `detail` thật từ backend (`TheaterDataError`,
      xem "422 not 409" ở Decisions) → đúng `status--error` + hiển thị nguyên message backend, nút
      không bị khoá; (2) bấm lại nút sau lỗi (gọi thẳng `loadTheater(true)`, đúng hàm click handler
      gọi) → load thành công, trạng thái lỗi biến mất, acts render lại; (3) API trả 200 nhưng
      `acts: []` → đúng `status--empty`, không phải `status--error`; (4) `fetch()` tự reject (mất
      mạng hoàn toàn, không phải chỉ non-2xx) → vẫn `status--error` thân thiện, không phải màn
      trắng/lỗi console thô, nút vẫn bấm lại được.
      **Chạy thật bằng Playwright + Chromium** (không đoán DOM/JS chạy đúng): `python3 -m
      http.server` serve `static/`, Playwright mở `test-error-state.html`, đợi `window.__testsDone`
      → **11/11 assertion PASS**. Bug nhỏ bắt được khi viết test: lần đầu polling-wait sai
      (`!statusEl.classList.contains("status--loading")` đúng ngay từ đầu vì `status` khởi tạo
      `class=""` — không chứa `status--loading` nhưng cũng chưa hề chạy xong) → check quá sớm, cả
      2 assertion đầu FAIL oan; sửa lại chờ đúng tín hiệu thật (`window.__fetchCalls.length >= 1`
      rồi `await` chính promise đó) mới ra 11/11 PASS. Regression: chạy lại
      `test-app.html`/`test-team-plan.html` qua Playwright sau khi sửa `app.js` — vẫn "TẤT CẢ
      PASS", không đổi hành vi cũ.
      Task 9 vẫn còn nợ 1 bước test thủ công không tự động hoá được trong sandbox này: mở
      `localhost:8000` thật bằng browser (Windows, có mạng) để xác nhận accordion/badge/wiki
      markup hiển thị đúng bằng mắt — `test-app.html`/`test-error-state.html` mới verify DOM +
      logic, chưa verify CSS áp đúng trong browser thật.

- [x] **Task 9.6** — Fix 3 bug thật do user báo qua test thủ công (browser thật, có mạng):
    - **Icon quái không hiện lần đầu, hiện sau khi reload thủ công**: root cause xác nhận được —
      Fandom's thumbnail resizer (`scale-to-width-down/N`) tạo ảnh resize **lazy**, request đầu
      tiên tới đúng URL đó có thể trả về ảnh sai kích thước/chưa generate xong; request sau (khi
      browser tự request lại) mới đúng. Fix 2 lớp:
      1. `app/enemy_icons.py::get_enemy_icon_url()` — thêm `_warm_up_thumbnail()`: 1 GET thử
         (best-effort, nuốt lỗi) vào chính URL thumbnail ngay sau khi cache lần đầu, để Fandom
         generate xong thumbnail **trước khi** browser người dùng bao giờ request tới.
      2. `static/app.js::buildEnemyIconEl()` (mới, tách từ code inline cũ trong `buildEnemyEl`) —
         `onerror` retry 1 lần (cache-bust query param), tự `.remove()` icon nếu vẫn lỗi (tránh
         icon vỡ hiện trên UI).
      Test mới: `tests/test_enemy_icons.py` thêm 2 test (warm-up gọi đúng URL thumbnail ở lần
      request thứ 2, warm-up fail không chặn kết quả) — sửa `test_fetch_and_cache_hit` cũ (giờ
      2 network call thay vì 1 do có warm-up).
    - **Việt hoá thiếu**: 2 nguyên nhân xác nhận được (đọc thẳng `cache/theater/theater_cache.json`
      mùa thật `2026-08-01`, không đoán):
      1. Bản dịch mô tả Act 3 (Knuckle Duckle, con vịt) **đã có sẵn** trong `TEXT_VI` từ Task 9.5
         nhưng bị miss vì key lệch: text gốc thật kết thúc bằng `"...instead..."` (dấu `...`) còn
         key trong dict chỉ có `"instead."` — lệch 1 ký tự nên exact-match lookup fail âm thầm.
         Sửa key cho khớp byte-for-byte.
      2. Các câu target như `"Defeat as many opponents as possible (at least 20)..."`,
         `"Defeat 24 opponents"` chứa **số biến đổi theo mùa** — cơ chế substring cố định của
         Task 9.5 không cover được các mẫu có số. Viết lại `_localize_short()` từ dict
         substring-replace sang **list regex có thứ tự** (`_SHORT_PATTERNS_VI`, `\d+` capture
         group giữ nguyên số) — vẫn cùng nguyên tắc an toàn "từ vựng cố định, không phải câu văn
         tự do" như Task 9.5, chỉ thêm khả năng match số biến đổi.
      Đồng thời bổ sung bản dịch đầy đủ còn thiếu cho `TEXT_VI` (Act 6/8/10, Arcana Challenge II,
      9 stage effect) — lấy nguyên văn từ `theater_cache.json` thật, không đoán câu chữ.
      Test: `tests/test_vi_localize.py` từ 7 → 18 test (numbered-template regex, mismatched-key
      regression, exact-match cho các entry mới).
    - **Logo 🎭**: đổi sang 1 SVG gốc tự vẽ (badge gradient tím-vàng + hình ngôi sao 4 cánh,
      gợi "Stellas"/hệ đánh giá sao của Theater) thay vì emoji mặt nạ kịch generic — **không** dùng
      bất kỳ asset/logo thật nào của Genshin Impact (đúng nguyên tắc bản quyền: không tái tạo
      IP có bản quyền). `static/index.html` (inline `<svg>`) + `static/style.css`
      (`.app-title__icon svg`).
      **Full suite: 47/47 pass offline** (18 vi_localize + 5 enemy_icons + 4 theater_cache +
      7 theater_collector + 4 theater_pipeline + 4 theater_planner + 5 api).

- [x] **Task 9.7** — Roster planner + Vigor/boss-reservation, theo yêu cầu user (xem "Decisions" —
      **đảo ngược quyết định phạm vi cũ** ở Task đầu tiên). Ban đầu định crawl thêm "Featured
      Characters"/"Alternate Cast Elements" từ trang mùa trên wiki, nhưng **không verify được cấu
      trúc wikitext thật** trong sandbox này (`genshin-impact.fandom.com` không trong allowlist
      mạng của cả `bash_tool` lẫn `web_fetch`) — vi phạm quy tắc CLAUDE.md "không suy đoán dữ liệu
      game", nên đổi hướng theo yêu cầu user: cho user tự nhập roster của họ (tên + hệ + tick "để
      dành cho Boss"), công cụ gợi ý chia team theo từng Act.
    - **Grounded qua web search** (không đoán, có nguồn — xem comment đầu `computeTeamPlan` trong
      `app.js`): mỗi nhân vật có đúng **2 Vigor**, mỗi Battle Event dùng hết 1 Vigor, hết Vigor thì
      khoá không dùng lại được trong lượt chơi; 4 Act Boss (Climactic Showdown) thật là **Act 3, 6,
      8, 10**. Đây là kiến thức lấy từ nhiều guide người chơi độc lập sau training cutoff, **không**
      phải từ chính wikitext của project (khác toàn bộ phần data còn lại) — flag rõ để user tự đối
      chiếu với UI game thật nếu thấy sai.
    - **Cố tình KHÔNG hardcode database nhân vật→hệ nguyên tố**: danh sách nhân vật Genshin liên tục
      tăng mỗi patch, hardcode dễ sai/thiếu nhân vật mới — user tự nhập hệ khi thêm vào roster thay
      vì công cụ đoán. Toàn bộ tính năng nằm ở `static/app.js` (không đụng backend/API): roster lưu
      `localStorage` (đây là webapp thật chạy trong browser người dùng, không phải Claude artifact,
      nên `localStorage` dùng bình thường được — khác với giới hạn "không localStorage" chỉ áp dụng
      cho artifact).
    - `computeTeamPlan(acts, roster)` (pure function) — với mỗi Act: đếm số `battles[]` = số Battle
      Event, gom `advantage` (đã Việt hoá sẵn từ backend) từ mọi variant làm "hệ có thể gặp", chọn
      team ưu tiên (a) đúng pool reserve/non-reserve theo loại Act, (b) đúng hệ lợi thế, chỉ dùng
      pool còn lại (fallback) khi pool chính **rỗng hoàn toàn** — bug thật bắt được lúc code: ban
      đầu logic "fill đủ 4 slot" vẫn kéo cả nhân vật reserve vào Act thường khi roster nhỏ hơn 4
      người (vì còn "chỗ trống" trong team dù không cần) — sửa thành chỉ fallback khi pool chính
      rỗng, verify lại bằng Node script chạy trực tiếp `computeTeamPlan` với fixture trước khi ship.
    - Gợi ý Fantasia Flowers: text tĩnh (không simulate số lượng hoa cụ thể vì không có số liệu xác
      nhận) — ưu tiên Companion Event khi roster mỏng, dồn Wondrous Boon khi đã đủ quân, chọn boon
      đúng hệ/phản ứng ghi trong "Lợi thế" của Act sắp tới (đặc biệt trước Act Boss).
    - Test: `static/test-team-plan.html` (theo đúng convention `test-app.html` — fixture cố định,
      tự assert, in PASS/FAIL). Đã verify riêng `computeTeamPlan`/`collectActAdvantages` bằng Node
      chạy trực tiếp (ngoài repo, không commit) trước khi viết test HTML, khớp kết quả mong đợi.

- [x] **Task 9.9** — Fix bug thật do user báo lại (icon quái vẫn vỡ từ Task 9.5 tới giờ, có ảnh
      chụp browser làm bằng chứng): mở thẳng link icon → HTTP 200 nhưng **sai kích thước thật**
      (vd 300×171 thay vì đúng 200×200 theo `pithumbsize=200`) → icon coi như vỡ trên UI. F5 không
      sửa được; chỉ mở lại đúng URL đó sau một lúc mới ra đúng ảnh. Root cause suy luận được từ
      đúng triệu chứng này (**không verify được qua network thật** — `genshin-impact.fandom.com`/
      `static.wikia.nocookie.net` không nằm trong allowlist mạng của sandbox, xem chi tiết trong
      docstring `app/enemy_icons.py`): giả thuyết gốc của Task 9.6/9.8 ("1 request warm-up là đủ
      để Fandom generate xong") sai — generate là bất đồng bộ phía Fandom, 1 request có thể nhận
      về response 200 nhưng chưa phải bản đã generate xong, và code cũ coi response đó là "đã warm"
      rồi không bao giờ đụng lại URL đó nữa → vỡ vĩnh viễn.
      Fix: `app/enemy_icons.py::_warm_up_thumbnail()` — từ 1 GET duy nhất thành 1 GET kích generate
      + 2 GET nữa cách nhau 1.5s (`_WARMUP_EXTRA_ATTEMPTS`, `_WARMUP_RETRY_DELAY_SECONDS`) trước
      khi coi là "đã warm". Cache value đổi field `warmed: bool` (Task 9.8) → `warm_version: int`
      (`WARM_VERSION = 2`) để tự nâng cấp: mọi entry cũ (kể cả loại đã `warmed: true` bởi logic cũ
      — đúng loại đang nằm trong `cache/theater/enemy_icons.json` thật của user, 60 entry) tự được
      warm lại bằng logic mới ở lần cache-hit kế tiếp, không cần xoá tay file cache.
      **Chưa verify được bằng network thật** (lý do nêu trên) — đây là fix hợp lý nhất suy ra được
      từ triệu chứng, không phải xác nhận bằng request thật tới Fandom. User cần tự mở lại app
      thật (có mạng) sau khi deploy, quan sát icon các quái mới/đã cache có còn vỡ không; nếu vẫn
      còn, cần tăng `_WARMUP_EXTRA_ATTEMPTS`/`_WARMUP_RETRY_DELAY_SECONDS` hoặc tìm hướng khác (vd
      kiểm tra kích thước ảnh trả về thật bằng Pillow — hiện chưa làm vì muốn giữ project không
      thêm dependency mới, xem "Decisions").
      Test: `tests/test_enemy_icons.py` viết lại theo `warm_version` — thêm
      `test_task_98_warmed_entry_still_gets_rewarmed_task_99` (regression đúng bug report thật:
      entry `warmed: true` kiểu cũ vẫn phải được warm lại), sửa các test còn lại theo số lần GET
      mới (1 kích + N retry) và mock `time.sleep` (không chờ thật khi chạy test).
      **Full suite: 55/55 pass offline** (`uv run pytest`/`pytest tests/` — 18 vi_localize + 7
      enemy_icons + 4 theater_cache + 7 theater_collector + 4 theater_pipeline + 4 theater_planner
      + 5 api + 6 test_api còn lại tính theo file thật, xem output `pytest -q`).

- [x] **Task 9.10** — Fix 2 bug logic thật do user báo (team planner Task 9.7):
      1) *"1 act chỉ cần 1 team chứ sao lại 1 team đánh 2 lần trong 1 act rồi tụt vigor thành 0
      luôn?"* — đúng bug thật: `computeTeamPlan` cũ coi mỗi entry trong `act.battles[]` là 1 Battle
      Event tuần tự riêng (`for (let i = 0; i < battleCount; i++)`), nhưng `battle_name` thật ra là
      **lựa chọn độ khó thay thế** cho CÙNG 1 trận (vd "Normal" / "Elite Assault") — chọn 1 trong 2,
      không đánh cả hai. Verify qua web search (traveler.gg guide 4.7/4.8): *"Usually, there's
      either Battle: Normal or Battle: Elite... choose the Battle that would be easiest"* — rõ ràng
      là lựa chọn (OR), không phải tuần tự (AND). Fix: `computeTeamPlan` giờ chọn **đúng 1 team +
      trừ Vigor đúng 1 lần / Act**, bất kể Act có bao nhiêu `battles[]`; danh sách tên lựa chọn độ
      khó (`battleOptions`) vẫn hiển thị nhưng chỉ mang tính thông tin, không tốn thêm Vigor. Field
      `battleTeams: string[][]` (1 mảng/battle) đổi thành `team: string[]` (1 mảng/Act); UI bỏ nhãn
      "Trận 1/Trận 2" gây hiểu lầm, chỉ còn 1 dòng "Đội hình:".
      2) *"mới vào thì chỉ có char 'dùng thử' còn char khác phải dùng điểm đổi mới có, sao lại ghép
      char chưa có?"* — đúng bug thật: `computeTeamPlan` cũ cho Act 1 chọn tự do từ toàn bộ roster,
      trong khi thực tế đầu mùa chỉ có Opening/Trial Cast, phần còn lại (Alternate Cast) chỉ có dần
      qua Companion Event — **ngẫu nhiên ai được thêm khi nào**, không thể mô phỏng chính xác timeline
      mà không đoán dữ liệu game (xem CLAUDE.md "không đoán dữ liệu game"). Fix có giới hạn, không
      đoán số: thêm field roster mới `starting: boolean` ("Có sẵn từ đầu") do **user tự khai báo**
      (checkbox mới trong `roster-form`) — nếu có ít nhất 1 nhân vật được đánh dấu, **chỉ Act 1**
      (act đầu tiên có battle để lên kế hoạch) bị giới hạn chọn trong số đó; từ Act 2 trở đi vẫn
      dùng toàn bộ roster như cũ (xấp xỉ — không biết chính xác ai đã join, nhưng hợp lý hơn "có
      sẵn hết ngay Act 1"). Nếu user chưa tick ai, giữ hành vi cũ (không khoá cứng) + hiện gợi ý
      "Mẹo: tick 'có sẵn từ đầu'..." trên Act 1 (field `startingCastHint`).
      Test: viết lại `static/test-team-plan.html` theo shape `team` mới + 3 fixture mới (2 lựa chọn
      độ khó chỉ tốn 1 Vigor; Act 1 bị giới hạn đúng khi có cờ `starting`; Act 1 KHÔNG bị giới hạn
      khi chưa ai tick). **Chạy thật bằng Playwright + Chromium** (`test-team-plan.html`,
      `test-app.html`, `test-error-state.html` cùng lúc) → cả 3 file "TẤT CẢ PASS". `pytest tests/`
      backend không đổi gì (bug thuần frontend) → vẫn 55/55 pass.

- [x] **Task 9.11** — user gửi lại ảnh chụp DevTools thật (2 ảnh, cùng 1 URL icon, cùng nguyên
      `?cb=...`): ảnh 1 = mở tab mới từ `<img>` đang lỗi trong app → ảnh vỡ hẳn (không phải sai
      kích thước như Task 9.9 tưởng — box 300×171 khớp chính xác kích thước mặc định CSS
      "replaced element không có intrinsic size" của trình duyệt khi ảnh load thất bại thật, không
      phải dữ liệu ảnh thật); ảnh 2 = gõ lại đúng URL đó vào address bar, Enter → ảnh thật hiện
      đúng 150×200 (khớp `scale-to-width-down/150`). Bằng chứng RÕ RÀNG hơn Task 9.9 nhiều: cùng
      hệt 1 URL, không đổi gì, chỉ khác đúng 1 biến — **thời gian thực trôi qua** giữa 2 lần thử →
      xác nhận chắc chắn root cause là timing bất đồng bộ phía Fandom (không phải sai size, không
      phải cần đổi query param).
      Nhận ra hạn chế thật của fix Task 9.9: warm-up phía server (Python) chỉ retry tối đa ~4.5s
      (3 lần × 1.5s) — không có gì đảm bảo đủ với timing thật của Fandom, và quan trọng hơn: **kể
      cả warm-up có "chờ đủ", warm-up đó không giúp gì cho lần load ĐẦU TIÊN thật sự của trình
      duyệt user** nếu lần đó rơi đúng vào khoảng thời gian generate chưa xong — server không thể
      biết trước khi nào browser sẽ request.
      Fix (đổi trọng tâm sang client-side, nơi có thể tận dụng đúng "thời gian thực trôi qua" mà
      user tự xác nhận là hoạt động): `buildEnemyIconEl()` trong `static/app.js` — từ "retry đúng 1
      lần, ngay lập tức, thêm `_retry=` param" (Task 9.6, gần như vô dụng vì không có delay) đổi
      thành **retry tối đa 4 lần, giãn cách tăng dần 1.5s/3s/6s/10s (tổng ~20.5s), dùng lại NGUYÊN
      VẸN url gốc mỗi lần** (không thêm query param như trước — nếu Fandom key cache generate theo
      full URL, thêm query mới mỗi lần retry có thể khiến mỗi lần lại phải generate lại từ đầu,
      phản tác dụng). Hết ngân sách retry thì icon tự gỡ khỏi DOM (giữ nguyên hành vi cũ, tránh để
      icon vỡ lộ liễu). Server-side warm-up (Task 9.9) vẫn giữ nguyên, không đổi — vẫn có ích để
      giảm khả năng cần retry, chỉ không còn là tuyến phòng thủ chính.
      Test: thêm block test cho `buildEnemyIconEl` vào `static/test-app.html` — monkey-patch
      `window.setTimeout` chạy callback ngay lập tức (tránh test phải chờ thật ~20s), verify: (1)
      src ban đầu đúng iconUrl gốc; (2) sau 4 lần lỗi vẫn dùng lại ĐÚNG url gốc, không đổi query;
      (3) lần lỗi thứ 5 (vượt ngân sách) → icon tự gỡ khỏi DOM. **Chạy thật bằng Playwright +
      Chromium** — `test-app.html`/`test-team-plan.html`/`test-error-state.html` đều "TẤT CẢ PASS".
      Vẫn KHÔNG verify được qua network Fandom thật (lý do như Task 9.9) — nhưng lần này cơ chế
      fix bám sát đúng bằng chứng user cung cấp (retry cách nhau bằng thời gian thực, không đổi
      URL) nên tự tin hơn Task 9.9 nhiều.

- [x] **Task 9.11b** — user phản hồi thêm: gợi ý đội hình "chỉ nên là gợi ý", và nêu ví dụ thật:
      Act 2 mùa này có 2 "phòng" (2 biến thể/variant trong cùng 1 battle) đòi hỏi hệ khác nhau
      (phòng 1 hợp Lôi/Băng — né Hydro; phòng 2 lại ưu tiên Hydro) — điều mà `collectActAdvantages`
      cũ (gộp advantage của MỌI variant/battle trong Act thành 1 danh sách chung) không thể hiện
      được: user không biết đội hình gợi ý có thật sự đáp ứng được CẢ 2 phòng hay không.
      Fix (phần rõ ràng, làm ngay — phần "gợi ý đổi xuyên Act" còn mơ hồ, đã hỏi lại user, xem
      Current Progress phía trên): thêm `collectActRooms(act)` — nhóm advantage theo từng
      variant/phòng riêng biệt (dedupe theo đúng text, KHÔNG gộp phòng khác nhau vào 1 danh sách
      như hàm cũ). `computeTeamPlan` tính thêm `rooms: [{advantages, covered}]` mỗi Act — `covered`
      = đội hình gợi ý (1 team/Act, giữ nguyên Task 9.10) có ai hợp hệ phòng đó không.
      `renderTeamPlan` hiển thị danh sách phòng kèm ✓/⚠ theo từng Act (chỉ khi Act có ≥2 phòng khác
      nhau), cộng 1 dòng disclaimer cố định "chỉ là GỢI Ý... tự điều chỉnh theo roster thật".
      Test: thêm fixture vào `static/test-team-plan.html` (Act 2 phòng Electro/Cryo vs Hydro, roster
      chỉ có Electro) verify `collectActRooms` tách đúng 2 nhóm, `covered` đúng true/false từng
      phòng, và `renderTeamPlan` render đúng 2 dòng phòng + 1 dòng có class `--uncovered` + luôn có
      dòng disclaimer. **Chạy thật bằng Playwright + Chromium** — cả 3 file test "TẤT CẢ PASS".

- [x] **Task 9.12** — user chọn rõ hướng qua câu hỏi lựa chọn: "Tự tối ưu: tính toán phân bổ nhân
      vật hợp lý xuyên suốt cả mùa" (không chỉ cảnh báo suông như Task 9.11b). Viết lại thuật toán
      `computeTeamPlan` từ "giải từng Act độc lập, theo đúng thứ tự Act" sang **giải toàn mùa cùng
      lúc**: gom TẤT CẢ yêu cầu hệ của mọi phòng ở mọi Act thành 1 danh sách "task", xếp ưu tiên
      Act Boss trước (weight 2 so với weight 1 Act thường — đúng tinh thần `reserve` vốn có), rồi
      trong cùng nhóm ưu tiên thì theo đúng thứ tự Act; xử lý task theo đúng thứ tự ưu tiên đó,
      dùng chung 1 quỹ Vigor — để 1 nhân vật hiếm không bị "dùng hết" ở 1 Act thường chỉ vì nó đứng
      trước trong danh sách, trong khi 1 Act Boss phía sau cần đúng hệ đó hơn.
      Đây là **heuristic tham lam theo thứ tự ưu tiên, không phải lời giải tối ưu tuyệt đối** (giải
      đúng nghĩa "tối ưu toàn cục" cần 1 solver thật — cố tình không thêm vào project theo đúng tinh
      thần "không kéo thêm dependency" đã chốt ở Decisions) — nhưng đã giải quyết đúng trọng tâm
      user phàn nàn: Act Boss không còn bị "hết người" chỉ vì Act thường xếp trước dùng trước.
      Route ngân sách còn lại (fill đội hình lên đủ 4 người, chỉ mang tính hiển thị/thực tế, không
      ảnh hưởng coverage) chia 2 giai đoạn: (A) đảm bảo MỌI Act có ít nhất 1 người trước (ưu tiên
      Boss trước, hết Vigor thì thôi) rồi mới (B) mới lấp đầy các Act còn dư slot — tránh 1 nhân vật
      hiếm bị tiêu nốt Vigor cuối vào slot phụ (không cần thiết) ở 1 Act không quan trọng, trong khi
      1 Act khác đang trống hoàn toàn.
      Phòng chưa được cover giờ báo rõ lý do (`room.reason`): `"none-in-roster"` (chưa có hệ này
      trong roster — cần Companion Event), hay `"spent-elsewhere"` kèm `spentOn: string[]` (CÓ nhân
      vật hợp nhưng thuật toán đã ưu tiên xếp cho Act quan trọng hơn — liệt kê rõ Act nào) — đây
      chính là phần "gợi ý đổi" user yêu cầu ban đầu. `roomStatusText()` mới trong `renderTeamPlan`
      hiện đúng 3 dạng thông báo tương ứng. Đổi điều kiện hiện breakdown phòng: trước chỉ hiện khi
      Act có >1 phòng, giờ hiện cả khi Act chỉ có 1 phòng nhưng phòng đó KHÔNG được cover (để lý do
      "đã ưu tiên cho Act khác" luôn hiển thị được, không chỉ khi có nhiều phòng).
      Test: viết lại `static/test-team-plan.html` — fixture cũ (Task 9.10/9.11) phải sửa lại 1 chỗ
      (fill 2 giai đoạn thay vì 1, tránh nhân vật hiếm bị lấp vào Act không quan trọng trước khi Act
      trống hoàn toàn được cấp người) + thêm fixture mới đúng trọng tâm Task 9.12: 1 nhân vật Hydro
      duy nhất, 2 Vigor, được 3 Act cùng cần (2 thường + 1 Boss) — verify Act Boss LUÔN giành được 1
      lượt bất kể thứ tự trong input, chỉ đúng 1 Act thường còn lại giành được lượt kia, Act thường
      thua cuộc báo đúng lý do `spent-elsewhere` kèm đúng tên Act đã nhận (bao gồm Act Boss), và UI
      hiển thị đúng dòng "đã ưu tiên...cho: Act 3". **Chạy thật bằng Playwright + Chromium** — cả 3
      file test "TẤT CẢ PASS". `pytest tests/` backend không đổi (bug thuần frontend) → 55/55 pass.

- [x] **Task 9.13** — user gửi lại bằng chứng DevTools THẬT (Network tab), không phải suy đoán:
      request icon lỗi trả về `404` nhưng `content-type: image/jpeg` (server CÓ tạo ảnh, chỉ từ
      chối phục vụ), trong khi gõ thẳng URL đó vào address bar luôn `200` ngay lần đầu — kể cả ở
      chế độ ẩn danh. Biến duy nhất khác nhau giữa 2 case: header `Referer` (browser tự gửi khi
      load `<img src>`, không gửi khi navigate bằng URL gõ tay). Đây đúng dấu hiệu Fandom/Fastly
      chặn hotlink theo Referer — **không phải** timing tạo thumbnail async như 2 giả thuyết trước
      (Task 9.6/9.9/9.11), vốn được đưa ra khi sandbox không truy cập được Network tab thật.
      Fix: `icon.referrerPolicy = "no-referrer"` trong `buildEnemyIconEl()` (`static/app.js`) —
      browser không gửi Referer khi load `<img>`, khớp đúng case gõ URL luôn thành công. Viết lại
      docstring hàm để đính chính root cause thật, không còn nhắc thuyết timing cũ. Giữ nguyên
      retry loop 4 lần cũ làm lớp phòng thủ phụ (network chập chờn thật) — không còn là cơ chế
      chính. Không đổi `static/test-app.html` — assertion cũ chỉ check `src`, không check
      `referrerPolicy`, vẫn pass nguyên không cần sửa.

- [x] **Task 9.14** — Quyết định pivot concept sản phẩm: "Team Planner" (`computeTeamPlan`, Task
      9.7–9.12 — 1 team gợi ý/Act, giải season-wide theo ưu tiên Act Boss) → **"Theater Run
      Coach"**. Nguồn: nhận xét ngoài (ChatGPT, dán nguyên văn — xem `Genhshin_nhà_hát.md` gốc user
      upload) chỉ ra `computeTeamPlan` tối ưu "ghép đúng hệ cho 1 Act", nhưng cái quyết định thắng
      Nhà Hát là **quản lý Vigor theo giá trị TƯƠNG LAI của từng nhân vật** (dùng phí 1 carry mạnh
      ở Act dễ có thể là lý do thiếu người ở Act Boss sau). Đồng ý hướng, nhưng triển khai theo
      **Phase nhỏ** (đúng `CLAUDE.md`: không rewrite domain model 1 lần).
      **Phase 1** (5/7 mục đề xuất gốc, xem `Architecture.md` mục "Product pivot" để đọc đầy đủ lý
      do từng mục): Power rating (1–5) trên roster; Character Value scoring (power + encounter
      weight tái dùng Boss×2 sẵn có + future-boss-value dựa trên `BOSS_ACT_NAMES`/`advantage` đã
      có, KHÔNG cần Encounter model mới); nhãn KEEP/SAFE TO SPEND; CORE/FILLER thay team phẳng;
      `reason` string mỗi pick. Toàn bộ vẫn ở frontend, không đụng backend, không thêm AI.
      **Cố tình KHÔNG làm ở Phase 1** (dời Phase 2/3, lý do chi tiết trong `Architecture.md`):
      Encounter model đầy đủ (Threat/Timer/mechanic — data không có trên wiki, thêm vào là tự đoán
      dữ liệu game, phạm nguyên tắc cốt lõi `CLAUDE.md`); Role field (Main DPS/Support — DB nhân
      vật hiện chỉ có quality/weapon/element, suy role từ đó là đoán); Live Run Coach/`RunState`
      thật (cần state 1 run cụ thể mà app hiện chưa lưu, roster đang là danh sách tĩnh).
      `Architecture.md` và `Tasks.md` (task 13–17) đã viết lại theo phạm vi Phase 1 này.

- [x] **Task 13 (Phase 1)** — Field `power` (1–5) trên roster + migration. Thêm hằng số
      `POWER_MIN/POWER_MAX/POWER_DEFAULT` (1/5/3) và 2 hàm thuần: `normalizePower(rawPower)` (ép
      mọi giá trị input — thiếu, sai kiểu, ngoài khoảng, số thập phân — về số nguyên 1–5 hợp lệ,
      fallback `POWER_DEFAULT` thay vì throw) và `migrateRosterMember(raw)` (spread nguyên `raw`,
      chỉ ghi đè `power` — không bao giờ làm mất field khác của member cũ). `loadRosterFromStorage`
      map mọi entry qua `migrateRosterMember` trước khi trả về, nên roster lưu từ trước Task 13
      (không có `power`) hay bị sửa tay localStorage (giá trị `power` hỏng) đều tự vá khi load,
      không mất member nào. `renderRoster` thêm `<select>` Power (★1–5) mỗi hàng, đổi giá trị gọi
      thẳng `saveRosterToStorage()` (không gọi `refreshRosterUi()` — Task 13 chưa có logic nào đọc
      `power` để cần tính lại team plan, để dành đúng Task 14/15/16). Form thêm mới
      (`roster-input-power`, `static/index.html`, mặc định chọn sẵn ★3) đọc qua `normalizePower`
      khi submit, hint text panel roster thêm 1 dòng giải thích Power hiện chỉ lưu, gợi ý team
      chưa dùng số này. CSS `.roster-list__power` tối giản, tái dùng token màu/border sẵn có.
      Test: file mới `static/test-roster.html` (đúng convention `test-app.html`/`test-team-plan.html`
      — fixture cố định, tự assert, in PASS/FAIL) — 31 assertion: `normalizePower` (giá trị hợp lệ
      giữ nguyên; `undefined`/`null`/`0`/`6`/`-3`/số thập phân/chuỗi không phải số/`NaN` → default;
      chuỗi số hợp lệ `"3"` vẫn coerce đúng); `migrateRosterMember` (member cũ không có `power` →
      default, giữ nguyên mọi field khác; `power` ngoài khoảng → sửa về default; `power` hợp lệ →
      giữ nguyên); `loadRosterFromStorage` với `localStorage` thật qua key test riêng
      (`gtc_roster_v1__test13`, backup/restore key thật `gtc_roster_v1` quanh test để không đụng
      roster thật nếu ai mở file test cùng origin) — roster cũ 2 member không `power` migrate đủ,
      không mất tên/hệ/reserve/starting; roster trộn (1 power hợp lệ, 1 hỏng, 1 thiếu) → migrate
      đúng từng trường hợp, không mất member; JSON hỏng hoàn toàn → vẫn trả `[]` không throw (hành
      vi cũ giữ nguyên); JSON hợp lệ nhưng không phải mảng → trả `[]` an toàn; `renderRoster` —
      mỗi member có đúng 1 `<select>` Power 5 option, giá trị hợp lệ hiển thị đúng, giá trị hỏng
      (`0`) hiển thị bằng default thay vì `"0"`, đổi Power qua UI cập nhật đúng field trên member
      object VÀ gọi `saveRosterToStorage()` thật (verify `localStorage` phản ánh giá trị mới).
      **Chạy thật, không phải suy đoán**: dùng jsdom (npm, không commit vào repo — đúng tiền lệ
      "Node+jsdom tạm thời" đã dùng trước Task 9.7) + `python -m http.server` để có origin
      `http://` thật (localStorage cần origin thật, không chạy được qua `file://`) — **31/31 PASS**
      cho `test-roster.html`, và chạy lại cả 3 file test cũ để confirm không có regression:
      `test-app.html` 12/12, `test-team-plan.html` 27/27, `test-error-state.html` 11/11 — tổng
      81/81 PASS. Không chạy được Playwright/Chromium thật trong sandbox này (không có mạng tới
      CDN tải Chromium) — như thường lệ, cần user tự chạy lại bằng Playwright thật trước khi merge
      nếu muốn xác nhận độc lập với jsdom. `pytest tests/` backend không đổi gì (Task 13 thuần
      frontend, không đụng `app/*.py`) → vẫn 55/55 pass (không chạy lại vì không file backend nào
      thay đổi).
    - **Sửa vị trí file (phát hiện đầu Task 14, không phải nội dung mới)**: bản zip Task 13 giao
      trước đó (`app.js`, `index.html`, `style.css`, `test-roster.html`) nằm nhầm ở **root** repo
      thay vì `static/` — `static/app.js` thật (committed) vẫn thiếu cả Task 13 lẫn fix referrer
      Task 9.13. Đã copy 4 file từ root vào đúng `static/`, xoá bản root thừa. Xác nhận bằng diff
      (bỏ CRLF): 4 file root = đúng 4 file `static/` cộng thêm đúng phần Task 13/9.13, không lệch
      logic nào khác — chỉ là sửa vị trí, không sửa lại nội dung Task 13.

- [x] **Task 14 (Phase 1)** — `CharacterScore`: heuristic tính điểm nhân vật + quyết định
      KEEP/SAFE TO SPEND, tách biệt hoàn toàn khỏi `computeTeamPlan` (không sửa file đó/test của
      nó). Thêm vào `static/app.js` (sau `renderTeamPlan`, trước phần Roster state):
      `getPlannableActs`, `computeCurrentActRelevance`, `computeFutureBossValue` (hàm **riêng,
      thay được** theo đúng yêu cầu task — chỉ tái dùng `BOSS_ACT_NAMES`/`collectActRooms`/
      `matchesAdvantage` + trọng số Boss ×2 sẵn có, không bịa dữ liệu matchup), `computeOpportunityCost`
      (độ khan hiếm — bao nhiêu thành viên roster khác có thể thay thế đúng nhu cầu Boss tương lai
      đó), `decideCharacterScore` (luật ưu tiên cố định → 1 trong 5 reason string cố định, không
      phải chỉ so điểm tổng), `computeCharacterScore`/`computeRosterScores` (entry point thuần,
      không DOM).
      **"Hiện tại" không có RunState thật** (đã chốt hoãn ở Task 9.14) nên dùng đúng 1 proxy: Act
      đầu tiên có battle trong danh sách mùa (giống hệt định nghĩa `idx === 0` `computeTeamPlan`
      đã dùng cho `startingCastOnly`) — có ghi rõ trong comment đây là proxy, không phải tiến độ
      run thật.
      Test mới: `static/test-character-score.html` (đúng convention fixture cố định + PASS/FAIL) —
      31 assertion: nhân vật giá trị cao → KEEP; nhân vật giá trị thấp → SAFE_TO_SPEND với đúng
      reason string mẫu; future Boss value một mình đổi quyết định; opportunity cost một mình đổi
      quyết định (roster khan hiếm vs dư thừa cùng 1 nhu cầu); tính xác định (gọi lại cùng input ra
      cùng kết quả); edge case (acts rỗng/undefined, act không có battle, power thiếu/hỏng, nhân
      vật không khớp gì cả, Act hiện tại chính là Boss nhưng không có nhu cầu tương lai);
      `computeFutureBossValue` test riêng độc lập (đúng yêu cầu "MUST be a separate... component").
      **Chạy thật bằng jsdom + `python -m http.server`** (như tiền lệ các task trước, không commit
      vào repo): `test-character-score.html` 31/31 PASS. Regression toàn bộ suite frontend cũ:
      `test-app.html` 12/12, `test-team-plan.html` 27/27, `test-roster.html` 31/31,
      `test-error-state.html` 11/11 — tổng **112/112 PASS**, không đổi hành vi cũ nào.
      `pytest tests/` backend: **55/55 pass** (Task 14 thuần frontend, không đụng `app/*.py`).
      **Chưa làm (để dành Task 15/16 theo đúng phạm vi được giao)**: chưa wire `computeRosterScores`
      vào UI/`renderTeamPlan` — hiện chỉ là component gọi được từ code, chưa hiển thị KEEP/SAFE TO
      SPEND trên trang thật. Chưa có CORE/FILLER, chưa có Encounter model.
      **Giả định/giới hạn cần biết**: (1) "current Act" là proxy (Act đầu mùa), không phải tiến độ
      run thật — nếu sau này có RunState thật (ngoài phạm vi Phase 1) cần thay lại input này; (2)
      ngưỡng số (`SCORE_HIGH_POWER=4`, `SCORE_LOW_POWER=2`, `OPPORTUNITY_COST_HIGH=1`) là heuristic
      tự chọn hợp lý, chưa tuning với dữ liệu người chơi thật; (3) "current Act low threat" chỉ có
      đúng 1 tín hiệu khả dụng (có phải Boss Act hay không) — không có Threat/mechanic model nào
      khác theo đúng quyết định hoãn ở Architecture.md.

- [x] **Task 15 (Phase 1)** — `computeTeamComposition`: CORE/SUPPORT/FILLER cho Act hiện tại,
      thay khái niệm "4 nhân vật tốt nhất phẳng" bằng model có cấu trúc, xây trên
      `computeRosterScores` (Task 14) — **không sửa** `computeTeamPlan`/test của nó (Task 9.7-9.12
      vẫn giữ nguyên, season-wide Vigor allocation là việc khác). Thêm vào `static/app.js` (sau
      `computeRosterScores`, trước phần Roster state): `COMPOSITION_FILLER_POWER` (tái dùng đúng
      `SCORE_LOW_POWER` của Task 14, không bịa ngưỡng mới), `compositionCandidateSort` (ưu tiên
      SAFE_TO_SPEND trước KEEP, rồi power cao hơn, rồi tên — xác định), `computeTeamComposition`
      (entry point thuần, không DOM).
      **Luật chọn** (dùng đúng Act hiện tại — cùng proxy `CURRENT_ACT_INDEX`/`getPlannableActs` Task
      14 đã có, không có RunState thật): (1) **CORE** — quét từng room (element cần) của Act hiện
      tại (`collectActRooms`/`matchesAdvantage` sẵn có), chọn ứng viên chưa dùng khớp room đó;
      `compositionCandidateSort` tự động ưu tiên SAFE_TO_SPEND — chỉ chọn nhân vật KEEP khi họ là
      lựa chọn DUY NHẤT khớp room (đúng yêu cầu "strong character must be allowed to remain
      unused" — không bắt buộc, chỉ khi có lựa chọn khác thật sự). (2) **SUPPORT** — lấp slot còn
      lại (đến `TEAM_SIZE`) bằng nhân vật SAFE_TO_SPEND, power > `COMPOSITION_FILLER_POWER`, chưa
      khớp room nào. (3) **FILLER** — lấp slot còn lại bằng SAFE_TO_SPEND bất kể power. Nhân vật
      KEEP **không bao giờ** được dùng để lấp SUPPORT/FILLER (làm vậy là phá chính mục đích giữ họ
      lại) — nếu không đủ SAFE_TO_SPEND, đội có thể có ít hơn 4 người, không ép chọn. Kết quả trả
      thêm `keptForFuture` (nhân vật KEEP không được chọn, kèm `reason` từ CharacterScore) và
      `unused` (SAFE_TO_SPEND nhưng không cần dùng) — giữ đúng yêu cầu "preserve the distinction
      between current-team pick vs KEEP-for-future".
      Test mới: `static/test-team-composition.html` (đúng convention fixture cố định +
      PASS/FAIL) — 23 assertion: nhân vật mạnh khớp room → CORE; nhân vật phụ (power vừa, không
      khớp room) → SUPPORT; nhân vật yếu → FILLER; nhân vật KEEP được bảo toàn thay vì bị chọn khi
      có SAFE_TO_SPEND khác khớp cùng room (4a), NHƯNG vẫn được dùng nếu là lựa chọn duy nhất khớp
      room đó (4b — "allowed to remain unused", không phải "luôn luôn bị loại"); roster giới hạn
      (1 người, roster rỗng, không có act nào, toàn bộ roster đều KEEP) không crash, không double-
      assign, tổng số người luôn khớp `roster.length`; tính xác định (gọi lại cùng input ra cùng
      kết quả) + không ai bị gán 2 role.
      **Chạy thật bằng jsdom + `python -m http.server`** (như tiền lệ Task 13/14, không commit
      `node_modules`/script runner vào repo): `test-team-composition.html` **23/23 PASS**.
      Regression toàn bộ suite frontend cũ: `test-app.html` 12/12, `test-team-plan.html` 27/27,
      `test-roster.html` 31/31, `test-character-score.html` 31/31, `test-error-state.html` 11/11 —
      tổng **135/135 PASS**, không đổi hành vi cũ nào (không sửa `computeTeamPlan`/`renderTeamPlan`
      hay bất kỳ file test nào đã có). `pytest tests/`: **55/55 pass** (Task 15 thuần frontend,
      không đụng `app/*.py`).
      **Chưa làm (ngoài phạm vi task này)**: chưa wire `computeTeamComposition` vào UI (để dành
      task sau, cùng tinh thần Task 14 để dành wire cho task kế); chưa có Encounter/RunState thật —
      "Act hiện tại" vẫn là đúng 1 proxy Task 14 đã dùng (Act đầu mùa có battle), không phải tiến
      độ run thật.
      **Giả định/giới hạn cần biết**: (1) SUPPORT không phải Role thật (không có Main DPS/Support
      DB) — chỉ là "power đủ cao, không cần khớp room riêng", đúng đúng phạm vi "không bịa Role
      database" của task; (2) khi Act hiện tại có nhiều room cùng lúc, CORE có thể chiếm hết
      `TEAM_SIZE` slot trước khi tới lượt SUPPORT/FILLER — hành vi có chủ đích (ưu tiên đủ người che
      từng room trước khi tính chuyện lấp chỗ trống); (3) ngưỡng `COMPOSITION_FILLER_POWER` dùng
      lại nguyên `SCORE_LOW_POWER=2` của Task 14, chưa tuning riêng.

- [x] **Task 16 (Phase 1)** — Coach recommendation: output + UI, làm cho kết quả của Task 14
      (`computeCharacterScore`) và Task 15 (`computeTeamComposition`) hiểu được với người chơi.
      Task này **không thêm logic quyết định mới** — không có score mới, không có luật
      KEEP/SAFE_TO_SPEND mới, không có luật CORE/SUPPORT/FILLER mới, không có dữ liệu game mới —
      chỉ hiển thị đúng những gì Task 14/15 đã tính ra, dưới dạng người chơi đọc được ngay.
      Thêm vào `static/app.js` (sau `computeTeamComposition`, trước phần Roster state):
      `computeCoachWarnings(composition)` (cảnh báo xác định — Act hiện tại không tồn tại/đội
      trống/đội thiếu người dưới `TEAM_SIZE`/có nhân vật KEEP bị ép dùng vào CORE vì là lựa chọn
      duy nhất), `buildCoachMemberRow`/`buildCoachSideRow` (1 dòng DOM cho 1 nhân vật, kèm badge
      role CORE/SUPPORT/FILLER, badge quyết định KEEP/SAFE TO SPEND, và `reason` string có sẵn từ
      Task 14 — không viết lại/diễn giải lại reason, hiển thị verbatim kèm nhãn tiếng Việt), và
      `renderCoachRecommendation(container, composition, roster)` (entry point render, cùng quy
      ước "pure w.r.t. `document`" như `renderActs`/`renderTeamPlan` — test được từ fixture, không
      cần fetch/localStorage thật).
      **3 câu hỏi UI phải trả lời được** (đúng yêu cầu task): "Dùng ai?" → danh sách CORE + SUPPORT
      + FILLER ở đầu card (nhãn role rõ ràng từng dòng); "Giữ ai?" → mục riêng "Nên giữ lại cho Act
      Boss sau (KEEP)" liệt kê `keptForFuture`; "Tại sao?" → mỗi dòng (cả đội hình lẫn mục KEEP) đều
      có `reason` xác định kèm theo, CORE có thêm "Khớp lợi thế: ..." cho biết đúng room nào được
      che. Mục "An toàn để dùng thêm nếu cần (SAFE TO SPEND, chưa cần cho Act này)" liệt kê
      `unused` — trả lời thêm "còn ai an toàn để dùng nếu cần" mà không phải đọc lại toàn bộ roster.
      Dây (wire) vào `refreshRosterUi()` — cùng chỗ đã gọi `computeTeamPlan`/`renderTeamPlan`, thêm
      đúng 2 dòng gọi `computeTeamComposition` + `renderCoachRecommendation` vào 1 container mới
      `#coach-recommendation`, có guard `if (coachEl)` nên các trang test cũ (không có phần tử này)
      không bị ảnh hưởng — **không sửa** `computeTeamPlan`/`renderTeamPlan`/`refreshRosterUi`'s
      logic cũ nào khác.
      `static/index.html`: thêm 1 `<section class="coach-panel" id="coach-recommendation"></section>`
      mới ngay sau panel roster, trống mặc định (ẩn qua CSS `:empty` khi chưa có roster) — không
      sửa bất kỳ phần tử/section nào đã có. `static/style.css`: thêm 1 block CSS mới cho
      `.coach-panel` (cùng ngôn ngữ thẻ card macOS như `.roster-panel`: nền trắng mờ, bo góc, đổ
      bóng nhẹ) + badge role (`.role-badge--core/support/filler`, màu tím/xanh dương/xám trung tính
      — tách biệt hẳn với `.badge--use/avoid/bounty` của quái để 2 hệ badge không lẫn nhau) + badge
      quyết định (`.decision-badge--keep` màu hổ phách như `.badge--bounty`, `.decision-badge--safe`
      tái dùng đúng palette xanh lá của `.badge--use`) — không sửa CSS section nào đã có.
      Test mới: `static/test-coach-recommendation.html` (đúng convention fixture cố định +
      PASS/FAIL) — 19 assertion: `computeCoachWarnings` xác định (không có Act hiện tại; đội trống;
      đội dưới 4 người kèm đúng số "x/4"; đội đủ 4 người → không cảnh báo; nhân vật KEEP bị ép vào
      CORE → đúng cảnh báo; gọi lại cùng input ra cùng cảnh báo); `renderCoachRecommendation` DOM
      (roster rỗng → không render gì, không lặp lại thông báo trống của team-plan; render đủ
      CORE/SUPPORT/FILLER kèm đúng badge role + lý do + "Khớp lợi thế" cho CORE; không có mục
      KEEP/SAFE-TO-SPEND khi cả 2 danh sách rỗng; có mục KEEP + SAFE-TO-SPEND kèm lý do khi có dữ
      liệu — kịch bản 1 nhân vật Cryo hiếm bị 2 Act Boss (Act 3, 6) cùng cần → xác nhận đúng rơi vào
      `keptForFuture` chứ không phải đội hình Act 1 (Pyro); cảnh báo thiếu người cũng xuất hiện
      trong DOM chứ không chỉ ở hàm thuần; render lại cùng input 2 lần ra cùng `textContent`).
      **Chạy thật bằng jsdom + `python -m http.server`** (đúng tiền lệ Task 13/14/15, không commit
      `node_modules`/script runner vào repo): `test-coach-recommendation.html` **19/19 PASS**.
      Regression toàn bộ suite frontend cũ: `test-app.html` 12/12, `test-team-plan.html` 27/27,
      `test-roster.html` 31/31, `test-character-score.html` 31/31, `test-team-composition.html`
      23/23, `test-error-state.html` 11/11 — tổng **154/154 PASS**, không đổi hành vi cũ nào (không
      sửa `computeTeamPlan`/`computeCharacterScore`/`computeTeamComposition`/`renderTeamPlan` hay
      file test nào đã có). `pytest tests/`: **55/55 pass** (Task 16 thuần frontend, không đụng
      `app/*.py`, không đụng backend/API/scraping/game data nào).
      **Giả định/giới hạn cần biết**: (1) vẫn dùng đúng 1 proxy "Act hiện tại" (`CURRENT_ACT_INDEX`)
      Task 14/15 đã dùng — không phải tiến độ run thật (chưa có RunState, cố tình hoãn từ Task
      9.14); (2) `reason` hiển thị verbatim tiếng Anh (chuỗi xác định có sẵn từ Task 14) kèm nhãn
      tiếng Việt bao quanh (badge/label), không dịch lại nội dung reason — tránh rủi ro diễn giải
      sai một chuỗi vốn được thiết kế để xác định/test được; (3) mục "An toàn để dùng thêm" chỉ
      liệt kê nhân vật SAFE_TO_SPEND KHÔNG được chọn vào đội Act hiện tại — không phải toàn bộ
      SAFE_TO_SPEND trong roster (những người đã ở CORE/SUPPORT/FILLER không lặp lại ở đây, tránh
      trùng lặp thông tin); (4) chưa dừng lại ở Task 17 theo đúng yêu cầu — không tự ý mở rộng thêm
      Encounter/RunState/AI nào.

- [x] **Task 17 (Phase 1) — Integration & QA**. Chạy toàn bộ test suite backend (`pytest tests/`:
      55/55 pass) + frontend (`test-app.html` 12/12, `test-team-plan.html` 27/27, `test-roster.html`
      31/31, `test-character-score.html` 31/31, `test-team-composition.html` 23/23,
      `test-coach-recommendation.html` 19/19, `test-error-state.html` 11/11 — tổng 154/154, không
      regression). Không có config lint/type-check nào trong repo (không ESLint/ruff/mypy,
      không `package.json`) — CI chỉ chạy `pytest`, xác nhận đây là trạng thái thật, không phải
      thiếu sót của Task 17. **Bug thật tìm thấy và sửa**: `computeTeamComposition` (Task 15) xử
      lý room CORE theo đúng thứ tự xuất hiện trong dữ liệu — nhưng 1 room có thể chấp nhận nhiều
      hệ cùng lúc (dữ liệu thật, xem comment `collectActRooms`), nên xử lý room rộng trước có thể
      "đốt" 1 ứng viên linh hoạt, để room hẹp còn lại 0 ứng viên dù vẫn có cách gán hợp lệ phủ đủ
      cả 2 room. Sửa bằng cách xử lý room bị ràng buộc chặt nhất (ít ứng viên nhất) trước, thay vì
      theo thứ tự dữ liệu gốc — chỉ đổi thứ tự room được giải quyết, không đổi luật xếp hạng ứng
      viên trong 1 room (`compositionCandidateSort`). Thêm 2 assertion regression vào
      `test-team-composition.html` (mục 7) tái hiện đúng bug. Không đụng backend, không đổi
      interface/kết quả trả về của `computeTeamComposition`.
      **Phát hiện thêm (chưa sửa, do người dùng quyết định giữ nguyên)**: repo có 4 file thừa,
      không track git, nằm ở root (`app.js`/`index.html`/`style.css`/`test-roster.html`) — là bản
      snapshot cũ hơn, thiếu toàn bộ Task 14-16. Không ảnh hưởng runtime (FastAPI chỉ mount
      `static/`). Người dùng xác nhận giữ nguyên, không xoá.

- [x] **Task 18 (Phase 1 correction) — Sửa lại ngữ nghĩa KEEP trong `computeTeamComposition`**.
      **Vấn đề**: KEEP trước đó hoạt động như "cấm dùng" thay vì "ưu tiên giữ lại" — nhân vật KEEP
      bị loại hoàn toàn khỏi SUPPORT/FILLER, nên nếu roster không đủ nhân vật SAFE_TO_SPEND, đội
      hình gợi ý có thể thiếu người dù dùng nhân vật KEEP là hợp lý và cần thiết.
      **Ngữ nghĩa đúng (đã áp dụng)**: SAFE_TO_SPEND luôn được ưu tiên khi đủ khả năng lấp đội
      hình hiện tại; KEEP chỉ được dùng làm fallback khi không còn lựa chọn SAFE_TO_SPEND nào cho
      chỗ trống đó; planner không bao giờ được để đội hình trống/thiếu người chỉ vì toàn bộ nhân
      vật còn lại là KEEP; opportunity cost ảnh hưởng đến thứ tự ưu tiên, không phải lệnh cấm
      tuyệt đối.
      **Thay đổi cụ thể trong `static/app.js`** (chỉ trong `computeTeamComposition` +
      `compositionCandidateSort`, không đụng `computeCharacterScore`/`decideCharacterScore` —
      định nghĩa KEEP/SAFE_TO_SPEND của Task 14 giữ nguyên 100%):
        1. `compositionCandidateSort` thêm 1 tiêu chí phụ: khi 2 ứng viên cùng decision (chủ yếu
           ảnh hưởng nhóm KEEP, vì SAFE_TO_SPEND luôn có `opportunityCost = 0` theo cách tính của
           Task 14), ưu tiên `opportunityCost` thấp hơn trước khi so power — tốn ít chi phí cơ hội
           nhất được dùng trước trong số các lựa chọn KEEP.
        2. Gộp 2 vòng lặp SUPPORT + FILLER (trước đây SUPPORT lọc cứng `decision === SAFE_TO_SPEND
           && power > COMPOSITION_FILLER_POWER`, FILLER lọc cứng `decision === SAFE_TO_SPEND`)
           thành **1 vòng lặp duy nhất**, lấy ứng viên đứng đầu sau khi sort từ TOÀN BỘ pool còn
           lại (không lọc theo decision/power trước) — vai trò SUPPORT/FILLER chỉ là nhãn gắn SAU
           khi đã chọn, dựa trên power của người được chọn. Bắt buộc phải gộp thành 1 vòng thay vì
           giữ 2 vòng tách biệt (thử 2 vòng trước, phát hiện qua test thực tế): nếu tách riêng,
           1 ứng viên KEEP power cao có thể bị kéo vào SUPPORT trước khi 1 ứng viên SAFE_TO_SPEND
           power thấp kịp có cơ hội ở vòng FILLER — vi phạm đúng yêu cầu "SAFE_TO_SPEND luôn được
           ưu tiên khi đủ khả năng đáp ứng". Gộp 1 vòng đảm bảo toàn bộ SAFE_TO_SPEND (kể cả power
           thấp) luôn được dùng hết trước khi chạm tới KEEP.
        3. CORE pass (logic Task 17) không đổi — đã đúng "fallback khi là lựa chọn duy nhất khớp
           room" từ trước.
        4. `computeCoachWarnings` (Task 16, `static/app.js`) thêm 1 warning mới, tách biệt với
           warning KEEP-bị-ép-vào-CORE cũ: khi có nhân vật KEEP ở SUPPORT/FILLER (dùng làm
           fallback vì hết SAFE_TO_SPEND), hiển thị lý do khác (thiếu SAFE_TO_SPEND, không phải
           khớp lợi thế) — tránh dùng nhầm câu chữ "khớp lợi thế" cho trường hợp không liên quan
           đến room.
      **Test cập nhật/thêm mới**:
        - `static/test-team-composition.html`: sửa lại 3 test cũ vốn xác nhận đúng hành vi "cấm
          dùng" (test 4 — thêm đủ nhân vật SAFE_TO_SPEND vào fixture để phép thử thật sự cô lập
          "không cần dùng KEEP" thay vì vô tình rơi vào case fallback; test 4b — thu hẹp lại đúng
          phạm vi "CORE không có ai khớp room"; test 5d — sửa kỳ vọng từ "để trống" thành "dùng
          KEEP làm fallback"). Thêm mục 8 (8 assertion mới): 8a) toàn bộ candidate đều KEEP nhưng
          vẫn tạo được đội hình hợp lệ; 8b) SAFE_TO_SPEND được ưu tiên hơn KEEP dù KEEP có power
          cao hơn, khi đủ SAFE_TO_SPEND lấp đầy TEAM_SIZE; 8c) KEEP được dùng làm fallback khi
          thật sự cần thiết; 8d) KEEP không bị dùng lãng phí khi đã đủ SAFE_TO_SPEND. Mục 7 (Task
          17 regression) cũng cập nhật lại: PyroOnly giờ đúng là được dùng làm fallback SUPPORT
          thay vì bị bỏ trong keptForFuture (roster chỉ có 2 người).
        - `static/test-coach-recommendation.html`: sửa fixture mục 9 (thêm Helper2/Helper3 SAFE_
          TO_SPEND để giữ đúng ý định gốc — Rare ở lại keptForFuture vì thật sự không cần, không
          phải vì bị cấm); thêm mục 5b (1 assertion) xác nhận warning fallback mới xuất hiện đúng
          lúc, không lẫn với warning CORE cũ.
      **Chạy thật bằng jsdom + `python -m http.server`**: `test-team-composition.html` **36/36
      PASS**, `test-coach-recommendation.html` **20/20 PASS**. Regression toàn bộ suite frontend:
      `test-app.html` 13/13 (12 assertion + 1 dòng summary), `test-team-plan.html` 28/28 (27+1),
      `test-roster.html` 31/31, `test-character-score.html` 31/31, `test-error-state.html` 12/12
      (11+1) — không assertion nào khác bị ảnh hưởng ngoài các test đã liệt kê ở trên (đúng những
      test từng mã hoá ngữ nghĩa "cấm dùng" cũ, không phải regression ngoài ý muốn). `pytest
      tests/`: **55/55 pass** (Task 18 thuần frontend, không đụng `app/*.py`).
      **Giới hạn còn lại**: CORE vẫn là thuật toán tham lam theo "room ràng buộc chặt nhất trước"
      (Task 17), không phải bộ giải ghép cặp tối ưu toàn cục — với roster/room phức tạp hơn vẫn có
      thể có trường hợp chưa tối ưu tuyệt đối. Chưa đụng RunState/Encounter/Role/AI nào — đúng
      phạm vi yêu cầu, chưa bắt đầu Phase 2.

- [x] **Task 19 (Phase 2.1) — RunState foundation**. Theo đúng yêu cầu: chỉ storage + shape, KHÔNG
      Act/Vigor deduction (Phase 2.2), KHÔNG đụng `computeTeamPlan`/`computeCharacterScore`/
      `computeTeamComposition` (vẫn dùng nguyên `CURRENT_ACT_INDEX = 0` proxy cũ). Thêm vào
      `static/app.js` (section mới, ngay sau `saveRosterToStorage()`, trước `renderRoster`):
      `RUN_STATE_STORAGE_KEY` (`gtc_run_state_v1` — key riêng, KHÔNG đụng `gtc_roster_v1`),
      `RUN_STATE_VERSION = 1`, `RUN_STATE_DEFAULT_VIGOR = 2` (tái dùng đúng số Vigor
      `computeTeamPlan` đã hardcode, không bịa số mới), `isValidRunState` (shape check nghiêm
      ngặt), `createInitialRunState(roster)` (pure, init cho run mới), `serializeRunState`/
      `deserializeRunState` (JSON, `deserialize` trả `null` thay vì throw khi hỏng/sai hình dạng),
      `saveRunStateToStorage`/`loadOrInitRunState` (localStorage, best-effort, không bao giờ
      throw ra ngoài).
      **RunState schema**: `{ version: 1, currentAct: number (>=0, index vào "plannable acts" —
      cùng thứ tự getPlannableActs()/computeTeamPlan đã dùng, chưa được đọc bởi thuật toán nào),
      characterVigor: { [tên nhân vật]: number (>=0, nguyên) }, availableCharacters: string[] (tên
      nhân vật đang dùng được trong run này) }`.
      **Permanent vs run-specific (đúng yêu cầu tách biệt)**: roster (`gtc_roster_v1`,
      `name/element/reserve/starting/power`) giữ nguyên 100%, không sửa 1 dòng nào của
      `loadRosterFromStorage`/`saveRosterToStorage`/`migrateRosterMember`/`normalizePower`.
      RunState là key + object hoàn toàn riêng — 2 hệ thống không đọc/ghi chéo nhau.
      **Init cho run mới**: mọi roster member (có `name` hợp lệ) nhận `characterVigor = 2`;
      `availableCharacters` = những người có `starting: true` nếu có ít nhất 1 người được đánh
      dấu (đúng cờ "có sẵn từ đầu" Task 9.10 đã có sẵn trên roster), ngược lại lấy cả roster —
      khớp đúng fallback `anyStartingFlag` mà `computeTeamPlan` đã dùng cho Act 1, để 2 phần
      không mâu thuẫn nhau về "ai available lúc đầu run".
      **Migration/default khi chưa có RunState**: `loadOrInitRunState(roster)` đọc
      `gtc_run_state_v1`; nếu key chưa tồn tại (app cũ chưa từng có RunState) → tự tạo
      `createInitialRunState(roster)`, persist ngay, trả về — không throw, không cần bước
      migrate riêng vì đây là field hoàn toàn mới (không có "RunState version 0" nào để dịch từ
      đó).
      **Corrupt/invalid RunState**: JSON hỏng hoàn toàn, đúng JSON nhưng sai hình dạng (thiếu
      field, version lạ, `characterVigor` âm/thập phân, `availableCharacters` không phải mảng
      string), hoặc chính `localStorage.getItem` tự throw (bị vô hiệu hoá/sandbox) — tất cả đều
      rơi về `createInitialRunState(roster)` mới, KHÔNG throw ra ngoài, và dữ liệu hỏng trong
      storage được ghi đè bằng bản mới hợp lệ (không để rác cho lần load sau).
      Test mới: `static/test-run-state.html` (đúng convention fixture cố định + PASS/FAIL) — 35
      assertion: init (đủ vigor mỗi member, đúng available theo cờ starting, fallback khi không
      ai gắn cờ, roster rỗng/undefined/member thiếu tên không crash); serialize/deserialize
      round-trip + 8 dạng dữ liệu sai hình dạng đều trả `null`; persistence thật qua
      `localStorage` (ghi/đọc lại đúng, không tạo mới đè lên cái đã lưu); new-run defaults khi
      chưa từng lưu; roster thật (`gtc_roster_v1`) không hề bị đụng bởi bất kỳ thao tác RunState
      nào, `loadRosterFromStorage` (Task 13) vẫn đọc đúng sau đó; app "cũ" (key RunState chưa
      từng tồn tại) không throw; 5 kịch bản dữ liệu hỏng (JSON vỡ, sai hình dạng, vigor âm, storage
      tự throw, và xác nhận bản hỏng bị ghi đè) đều tự phục hồi an toàn; tính xác định.
      **Chạy thật bằng jsdom + `python -m http.server`** (đúng tiền lệ Task 13-18, không commit
      `node_modules`/script runner vào repo): `test-run-state.html` **35/35 PASS**. Regression
      toàn bộ suite frontend cũ: `test-roster.html` 31/31, `test-character-score.html` 31/31,
      `test-team-composition.html` 36/36, `test-coach-recommendation.html` 20/20,
      `test-error-state.html` 11/11 — không đổi hành vi cũ nào (không sửa bất kỳ hàm/test nào đã
      có, chỉ thêm section mới). `test-app.html`/`test-team-plan.html` timeout trong runner jsdom
      tự viết của phiên làm việc này ngay cả khi chạy lại với `app.js` gốc (git stash, chưa có
      RunState) — xác nhận đây là hạn chế của runner (dùng real timers cho retry loop
      `buildEnemyIconEl`), không phải regression do Task 19. `pytest tests/`: **55/55 pass**
      (Task 19 thuần frontend, không đụng `app/*.py`).
      **Chưa làm (đúng phạm vi Phase 2.1, để dành Phase 2.2)**: KHÔNG có logic trừ Vigor/chuyển
      Act nào — `currentAct`/`characterVigor`/`availableCharacters` mới chỉ là state lưu được,
      chưa được cập nhật bởi hành động nào của người chơi và chưa được UI nào đọc/hiển thị.
      KHÔNG wire vào `computeTeamPlan`/`computeCharacterScore`/`computeTeamComposition`/
      `refreshRosterUi` — 3 hàm đó vẫn dùng nguyên `CURRENT_ACT_INDEX = 0` cũ, hoàn toàn không
      biết RunState tồn tại.
      **Giới hạn cần biết**: (1) `RUN_STATE_DEFAULT_VIGOR = 2` là cùng con số
      `computeTeamPlan` đã hardcode (Task 9.7, "chưa verify qua wiki chính thức" — xem Known Bug
      phía dưới) — nếu con số đó sai, cả 2 chỗ cần sửa cùng lúc; (2) chưa có cách nào cho người
      chơi cập nhật `availableCharacters` khi có Companion Event mới trong run (roster vẫn tĩnh)
      — để dành đúng phạm vi phase sau; (3) `currentAct` là số nguyên tự do (0, 1, 2...), chưa có
      validation nào so với số Act thật của mùa hiện tại (vd không chặn `currentAct = 999`) — vì
      RunState được tạo độc lập với dữ liệu Theater đã fetch (`lastActs`), việc đối chiếu 2 nguồn
      dữ liệu này thuộc phạm vi khi RunState thực sự được wire vào UI (Phase 2.2+).

- [x] **Task 20 (Phase 2.2) — Current Act + Vigor tracking**. Wire RunState (Task 19) vào Coach:
      thay proxy `CURRENT_ACT_INDEX = 0` cố định bằng `RunState.currentAct` thật, thêm UI chọn
      Act, thêm Vigor tracking + hành động tường minh sau Combat Event, và xử lý nhân vật hết
      Vigor. KHÔNG đụng `computeTeamPlan` (season-wide simulation riêng, ngoài phạm vi — xem
      module comment Task 9.7/14), KHÔNG event history, KHÔNG boon tracking, KHÔNG simulation,
      KHÔNG AI/LLM, KHÔNG backend.
      **1. `CURRENT_ACT_INDEX` -> `RunState.currentAct`**: đổi tên hằng số cũ thành
      `DEFAULT_CURRENT_ACT_INDEX = 0` (chỉ còn là default-param khi không có RunState, KHÔNG còn
      là giá trị cố định). `computeCurrentActRelevance`, `computeFutureBossValue`,
      `computeOpportunityCost`, `computeCharacterScore`, `computeRosterScores`,
      `computeTeamComposition` đều thêm tham số `currentActIndex` (mặc định
      `DEFAULT_CURRENT_ACT_INDEX`) — không truyền gì = y nguyên hành vi Phase 1 (đã test riêng,
      xem mục 7 "Phase 1 behavior" bên dưới). "Future" đổi nghĩa từ `idx !== CURRENT_ACT_INDEX`
      thành `idx > currentActIndex`: khi `currentActIndex` luôn là 0 (Phase 1) hai cách này tương
      đương (không có gì đứng trước index 0), nhưng với vị trí thật di chuyển được, 1 Act Boss đã
      chơi qua (idx <= currentActIndex) phải NGỪNG tính là "nhu cầu tương lai" — đây là phần hoàn
      thiện đúng ý "Act-awareness" của phase này, không phải sửa lại trọng số/luật quyết định
      KEEP/SAFE_TO_SPEND nào (những cái đó giữ nguyên 100%).
      **2. Chọn Act hiện tại**: `<select id="run-state-act-select">` trong section mới
      `#run-state-panel` (`static/index.html`, giữa `.roster-panel` và `.coach-panel`) — mỗi
      option ứng với 1 phần tử `getPlannableActs()`. Đổi lựa chọn gọi `setCurrentAct(runState,
      idx)` (pure, trả RunState mới, từ chối `actIndex` không phải integer >= 0 và giữ nguyên
      RunState cũ thay vì đoán/clamp) rồi persist qua `saveRunStateToStorage` + `refreshRosterUi()`.
      **3-4. Coach dùng currentAct thật + Vigor tracking**: `refreshRosterUi()` giờ đọc
      `runState.currentAct` (thay vì hardcode 0) và build `vigorByName` (từ
      `buildVigorByName(runState, roster)`, dùng `getCharacterVigor` để fallback
      `RUN_STATE_DEFAULT_VIGOR` cho nhân vật chưa từng được RunState track) truyền vào
      `computeTeamComposition` — tự động lan ra current Act relevance, future Boss value,
      CharacterScore, KEEP/SAFE_TO_SPEND, CORE/SUPPORT/FILLER vì tất cả đi qua cùng 1 tham số.
      **5. Hành động cập nhật Vigor sau Combat Event**: nút "Ghi nhận Combat Event" trong
      `#run-state-panel` — bấm gọi `applyCombatEventVigor(runState, teamNames)` với `teamNames`
      = đúng danh sách CORE+SUPPORT+FILLER đang được gợi ý lúc đó, rồi persist. Đây là hàm DUY
      NHẤT trong toàn app được phép trừ Vigor.
      **6. Vigor không bao giờ âm**: `applyCombatEventVigor` dùng `Math.max(0, before - 1)` cho
      từng nhân vật trong team (dedupe tên trùng, seed `RUN_STATE_DEFAULT_VIGOR` cho tên chưa có
      entry) — gọi lặp lại trên nhân vật đã 0 Vigor là no-op an toàn, không throw, không âm.
      **7. Nhân vật hết Vigor**: `computeTeamComposition(acts, roster, currentActIndex,
      vigorByName)` lọc `pool` loại nhân vật có `vigorByName[name] <= 0` khỏi toàn bộ vòng chọn
      CORE/SUPPORT/FILLER (không bao giờ được chọn, kể cả làm fallback), rồi liệt kê riêng ở
      field mới `unavailable` (tách biệt hẳn `keptForFuture`/`unused` — lý do khác nhau: "hết
      Vigor, không dùng được" chứ không phải "không cần"/"giữ lại"). `vigorByName = null`
      (mặc định, không truyền) = không ai bị loại, đúng hành vi Phase 1 cũ. Tên không có trong
      `vigorByName` (nhân vật mới thêm giữa run) KHÔNG bị coi là hết Vigor. `renderCoachRecommendation`
      (`static/app.js`) + `.coach-panel` (`static/style.css`) thêm 1 section mới hiển thị
      `unavailable` khi có.
      **8. Không tự động trừ Vigor**: `refreshRosterUi()`/`computeTeamComposition`/
      `renderCoachRecommendation`/`renderRunStatePanel` chỉ ĐỌC `runState.characterVigor`, không
      hàm nào trong luồng render gọi `applyCombatEventVigor` — chỉ callback `onRecordCombatEvent`
      của nút bấm mới gọi.
      **9. Persist qua RunState (Task 19)**: mọi thay đổi (`setCurrentAct`, `applyCombatEventVigor`)
      đi qua `saveRunStateToStorage` (localStorage key `gtc_run_state_v1` sẵn có) — không thêm
      key/schema mới, `RUN_STATE_VERSION`/`isValidRunState` giữ nguyên (schema Phase 2.1 đã đủ
      chỗ cho `currentAct`/`characterVigor`, không cần đổi shape).
      **File thay đổi**: `static/app.js` (đổi tên hằng số + thêm tham số cho 6 hàm Task 14/15;
      thêm `getCharacterVigor`/`buildVigorByName`/`setCurrentAct`/`applyCombatEventVigor`/
      `renderRunStatePanel`; wire `runState` global + `refreshRosterUi()`; thêm section
      `unavailable` vào `renderCoachRecommendation`), `static/index.html` (thêm
      `#run-state-panel`), `static/style.css` (CSS cho `.run-state-panel` + con của nó), test
      mới `static/test-current-act-vigor.html`.
      **Test mới**: `static/test-current-act-vigor.html` — 56 assertion: `setCurrentAct` (đổi
      đúng, pure/không mutate, từ chối index âm/thập phân/string, chấp nhận set lại về 0, xử lý
      runState null); Coach dùng currentAct thật (cùng nhân vật, `currentActIndex` khác nhau ->
      `currentRelevance`/`futureBossValue`/`actName`/CORE khác nhau đúng, Act Boss đã qua ngừng
      tính "future"); Phase 1 regression (gọi không truyền `currentActIndex` === gọi tường minh
      với 0, `unavailable` mặc định rỗng); Vigor giảm đúng (trừ đúng 1/team, không đụng người
      ngoài team, pure, dedupe tên trùng, seed tên mới, no-op an toàn với input rác/runState
      null); Vigor không bao giờ âm (7 lần trừ liên tiếp trên Vigor=2 vẫn dừng ở 0,
      `isValidRunState` vẫn true); nhân vật hết Vigor bị loại đúng khỏi CORE dù là ứng viên duy
      nhất, không lọt vào SUPPORT/FILLER/keptForFuture/unused, xuất hiện đúng ở `unavailable`,
      ranh giới đúng (còn 1 Vigor vẫn dùng được, tên thiếu trong map không bị coi là hết);
      `getCharacterVigor`/`buildVigorByName`; RunState persist qua localStorage thật sau khi đổi
      Act + trừ Vigor (giả lập tải lại trang) + round-trip serialize/deserialize; smoke test DOM
      cho `renderRunStatePanel` (số option, option đang chọn, đổi Act gọi đúng callback, Vigor
      chip + class `--empty` đúng, nút Combat Event enable/disable đúng, gọi đúng callback với
      team, runState null không crash).
      **Chạy thật bằng jsdom (Node, script `app.js` inline thay vì fetch qua HTTP để tránh phụ
      thuộc resource loader) + `python -m http.server`**: `test-current-act-vigor.html`
      **56/56 PASS**. Regression toàn bộ suite frontend cũ — không sửa assertion nào đã có, chỉ
      thêm tham số/field mới có default tương thích ngược: `test-app.html` 12/12, `test-team-plan.html`
      27/27, `test-roster.html` 31/31, `test-character-score.html` 31/31,
      `test-team-composition.html` 36/36, `test-coach-recommendation.html` 20/20,
      `test-error-state.html` 11/11, `test-run-state.html` 35/35. **Tổng frontend: 259/259
      PASS.** `pytest tests/`: **55/55 pass** (Task 20 thuần frontend, không đụng `app/*.py`).
      **Giới hạn còn lại** (đúng phạm vi, để dành phase sau): (1) `availableCharacters` (Companion
      Event unlock) từ Phase 2.1 vẫn KHÔNG được wire vào composition — chỉ Vigor mới lọc pool,
      chưa lọc theo "đã unlock trong run này chưa"; roster member không có trong roster hiện tại
      không tự đồng bộ vào/ra `characterVigor` khi roster đổi (thêm/xoá nhân vật) — chỉ
      `getCharacterVigor`/`applyCombatEventVigor` fallback mặc định khi thiếu entry, không có
      migration chủ động; (2) `currentAct` vẫn không validate so với số Act thật của mùa đã fetch
      (chọn 1 index vượt quá `plannableActs.length` vẫn được `setCurrentAct` chấp nhận, chỉ UI
      `<select>` không có option tương ứng để chọn) — như Task 19 đã ghi, cần dữ liệu Theater đã
      fetch mới đối chiếu được; (3) CORE pass vẫn là thuật toán tham lam cũ (Task 17), Vigor chỉ
      thu hẹp candidate pool trước khi thuật toán đó chạy, không đổi cách nó chọn; (4) không có
      event history/log Combat Event nào đã ghi nhận (đúng yêu cầu "không thêm event history" của
      phase này) — người chơi tự chịu trách nhiệm không bấm "Ghi nhận Combat Event" 2 lần cho
      cùng 1 Act.

- [x] **Task 21 (Phase 2.3) — Run-aware Coach recalculation**. Gom flow "RunState -> Coach
      analysis -> CharacterScore -> KEEP/SAFE_TO_SPEND -> Team composition -> recommendation"
      thành 1 hàm pure duy nhất, và wire nốt `availableCharacters` (giới hạn còn lại của Task 20)
      vào composition. KHÔNG đụng `computeTeamPlan`, KHÔNG event/boon/simulation mới, KHÔNG
      scraping/backend mới, KHÔNG sửa lại luật KEEP/SAFE_TO_SPEND hay thuật toán CORE (Task 17)
      đã có.
      **1. `computeCoachAnalysis(runState, roster, acts)`** (hàm mới, pure): 1 điểm vào duy nhất
      — tự suy `currentActIndex`/`vigorByName`/`availableNames` từ `runState` rồi gọi
      `computeRosterScores` + `computeTeamComposition`, trả về `{ plannableActs, currentActIndex,
      scores, composition }`. `refreshRosterUi()` đổi sang gọi hàm này thay vì tự suy 2 tham số
      + gọi `computeTeamComposition` tay như Task 20 — giờ chỉ có 1 chỗ derive "RunState nghĩa là
      gì cho Coach lúc này", tránh lệch nhau giữa các nơi gọi trong tương lai.
      **2. `availableCharacters` được wire vào `computeTeamComposition`** (tham số mới thứ 5
      `availableNames`, Set tên): nhân vật không có trong `availableNames` bị loại khỏi
      CORE/SUPPORT/FILLER, đưa vào bucket mới `locked` (reason riêng, không lẫn với
      `unavailable` của Vigor). **Chỉ áp dụng khi `currentActIndex === 0`** — cùng quy tắc
      `idx === 0` mà `computeTeamPlan` đã dùng cho cờ `starting` (Task 9.10): app này chưa có cơ
      chế Companion Event thật để MỞ RỘNG `availableCharacters` theo thời gian, nên áp dụng gate
      này cho mọi Act sẽ sai (khoá nhân vật vĩnh viễn cả run chỉ vì họ không nằm trong Opening
      Cast) — quyết định kiến trúc, ghi lại ở đây để phase sau không hiểu nhầm là bug.
      **3. Nhân vật vừa hết Vigor vừa bị khoá (edge case)**: chỉ liệt kê 1 lần, ở `unavailable`
      (Vigor là lý do "chốt hơn" — dù mở khoá vẫn không dùng được).
      **4. Persist qua RunState**: không đổi gì — `computeCoachAnalysis` chỉ ĐỌC `runState`, mọi
      mutate vẫn chỉ qua `setCurrentAct`/`applyCombatEventVigor` (Task 20) như cũ.
      **Purity/determinism (yêu cầu 5-6)**: `computeCoachAnalysis` và mọi hàm nó gọi đều pure —
      không có hàm nào trong chuỗi ghi vào `runState`/`roster`/localStorage; test tích hợp mới
      (mục dưới) xác nhận chạy được cả trên `Object.freeze()`-ed input mà không throw, và 3 lần
      gọi liên tiếp cùng input cho kết quả JSON giống hệt nhau.
      **File thay đổi**: `static/app.js` (thêm `computeCoachAnalysis`; `computeTeamComposition`
      thêm tham số `availableNames` + bucket `locked`; `refreshRosterUi()` gọi qua
      `computeCoachAnalysis` thay vì tự suy tay; `renderCoachRecommendation` thêm section hiển
      thị `locked`), test mới `static/test-coach-recalculation.html`.
      **Test mới**: `static/test-coach-recalculation.html` — 35 assertion, chia theo đúng 5
      scenario yêu cầu + 2 mục bổ sung:
        - *Scenario A* (Act 1, tất cả available): recommendation được sinh ra, MainDPS (Pyro,
          duy nhất khớp Act 1) vào CORE, không ai bị `unavailable`/`locked`, đủ 5 CharacterScore.
        - *Scenario B* (nhân vật giá trị cao Vigor 0): trừ Vigor MainDPS về 0 qua
          `applyCombatEventVigor` thật (không sửa tay characterVigor) -> MainDPS bị loại khỏi
          CORE dù là ứng viên duy nhất, không lẫn vào bucket nào khác ngoài `unavailable`, room
          Act 1 đơn giản không được cover (không crash, không tạm dùng ai khác).
        - *Scenario C* (đổi sang Act sau): `setCurrentAct` sang Act 2 -> actName + CORE đổi đúng
          (Support1/Hydro thay MainDPS/Pyro); đổi tiếp sang Act 3 Boss -> FutureCarry (Cryo) vào
          CORE, `futureBossValue` của họ về 0 (không còn Boss tương lai nào cần giữ).
        - *Scenario D* (tiêu Vigor, không mutate state không liên quan): chạy trên RunState/roster
          đã `Object.freeze()` không throw; `applyCombatEventVigor` chỉ đổi đúng Vigor 2 nhân vật
          trong team, không đụng 3 nhân vật còn lại, không đụng `currentAct`/`availableCharacters`;
          CharacterScore (không phụ thuộc Vigor) giữ nguyên trước/sau; recalculation phản ánh
          Vigor mới ngay ở lần gọi kế tiếp.
        - *Scenario E* (giữ nhân vật tương lai mạnh khi hợp lý): FutureCarry (Cryo, khan hiếm, cần
          cho Act 3 Boss) được chấm KEEP, không bị ép vào team ở Act 1 dù roster đã đủ
          SAFE_TO_SPEND lấp chỗ, nằm đúng trong `keptForFuture` chứ không phải `unused`, reason
          string khớp đúng nhãn KEEP; khi đổi currentAct sang Act 3 (đang cần Cryo thật) thì họ
          chuyển sang được xếp vào CORE.
        - *Determinism*: gọi `computeCoachAnalysis` 3 lần liên tiếp cùng input -> JSON giống hệt;
          gọi `setCurrentAct` nhưng bỏ kết quả (không gán lại `runState`) không làm lệch lần gọi
          `computeCoachAnalysis` sau đó (xác nhận lại tính pure lần nữa).
        - *Reason-string sync*: mọi entry KEEP/SAFE_TO_SPEND trong core/support/filler/
          keptForFuture/unused có `reason` khớp đúng `decision` (không lẫn chữ "SAFE TO SPEND" vào
          reason của 1 entry KEEP hoặc ngược lại); mọi entry `unavailable` có reason nhắc tới
          Vigor; CharacterScore.reason (Task 14) vẫn khớp CharacterScore.decision sau khi chạy
          qua `computeCoachAnalysis`.
      **Chạy thật bằng jsdom (Node, script `app.js` inline) + `python -m http.server`**:
      `test-coach-recalculation.html` **35/35 PASS**. Regression toàn bộ suite frontend cũ —
      không sửa assertion nào đã có: `test-app.html` 12/12, `test-team-plan.html` 27/27,
      `test-roster.html` 31/31, `test-character-score.html` 31/31, `test-team-composition.html`
      36/36, `test-coach-recommendation.html` 20/20, `test-error-state.html` 11/11,
      `test-run-state.html` 35/35, `test-current-act-vigor.html` 56/56. **Tổng frontend:
      294/294 PASS.** `pytest tests/`: **55/55 pass** (Task 21 thuần frontend, không đụng
      `app/*.py`).
      **Giới hạn còn lại** (đúng phạm vi, để dành phase sau): (1) `availableCharacters` vẫn là
      snapshot TĨNH lấy tại lúc tạo RunState (Task 19) — chưa có action nào để "mở khoá thêm nhân
      vật giữa run" (đúng là 1 dạng Companion Event, cố tình ngoài phạm vi các phase này); do đó
      gate `locked` chỉ áp dụng ở Act đầu tiên như đã ghi ở mục 2 ở trên, KHÔNG mô phỏng được việc
      1 nhân vật "vừa unlock ở Act 3" — đây là giới hạn kiến trúc thật, không phải thiếu sót quên
      làm; (2) roster đổi (thêm/xoá nhân vật) giữa run vẫn không tự đồng bộ vào
      `characterVigor`/`availableCharacters` (như Task 20 đã ghi) — `computeCoachAnalysis` chỉ kế
      thừa fallback sẵn có (`getCharacterVigor` mặc định, `availableNames` không có tên = coi như
      chưa unlock ở Act 1) chứ không chủ động migrate; (3) `currentAct` vẫn không validate so với
      số Act thật đã fetch (giới hạn Task 20 chưa giải quyết); (4) CORE pass vẫn là thuật toán
      tham lam cũ (Task 17) — `computeCoachAnalysis` chỉ gom lại pipeline gọi nó, không đổi cách
      nó chọn.

- [x] **Task 22 (Phase 2.4) — Integration and QA**. Thuần QA/integration, KHÔNG feature mới
      (không event history, không boon, không simulation, không what-if, không AI/LLM, không
      full Encounter model, không scraping mới, không đổi backend). Kết quả: **KHÔNG có bug nào
      cần sửa** — toàn bộ hành vi RunState/Vigor/currentAct (Task 19-21) đã đúng, không file nào
      bị thay đổi trong phase này.
      **1. Toàn bộ test suite chạy lại (không phải chỉ tin theo log cũ)**: dựng lại runner jsdom +
      `python -m http.server` (không sẵn có trong repo, dựng riêng ở `/home/claude/testrunner/`
      cho phiên làm việc này) để chạy thật từng `static/test-*.html` headless — kết quả khớp
      100% với baseline đã ghi ở Task 21: **294/294 PASS** (test-app 12, test-character-score 31,
      test-coach-recalculation 35, test-coach-recommendation 20, test-current-act-vigor 56,
      test-error-state 11, test-roster 31, test-run-state 35, test-team-composition 36,
      test-team-plan 27). `uv run pytest`: **55/55 PASS** (2 warning không liên quan: SyntaxWarning
      `\d` có sẵn từ trước trong `vi_localize.py` docstring, StarletteDeprecationWarning
      httpx/TestClient — cả 2 pre-existing, không phải regression của Phase 2).
      **2. Build/type-check/lint**: repo không có cấu hình ruff/mypy/eslint/flake8/black nào (kiểm
      tra `pyproject.toml`, `.github/workflows/tests.yml`, không thấy) — CI hiện tại chỉ chạy
      `pytest`. Không có bước "build" riêng (static file, không bundler). Coi `pytest` + toàn bộ
      `static/test-*.html` là 2 bước kiểm tra thật sự tồn tại trong repo.
      **3. Backward compatibility với dữ liệu roster Phase 1**: verify bằng tích hợp DOM thật (không
      chỉ đọc code) — seed `localStorage` với 1 roster kiểu Phase 1 cũ (thiếu hẳn field `power`,
      không có key `gtc_run_state_v1`), load `static/index.html` + `app.js` thật qua jsdom, xác
      nhận: roster 2 member vẫn còn nguyên sau startup, `migrateRosterMember` gán `power` hợp lệ
      (1-5) vào bộ nhớ đúng như Task 13 đã làm (roster trên đĩa CHƯA bị ghi đè cho tới lần save kế
      tiếp — đúng chủ ý "lazy migration", không phải bug), RunState tự tạo mới (`currentAct=0`,
      `characterVigor` = 2 cho cả 2 member, `availableCharacters` = cả roster vì không ai gắn cờ
      `starting`) mà KHÔNG đụng gì tới roster đã lưu.
      **4-11 — verify qua cùng 1 test tích hợp DOM thật** (không phải chỉ gọi hàm pure từ fixture
      như các file test có sẵn, mà dựng `static/index.html` thật, bắn `change`/`click` event thật
      vào `#run-state-act-select` + nút "Ghi nhận Combat Event", đọc lại `localStorage` sau mỗi
      thao tác): RunState persist đúng qua `gtc_run_state_v1` (round-trip qua reload thật); đổi
      Act qua `<select>` thật → `currentAct` ghi vào localStorage đúng, Coach recalculation đổi
      tiêu đề Act + đổi CORE member đúng (MainDPS/Pyro ở Act 1 → Support1/Hydro ở Act 3 Boss);
      bấm nút "Ghi nhận Combat Event" thật → Vigor trừ đúng 1, không âm; trừ Vigor về 0 qua
      `applyCombatEventVigor` lặp lại → nhân vật bị loại khỏi CORE/SUPPORT/FILLER, xuất hiện đúng
      dưới mục "Hết Vigor — không thể dùng trong run này nữa" với reason string khớp; toàn bộ 18
      assertion tích hợp DOM đều PASS. Kết hợp với 35 assertion sẵn có của
      `test-coach-recalculation.html` (Scenario A-E + Determinism + Reason-string sync, đã chạy
      lại thật ở mục 1) — hai lớp test này cùng phủ đủ yêu cầu 4-11 của task.
      **12. Rà soát stale/static assumption cụ thể** (đọc lại toàn bộ `static/app.js`, không chỉ
      tin theo comment cũ): `CURRENT_ACT_INDEX` (hằng số cũ) đã bị xoá hoàn toàn khỏi file — chỉ
      còn `DEFAULT_CURRENT_ACT_INDEX` như một default-parameter có tài liệu rõ (dùng khi không có
      RunState, ví dụ test fixture cũ), không phải hardcode ẩn. Không có "Act 1" hardcode nào
      trong logic chọn Act hiện tại — mọi nơi dùng `currentActIndex === 0` (chỉ số, lấy từ
      `runState.currentAct`), các chuỗi "Act 1" còn lại chỉ là text UI/comment hoặc
      `BOSS_ACT_NAMES` (data tên Act Boss thật, không liên quan currentAct). `computeCoachAnalysis`
      xác nhận là điểm gọi DUY NHẤT trong production suy ra `currentActIndex`/`vigorByName`/
      `availableNames` từ RunState rồi gọi `computeRosterScores`/`computeTeamComposition` — không
      có nơi nào khác tự suy tay 3 tham số này (không có "duplicated run-state source" nào).
      **Phát hiện đáng ghi chú (KHÔNG phải bug, KHÔNG sửa vì ngoài phạm vi)**: `computeTeamPlan`
      (season-wide simulation, Task 9.7-9.12, cố tình KHÔNG bị đụng ở Phase 2 theo đúng yêu cầu)
      vẫn tự hardcode Vigor riêng — `new Map(roster.map((m) => [m.name, 2]))` — độc lập hoàn toàn
      với `RUN_STATE_DEFAULT_VIGOR` (cũng = 2) của RunState. Đây là 2 hằng số Vigor=2 tách biệt,
      từng được Task 19 ghi lại là cố ý ("tái dùng đúng số Vigor `computeTeamPlan` đã hardcode,
      không bịa số mới") — nếu sau này số Vigor mặc định của trò chơi đổi, cần sửa CẢ HAI chỗ,
      không tự động đồng bộ. Ghi lại ở đây để phase sau không hiểu nhầm là bug mới.
      **File thay đổi trong Task 22**: chỉ `PROJECT_MEMORY.md` (mục này). Không file code nào
      (`app/*.py`, `static/app.js`, `tests/*.py`, `static/test-*.html`) bị sửa — QA xác nhận
      pipeline Phase 2.1-2.3 đã đúng ngay từ đầu.
      **Giới hạn/lưu ý còn lại phát hiện thêm ở Task 22 (không thuộc phạm vi sửa)**: repo hiện có
      vài file gốc (`app.js`, `index.html`, `style.css`, `test-roster.html` ở thư mục gốc, KHÔNG
      nằm trong `static/`) là bản CŨ, chưa từng được `git add`/commit (untracked), thiếu toàn bộ
      code Task 14 trở đi (không có CharacterScore/RunState/Coach) — không được `app/main.py` phục
      vụ (app thật chỉ mount `static/`), nên không ảnh hưởng hành vi app đang chạy, nhưng là rác
      còn sót lại từ trước khi tách `static/` (Task 8). Không tự xoá theo đúng quy tắc `CLAUDE.md`
      ("không tự đánh dấu cleanup/xoá file cũ mà không xác nhận trước") — cần user xác nhận nếu
      muốn dọn. Ngoài ra, phần lớn `Phase 2.1-2.3` (kể cả `static/app.js`, `static/index.html`,
      `static/style.css`, các file `tests/*.py`, `app/*.py`) hiện vẫn ở dạng **chưa commit** (commit
      gần nhất chạm `static/app.js` là Task 9.9-9.12 hôm 2026-08-07) — không tự `git commit` theo
      đúng `CLAUDE.md`, để nguyên cho user tự review diff.

- Không có bug-known nào ở layer Data/Domain/API. Toàn test suite (32 test) đều pass offline.
  Lưu ý dài hạn: `theater_collector.py` parse wikitext seasonal — mùa sau wiki có thể đổi cấu
  trúc `{{Domain Enemies}}` và làm gãy parser; khi đó cần re-test thủ công Task 2 + curl thật
  `/api/theater` (cần mạng), không có test tự động cho phần fetch thật.
- **Việt hoá (Task 9.5/9.6) — coverage một phần, có chủ đích**: `TEXT_VI` trong `vi_localize.py`
  chỉ dịch text đã hardcode; Act/Arcana Challenge mới xuất hiện mùa sau sẽ hiện tiếng Anh cho
  đến khi ai đó thêm bản dịch tay vào dict (đúng convention `enemy_data.py`). Đây là quyết định
  đã chốt (không dùng AI), không phải bug — xem "Decisions" bên dưới.
- **Task 9.7 — Vigor/Boss Act facts chưa verify qua wiki chính thức của project**: số Vigor=2 và
  danh sách Act Boss (3/6/8/10) lấy từ nhiều guide người chơi độc lập qua web search (sau training
  cutoff), KHÔNG phải từ `genshin-impact.fandom.com` wikitext như toàn bộ phần data còn lại của
  project. Nên coi là "đáng tin nhưng chưa tự tay verify" — nếu user thấy sai lệch so với UI game
  thật, cần sửa 2 hằng số `BOSS_ACT_NAMES` và Vigor mặc định (`= 2`, hardcode trong
  `computeTeamPlan()`) trong `static/app.js`.
- **Lưu ý snapshot**: bản `PROJECT_MEMORY.md` nhận được ở đầu phiên làm task Phase 2.6.2 chỉ kể
  đến Task 22 (Phase 2.4) trong "Current Progress", nhưng `static/app.js`/`static/test-*.html`
  thực tế đã có sẵn code Phase 2.5 (`test-phase-2-5.html`) và Phase 2.6.1 Combat Role
  (`COMBAT_ROLES`, `normalizeCombatRole`, `test-combat-role.html`) — snapshot narrative bị lệch
  phía sau code thật, không phải lỗi phát sinh từ task này. Không tự viết lại lịch sử Phase
  2.5/2.6.1 vào đây (không có đủ ngữ cảnh quyết định gốc của 2 phase đó); chỉ thêm bullet Phase
  2.6.2 mới bên dưới, đúng phạm vi task được giao.

- [x] **Phase 2.6.2 — Preserve BattleVariant data through the frontend data layer.** Thêm hàm mới
      `getActVariants(act)` trong `static/app.js` (đặt ngay sau `collectActRooms`, trước
      `matchesAdvantage`) — flatten `act.battles[].variants[]` thành 1 mảng variant chuẩn hoá,
      giữ lại: `battleName` + `variantIndex` (định danh, KHÔNG suy ra "Room 1/2"), `advantages`
      (parse `<br>` giống `collectActRooms`/`collectActAdvantages`, code riêng không dùng chung
      hàm để không đụng 2 hàm cũ), `target`, `level` (từ `level_raw`), `waves` (nguyên cấu trúc
      wave/enemy gốc — enemy_name/count/aura/is_bounty_target/use/avoid/note/unknown/icon_url),
      `stageEffects` (copy từ `battle.stage_effects` của battle cha). KHÔNG sửa
      `collectActRooms`/`collectActAdvantages`/`computeTeamPlan`/`computeCurrentActRelevance`/
      `computeFutureBossValue`/CharacterScore/Combat Role/RunState/roster — hàm mới chưa được gọi
      ở đâu khác trong file, chỉ tồn tại sẵn cho Phase 2.6.3 dùng.
      **Test**: `static/test-battle-variants.html` mới (29 assertion, quy ước
      `report()`/`window.__testsDone` giống các file test khác) — flatten đúng thứ tự, định danh
      (battleName,variantIndex) không đụng độ giữa 2 battle cùng Act, advantage/target/level/
      aura/bounty/wave giữ nguyên, field thiếu ở nguồn ra `null`/`[]` thay vì bịa hoặc throw, và
      3 assertion regression xác nhận `collectActRooms`/`collectActAdvantages`/`computeTeamPlan`
      cho kết quả giống hệt trước khi có hàm mới trên cùng fixture. Đã chạy toàn bộ 12 file
      `static/test-*.html` (kể cả 4 file không có cờ `__testsDone` — `test-app.html`,
      `test-coach-recalculation.html`, `test-current-act-vigor.html`, `test-team-plan.html`, quy
      ước cũ hơn Phase 2.6.1, không phải do task này) qua jsdom headless: toàn bộ pass, 0 fail.
      `uv run pytest`: 55/55 pass (không file Python nào bị đụng). Chưa làm Phase 2.6.3 (Room/
      Variant Coach dùng dữ liệu mới) theo đúng yêu cầu.

## Decisions

- **Task 19 — RunState là key `localStorage` RIÊNG (`gtc_run_state_v1`), không gộp vào roster**:
  đúng yêu cầu tách permanent (roster: ownership/power) khỏi run-specific (currentAct/Vigor/
  available cast). Không có bước "migrate roster sang RunState" vì đây là 2 khái niệm khác nhau,
  không phải phiên bản cũ/mới của cùng 1 dữ liệu. Không có "version cũ" nào để migrate RunState
  từ đó (feature hoàn toàn mới) — dữ liệu thiếu hoặc sai hình dạng đều xử lý bằng cách tạo
  RunState mới từ roster hiện tại, không cố gắng đoán/phục hồi từng field riêng lẻ.

- **Phạm vi**: chỉ tách enemy-warning thuần theo quái, **không** mở rộng cá nhân hoá theo
  roster/đội hình người dùng (đã hỏi và chốt).
  **[ĐẢO NGƯỢC ở Task 9.7]** — user chủ động yêu cầu thêm tính năng roster/chia team (xem Task
  9.7). Quyết định gốc ở trên coi như hết hiệu lực cho phần "roster" — giữ nguyên dòng cũ trong
  memory này làm lịch sử (không xoá), quyết định mới ghi rõ ở mục Task 9.7 và dưới đây.
- **Task 9.7 — phạm vi roster planner**: chỉ nhận input roster từ user (tên + hệ tự nhập, không
  hardcode database nhân vật), không crawl thêm "Featured Characters" từ wiki (không verify được
  wikitext thật trong sandbox — xem lý do ở Task 9.7). Toàn bộ logic nằm ở frontend
  (`static/app.js`), không có endpoint backend mới, không có file `character_data.py` nào cả —
  cân nhắc lại nếu sau này cần hardcode danh sách nhân vật thật (rủi ro thiếu/sai nhân vật mới ra
  mỗi patch, đúng tinh thần "không đoán dữ liệu game" của CLAUDE.md).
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
- **LICENSE = MIT (chọn hộ, chưa hỏi trước)** — repo chưa từng có file `LICENSE`, user chỉ yêu cầu
  README có mục "License" + badge License. MIT là lựa chọn mặc định hợp lý cho project cá nhân/
  tự do dùng lại — **cần user tự xác nhận lại**, đổi license khác chỉ cần thay nội dung
  `LICENSE` + đổi chữ trong README, không ảnh hưởng code.
- **CI = GitHub Actions chạy `uv run pytest` (`.github/workflows/tests.yml`)** — thêm mới để badge
  "Build" trong README có ý nghĩa thật (trước đó repo không có CI nào, badge Build sẽ luôn out-of-
  date hoặc gắn xanh giả) — đúng convention "zero-cost infra qua GitHub Actions" user hay dùng.
  Job đơn giản: `uv sync` + `uv run pytest`, đúng bộ test offline hiện có, không cần secret/API key.
- **Phase 2.6.2 — `getActVariants(act)` thay vì sửa `collectActRooms`**: `collectActRooms` đã có
  chủ đích riêng (rút gọn về `{key, advantages}` cho bài toán Act-level advantage coverage) và
  đang được `computeTeamPlan`/`getPlannableActs`/CharacterScore dựa vào — sửa nó để "giữ thêm dữ
  liệu" sẽ đổi shape output mà những nơi gọi nó không cần, rủi ro không cần thiết. Thêm hàm độc
  lập mới thay vì mở rộng hàm cũ.
- **Phase 2.6.2 — định danh variant là cặp `(battleName, variantIndex)`, không phải 1 ID đơn**:
  `variant_index` chỉ unique TRONG PHẠM VI 1 battle — 1 Act có 2 battle path (vd "Normal"/"Elite
  Assault") đều tự đánh số biến thể từ 1. Không tự bịa 1 chuỗi "Room 1"/"Room 2" hay ghép chuỗi
  ID composite (vd `"battleName#index"`) vì task yêu cầu rõ "không suy ra Room 1/2" — trả nguyên
  2 field riêng để nơi gọi tự quyết cách định danh, không áp đặt convention nào chưa được yêu cầu.
- **Phase 2.6.2 — logic parse `advantage` (`<br>` → mảng) bị lặp lại, không dùng chung code với
  `collectActRooms`/`collectActAdvantages`**: 3 hàm cùng tách chuỗi giống hệt nhau — cân nhắc
  trích ra 1 helper dùng chung nhưng quyết định KHÔNG làm vì phải sửa code 2 hàm cũ (dù hành vi
  không đổi, đây vẫn là thay đổi nằm ngoài phạm vi task "chỉ thêm, không sửa 2 hàm cũ"); trùng lặp
  ~5 dòng logic đơn giản chấp nhận được để giữ rủi ro = 0 cho 2 hàm đang chạy production.
- **Phase 2.6.2 — `stageEffects` gắn vào TỪNG variant thay vì để riêng ở cấp Battle**: theo đúng
  sơ đồ kiến trúc trong yêu cầu task (`Act → variants[] → effects`, không có cấp Battle trung
  gian) — mỗi variant chuẩn hoá tự mang theo `stageEffects` của battle cha (copy tham chiếu mảng
  gốc, không clone sâu) để 1 consumer đọc xong 1 variant là đủ thông tin, không cần tự lần ngược
  lên battle.
