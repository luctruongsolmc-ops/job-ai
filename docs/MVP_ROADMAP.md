# DEVELOPMENT ROADMAP & PHASE BREAKDOWN — JOBINTEL AI

**Version:** 1.0.0  
**Methodology:** Incremental Phase-Gated Delivery

---

## TỔNG QUAN CÁC GIAI ĐOẠN (PHASES OVERVIEW)

| Phase | Tên giai đoạn | Mục tiêu trọng tâm | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Project Audit & Planning | Kiểm tra môi trường, thiết kế kiến trúc, DB Schema, API Spec & Tài liệu `/docs` | **HOÀN THÀNH** |
| **Phase 1** | Foundation & Auth | Khởi tạo Next.js + TS + Tailwind + shadcn/ui, Supabase Migration 20 bảng + RLS, Auth, Layout Shell | **SẴN SÀNG TRIỂN KHAI** |
| **Phase 2** | Job Data Engine | Xây dựng Pipeline Import CSV, Normalizers (Salary, Location, Title, Skills), Deduplication & Seed Data | Pending |
| **Phase 3** | Job Explorer | Tìm kiếm, bộ lọc đa chiều, sắp xếp, phân trang, Job Detail, lưu việc làm & quản lý trạng thái ứng tuyển | Pending |
| **Phase 4** | Market Dashboard | Dashboard KPI thị trường, biểu đồ Recharts từ DB thật, kiểm soát cỡ mẫu lương & nhãn độ tươi dữ liệu | Pending |
| **Phase 5** | Career Profile & Resume | Hồ sơ nghề nghiệp, Upload CV (PDF/DOCX), AI Resume Parser, giao diện Review Staging & quản lý kỹ năng | Pending |
| **Phase 6** | AI Analysis & Matching | AI JD Analyzer (Extracted vs Inferred + Evidence), Skill Gap Analysis & Explainable Matching Score (0-100) | Pending |
| **Phase 7** | QA, Security & Deployment | Kiểm thử toàn diện (Unit, Integration, RLS, E2E), tối ưu hiệu năng, kiểm tra responsive & sẵn sàng production | Pending |

---

## CHI TIẾT TỪNG GIAI ĐOẠN & TIÊU CHÍ NGHIỆM THU (ACCEPTANCE CRITERIA)

### PHASE 1 — FOUNDATION
- **Objective:** Thiết lập nền tảng ứng dụng vững chắc, cơ sở dữ liệu PostgreSQL đầy đủ 20 bảng kèm RLS, xác thực người dùng và khung giao diện Premium Data Intelligence SaaS.
- **Deliverables:**
  - Khởi tạo Next.js (App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui, Lucide Icons).
  - Thi hành SQL Migrations lên Supabase (`0001` -> `0006`) tạo toàn bộ 20 bảng, indexes và RLS policies.
  - Xây dựng luồng Đăng nhập (`/login`), Đăng ký (`/register`), Đăng xuất và Middleware bảo vệ route.
  - Xây dựng App Layout Shell (Fixed Sidebar, Sticky Topbar, Data Freshness Badge, Responsive Drawer).
- **Acceptance Criteria:** Ứng dụng build & chạy không lỗi TypeScript/Lint, đăng ký/đăng nhập hoạt động với Supabase thật, 20 bảng và RLS được xác nhận trên database.

### PHASE 2 — JOB DATA ENGINE
- **Objective:** Xây dựng trái tim dữ liệu của hệ thống — nạp, làm sạch, chuẩn hóa và chống trùng lặp dữ liệu tuyển dụng Việt Nam.
- **Deliverables:**
  - `SalaryNormalizer`, `LocationNormalizer` (63 tỉnh thành), `TitleNormalizer`, `SkillNormalizer` (Canonical + Aliases).
  - `DeduplicationService` dựa trên External ID, URL và SHA-256 Content Signature.
  - API & Giao diện Import CSV (`/settings/data-management`), theo dõi lô nhập (`data_import_batches`).
  - Nạp bộ dữ liệu khởi tạo đa ngành nghề tại Việt Nam (được đánh dấu rõ `data_tier = 'SAMPLE'` hoặc `'VERIFIED'` theo nguồn).
