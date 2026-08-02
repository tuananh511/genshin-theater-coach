# CLAUDE.md — Genshin Theater Coach

Quy tắc khi Claude (Claude Code hoặc chat) làm việc trong repo này.

## Git

- **Không** `git push` khi chưa được yêu cầu rõ ràng.
- **Không** `git commit` khi chưa được yêu cầu rõ ràng — để người dùng tự review diff trước.
- Không chạy lệnh xoá hàng loạt (`rm -rf`, `git clean -fd`...) mà không hỏi trước.

## Trước khi bắt đầu 1 task

- Đọc `PROJECT_MEMORY.md` trước để biết Current Goal / Current Progress / Decisions đã chốt.
- Đọc `Tasks.md`, chỉ làm đúng phạm vi 1 task tại 1 thời điểm (1–3 file như đã định nghĩa).
- Không tự ý mở rộng scope (vd. thêm cá nhân hoá theo roster) — đã chốt trong `Architecture.md`
  là chỉ enemy-warning thuần.

## Code

- Code, tên biến/hàm, comment trong code: **tiếng Anh**.
- Giải thích, trao đổi trong chat/PR description: **tiếng Việt**.
- Copy nguyên logic từ repo cũ (`theater_collector/cache/pipeline/planner.py`) khi tách —
  không viết lại từ đầu trừ khi có lý do rõ ràng. Nếu sửa logic khác bản gốc, ghi lại trong
  `PROJECT_MEMORY.md` (mục Decisions) kèm lý do.
- Không thêm phụ thuộc vào LLM / DB / Enka / Abyss cho phần Theater — đây là điểm khác biệt cốt
  lõi với repo cũ, giữ project này gọn.
- Ưu tiên thay đổi nhỏ, từng bước — mỗi lần chỉ động vào các file thuộc 1 task trong `Tasks.md`.
- Khi 1 file đã bị sửa nhiều lần trong cùng phiên làm việc, gửi lại **toàn bộ file** thay vì diff
  vụn để tránh lệch trạng thái.

## Test

- Chạy test/tiêu chí kiểm tra ghi trong `Tasks.md` cho task đang làm trước khi báo "xong".
- Với các phần cần mạng (crawl wiki) hoặc cần trình duyệt (frontend), nêu rõ bước test thủ công
  nếu không viết được test tự động, không bỏ qua bước kiểm tra.

## Sau khi xong 1 task

- Cập nhật `PROJECT_MEMORY.md`: Current Progress, Known Bugs (nếu có), Decisions (nếu có quyết
  định mới phát sinh).
- Không tự đánh dấu cleanup/xoá file cũ (vd. sau khi refactor) mà không xác nhận trước.
