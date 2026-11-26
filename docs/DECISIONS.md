# ARCHITECTURAL DECISION RECORDS (ADR) — JOBINTEL AI

**Version:** 1.0.0  
**Last Updated:** Phase 0 (2026-11-25)

---

## ADR-001: Lựa chọn Kiến trúc Modular Monolith với Next.js App Router & Supabase
- **Bối cảnh:** Dự án cần xây dựng một nền tảng SaaS phân tích thị trường lao động hoàn chỉnh từ con số 0 (Greenfield) với nhiều module nghiệp vụ (Ingestion, Analytics, Job Explorer, Resume Parsing, Skill Gap Matching).
- **Quyết định:** Sử dụng **Modular Monolith** trên nền Next.js App Router (TypeScript) kết nối với Supabase (PostgreSQL 17, Auth, Private Storage), phân tách rõ tầng `src/modules/*` (Domain Services) khỏi `src/app/*` (UI & Route Handlers).
- **Lý do:** Tránh độ phức tạp vận hành của Microservices trong giai đoạn MVP nhưng vẫn giữ ranh giới module độc lập để dễ dàng tách worker hoặc mở rộng về sau.

## ADR-002: Quản lý Schema bằng Pure SQL Migrations + Typed Supabase Repository
- **Bối cảnh:** Yêu cầu thiết kế 20 bảng PostgreSQL có quan hệ chặt chẽ, sử dụng sâu các tính năng đặc thù của Supabase như **Row Level Security (RLS)**, Triggers liên kết `auth.users`, Full-Text/Trigram Indexes và Storage Policies.
- **Quyết định:** Sử dụng **SQL Migrations thuần túy** (`supabase/migrations/*.sql`) kết hợp với TypeScript Database Types và tầng Repository/Service thay vì phụ thuộc hoàn toàn vào ORM sinh query tự động.
- **Lý do:** Đảm bảo kiểm soát 100% các chính sách RLS, PostgreSQL Views/Functions cho Market Dashboard và tránh xung đột kết nối pooler.

## ADR-003: Cơ chế Chống Ảo giác Lương & Ngưỡng Cỡ mẫu Tối thiểu (Sample Size Guardrail)
- **Bối cảnh:** Tại thị trường tuyển dụng Việt Nam, rất nhiều tin tuyển dụng để mức lương là *"Thỏa thuận"*, hoặc niêm yết bằng các đơn vị khác nhau (`VND/USD`, `Gross/Net`). Nếu tính trung bình/trung vị trên cỡ mẫu quá nhỏ hoặc trộn lẫn đơn vị sẽ dẫn đến sai lệch thông tin nghiêm trọng.
- **Quyết định:**
  1. Lưu giữ đồng thời giá trị gốc (`salary_min`, `salary_max`, `currency`, `salary_type`, `salary_period`) và giá trị quy đổi chuẩn (`salary_min_vnd_monthly`, `salary_max_vnd_monthly`).
  2. Chỉ hiển thị KPI Median Salary khi số lượng tin có công khai lương hợp lệ trong tập lọc hiện tại đạt ngưỡng `n >= 5` (và gắn cảnh báo cỡ mẫu thấp nếu `5 <= n < 15`). Nếu `n < 5`, trả về trạng thái `INSUFFICIENT_DATA`.

## ADR-004: Tách biệt Dữ liệu Trích xuất (`EXTRACTED`) và Suy luận (`INFERRED`) trong AI Engine
- **Bối cảnh:** LLM có xu hướng tự suy diễn yêu cầu công việc hoặc tự điền mức lương/trình độ khi JD không nêu rõ.
- **Quyết định:** Thiết kế Zod Schema bắt buộc mọi trường nhạy cảm từ AI JD Analyzer phải kèm nhãn `source: 'EXTRACTED' | 'INFERRED'` và trường `evidence` (trích dẫn câu gốc trong JD). Nếu không có bằng chứng trong JD, bắt buộc trả về `null` hoặc mảng rỗng `[]`.

## ADR-005: Luồng Kiểm duyệt Hồ sơ 2 Bước (Resume Review Staging)
- **Bối cảnh:** AI bóc tách CV PDF/DOCX có thể nhận diện nhầm mốc thời gian hoặc mức độ thành thạo kỹ năng.
- **Quyết định:** Kết quả của AI Resume Parser chỉ được lưu vào `resumes.parsed_draft_json` với trạng thái `PENDING_REVIEW`. Hệ thống tuyệt đối không ghi đè vào `user_profiles` hay `user_skills` cho đến khi người dùng kiểm tra, chỉnh sửa trên giao diện và bấm xác nhận.

## ADR-006: Kết hợp Thiết kế Data Intelligence SaaS với Kỹ thuật `/premium-frontend-ui`
- **Bối cảnh:** Người dùng yêu cầu giao diện vừa tuân thủ chuẩn Professional Data Intelligence SaaS (Clean, Navy/Slate, Blue Accent, dễ đọc dữ liệu, không quảng cáo), vừa áp dụng kỹ thuật tối ưu giao diện từ `/premium-frontend-ui`.
- **Quyết định:** Áp dụng kiến trúc chuyển động mượt bằng phần cứng (`transform`, `opacity`), hiệu ứng xuất hiện tuần tự tinh tế (staggered entrance), chiều sâu kính mờ (`backdrop-filter: blur`), hệ thống phân cấp chữ sắc nét với `tabular-nums`, và tôn trọng `prefers-reduced-motion`, nhưng giữ bảng màu sáng chuyên nghiệp (Neutral Light + Navy/Slate) để tối ưu khả năng đọc bảng biểu và số liệu thống kê.