- **Acceptance Criteria:** Import CSV hoạt động, phát hiện chính xác bản ghi trùng lặp, chuẩn hóa đúng lương VND/USD và địa danh Việt Nam, có Unit Tests kiểm chứng từng bộ Normalizer.

### PHASE 3 — JOB EXPLORER
- **Objective:** Cung cấp công cụ khám phá việc làm mạnh mẽ và quản lý danh sách việc làm đã lưu.
- **Deliverables:**
  - Trang `/jobs` với tìm kiếm từ khóa, bộ lọc Ngành, Địa điểm, Mức lương, Kinh nghiệm, Hình thức làm việc, Thời gian đăng và Nguồn dữ liệu.
  - Trang `/jobs/[id]` hiển thị chi tiết JD, kỹ năng yêu cầu, thông tin công ty và link gốc.
  - Trang `/saved-jobs` quản lý trạng thái ứng tuyển (`SAVED`, `APPLIED`, `INTERVIEW`, `OFFER`, `ACCEPTED`, `REJECTED`) và ghi chú.
- **Acceptance Criteria:** Mọi bộ lọc và phân trang truy vấn trực tiếp từ PostgreSQL, lưu việc làm và đổi trạng thái hoạt động bền vững dưới sự kiểm soát của RLS.

### PHASE 4 — MARKET DASHBOARD
- **Objective:** Cung cấp bức tranh toàn cảnh thị trường lao động từ dữ liệu thực trong database.
- **Deliverables:**
  - Trang `/dashboard` và các trang chuyên sâu `/market/*`.
  - 6 KPI Cards & 6 Biểu đồ phân tích (Job Trend, Industry, Location, Salary Distribution, Top Skills, Experience Level).
  - Guardrail thống kê: Tự động ẩn/cảnh báo KPI lương khi cỡ mẫu không đủ (`n < 5`), bộ lọc chuyển đổi giữa `Tất cả dữ liệu` và `Chỉ dữ liệu thực đã xác minh`.
- **Acceptance Criteria:** Số liệu trên Dashboard khớp 100% với truy vấn SQL kiểm chứng, có đầy đủ trạng thái Loading, Empty, Insufficient Data.

### PHASE 5 — CAREER PROFILE & RESUME PARSER
- **Objective:** Số hóa hồ sơ năng lực ứng viên thông qua nhập liệu có cấu trúc và AI bóc tách CV có kiểm duyệt.
- **Deliverables:**
  - Trang `/career/profile` quản lý Học vấn, Kinh nghiệm, Dự án, Chứng chỉ, Kỹ năng (thang 1–5) và Mục tiêu nghề nghiệp.
  - Trang `/career/resume` cho phép tải lên CV PDF/DOCX vào Private Bucket, trích xuất văn bản, bóc tách bằng AI và hiển thị màn hình **Editable Review Staging** trước khi xác nhận lưu.
- **Acceptance Criteria:** Upload PDF/DOCX an toàn, tạo Signed URL hoạt động, người dùng chỉnh sửa và xác nhận dữ liệu trích xuất trước khi lưu vào hồ sơ chính thức.

### PHASE 6 — AI ANALYSIS & MATCHING
- **Objective:** Triển khai AI JD Analyzer và hệ thống phân tích khoảng cách kỹ năng (Skill Gap & Explainable Matching).
- **Deliverables:**
  - AI JD Analyzer trên `/jobs/[id]` phân biệt rõ dữ liệu trích xuất (`EXTRACTED` kèm trích dẫn bằng chứng) và dữ liệu suy luận (`INFERRED`).
  - Trang `/skills/gap-analysis` đối chiếu Career Profile với bất kỳ công việc nào, tính điểm Matching Score (0–100) theo công thức trọng số minh bạch và lưu lịch sử vào `job_matches`.
- **Acceptance Criteria:** Không bịa đặt thông tin không có trong JD, giải thích rõ từng thành phần điểm số, lưu lịch sử phân tích không ghi đè.

### PHASE 7 — QA & DEPLOYMENT
- **Objective:** Đảm bảo chất lượng thương mại, bảo mật RLS và sẵn sàng triển khai Production.
- **Deliverables:**
  - Bộ Unit Tests, Integration Tests và RLS Security Verification.
  - Kiểm tra Typecheck (`tsc --noEmit`), Lint, Build Production và hướng dẫn Deploy Vercel + Supabase.
