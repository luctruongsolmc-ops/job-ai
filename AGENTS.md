# AI AGENT OPERATING MANUAL & ENGINEERING RULES — JOBINTEL AI

Tài liệu này quy định các nguyên tắc bắt buộc cho mọi kỹ sư và AI Agent tham gia phát triển **JOBINTEL AI**.

---

## 1. QUY TẮC VẬN HÀNH CỐT LÕI (MANDATORY OPERATING RULES)

1. **Rule 1 — Audit Before Coding:** Luôn kiểm tra trạng thái file, schema database và tài liệu trong `/docs` trước khi chỉnh sửa.
2. **Rule 2 — Plan Before Execution:** Mọi Phase phải đối chiếu với `TASKS.md` và `docs/MVP_ROADMAP.md` (Objective, Tasks, Dependencies, Expected Outputs, Acceptance Criteria).
3. **Rule 3 — Incremental Development:** Triển khai tuần tự từng Phase (Phase 0 -> Phase 1 -> ... -> Phase 7). Không viết gộp toàn bộ dự án một lúc.
4. **Rule 4 — Preserve Existing Work:** Không xóa tính năng đã chạy ổn định hoặc thay đổi kiến trúc khi chưa cập nhật `docs/DECISIONS.md`.
5. **Rule 5 — Verify Every Feature:** Sau mỗi Phase, bắt buộc chạy `typecheck`, `lint`, `test` và kiểm tra giao diện/database thực tế.
6. **Rule 6 — No Fake Completion:** Không bao giờ tạo nút bấm giả hoặc hàm mock giả vờ là API thật. Chỉ hiển thị các route trong `docs/SITEMAP.md` khi đã có logic hoạt động thực sự.
7. **Rule 7 — No Fabricated Data & Sample Size Guardrails:**
   - Mọi dữ liệu mẫu dùng để khởi tạo hoặc kiểm thử phải có `data_tier = 'SAMPLE'` và hiển thị rõ nhãn `[SAMPLE DATA]` trên giao diện.
   - Không hiển thị KPI Median Salary khi số lượng mẫu hợp lệ dưới ngưỡng (`n < 5`), phải hiển thị trạng thái `Insufficient Data`.
8. **Rule 8 — Handle Missing Credentials:** Không bao giờ hardcode API Key. Sử dụng biến môi trường trong `.env.local` (theo mẫu `.env.example`) và cung cấp adapter an toàn.
9. **Rule 9 — Zero Hallucination in AI Engine:**
   - AI JD Analyzer phải phân biệt rõ dữ liệu `EXTRACTED` (kèm câu trích dẫn bằng chứng từ JD) và `INFERRED`. Nếu JD không có thông tin, trả về `null` hoặc `[]`.
   - AI Resume Parser phải lưu vào trạng thái `PENDING_REVIEW` để người dùng kiểm tra và xác nhận trước khi cập nhật vào hồ sơ chính thức.
10. **Rule 10 — Maintain Documentation:** Cập nhật `TASKS.md` và tài liệu liên quan trong `/docs` ngay sau khi hoàn thành mỗi Phase.

---

## 2. TIÊU CHUẨN MÃ NGUỒN (CODING STANDARDS)

- **TypeScript Strict Mode:** Không sử dụng `any`. Mọi đầu vào API và đầu ra LLM phải đi qua **Zod Schema Validation**.
- **Separation of Concerns:**
  - `src/components/*`: Chỉ phụ trách hiển thị UI, nhận dữ liệu qua props/hooks, có đầy đủ trạng thái `loading`, `empty`, `error`, `success`.
  - `src/modules/*`: Chứa toàn bộ logic nghiệp vụ (Normalizers, Deduplication, Matching Formula, AI Workflows, Analytics).
  - `src/app/api/*`: Route Handlers xác thực session, validate Zod, gọi Domain Modules và trả về envelope JSON chuẩn.
- **Security & Privacy:**
  - Bắt buộc thực thi Row Level Security (RLS) trên toàn bộ bảng dữ liệu.
  - Không bao giờ ghi toàn bộ nội dung CV hoặc thông tin nhạy cảm (PII) ra console/logs.
  - File CV chỉ được lưu trong Supabase Private Storage và truy cập qua Signed URLs ngắn hạn.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
