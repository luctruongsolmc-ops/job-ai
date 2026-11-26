# PROJECT TASK BREAKDOWN & TRACKER — JOBINTEL AI

**Current Phase:** ALL 7 PHASES COMPLETED — MVP READY FOR PRODUCTION  
**Last Updated:** 2026-11-25

---

## PHASE 0 — PROJECT AUDIT & PLANNING [COMPLETED]

- **Objective:** Kiểm tra môi trường, đánh giá rủi ro kỹ thuật, thiết kế toàn bộ kiến trúc hệ thống, cơ sở dữ liệu 20 bảng và bộ tài liệu chuẩn trong `/docs`.
- **Completed Tasks:**
  - [x] `P0-1`: Audit repository `d:\PERSONAL-PROJECT\job-ai` và môi trường thực thi (Node.js v24.16.0, npm v11.13.0, Python 3.12.10, Supabase MCP).
  - [x] `P0-2`: Phân tích tech stack, phát hiện các điểm cần lưu ý (thiếu binary `git`/`pnpm` trên PATH, kết nối Supabase project `fefzklazqgxmachvcfwa`) và lập phương án giảm thiểu rủi ro.
  - [x] `P0-3`: Khởi tạo đầy đủ 12 tài liệu kỹ thuật trong `/docs` (`PRD.md`, `SITEMAP.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPEC.md`, `AI_WORKFLOWS.md`, `DATA_PIPELINE.md`, `DESIGN_SYSTEM.md`, `SECURITY.md`, `MVP_ROADMAP.md`, `TEST_PLAN.md`, `DECISIONS.md`).
  - [x] `P0-4`: Thiết kế chi tiết 20 bảng PostgreSQL, Indexes, RLS Policies và kế hoạch 6 file SQL Migrations.
  - [x] `P0-5`: Khởi tạo `README.md`, `AGENTS.md`, `TASKS.md` và `.env.example` tại thư mục gốc.

---

## PHASE 1 — FOUNDATION & AUTHENTICATION [COMPLETED]

- **Objective:** Khởi tạo ứng dụng Next.js (App Router, TypeScript strict, Tailwind CSS, shadcn/ui), thiết lập kết nối Supabase, viết SQL Migrations cho 20 bảng kèm RLS, hoàn thiện luồng Đăng nhập/Đăng ký và bộ khung giao diện (App Layout Shell & Design System).
- **Dependencies:** Phê duyệt Phase 0 từ người dùng; cấu hình URL & Anon Key của Supabase project.
- **Tasks:**
  - [x] `P1-1`: Khởi tạo project Next.js + TypeScript Strict + Tailwind CSS + `shadcn/ui` primitives + Lucide Icons + Vitest.
  - [x] `P1-2`: Viết bộ SQL Migrations (`supabase/migrations/0001_...` đến `0005_...`) khởi tạo toàn bộ 20 bảng, Foreign Keys, Indexes, Triggers và Row Level Security (RLS) policies.
  - [x] `P1-3`: Thiết lập Supabase Clients (`src/lib/supabase/client.ts`, `server.ts`, `middleware.ts`) và TypeScript Database Types (`src/types/database.ts`).
  - [x] `P1-4`: Xây dựng hệ thống Authentication (`/login`, `/register`, Sign Out action, Route Protection Middleware, trigger tự động tạo `user_profiles` khi đăng ký).
  - [x] `P1-5`: Xây dựng Design System & App Shell (`AppShell`, `DataTierBadge`, `InsufficientSampleBadge`, `EmptyState`, `ErrorState`, `Skeleton`, `Card`, `Button`, `Input`, `Badge`) tối ưu theo chuẩn Data Intelligence SaaS & `/premium-frontend-ui`.
  - [x] `P1-6`: Xây dựng trang chủ `/` (Executive Landing & Data Provenance) và trang `/dashboard`, `/settings` cơ bản.
  - [x] `P1-7`: Viết và chạy Unit Tests (`tests/unit/phase1-foundation.test.ts` — 8/8 PASSED) & kiểm tra `typecheck` (`tsc --noEmit` — 0 errors), `build`.
- **Acceptance Criteria:**
  - Ứng dụng chạy và build thành công (`tsc --noEmit` & `npm run build` pass 100%).
  - Đăng ký, đăng nhập, đăng xuất và bảo vệ route được kết nối với Supabase Auth.
  - Toàn bộ 20 bảng database và chính sách RLS được định nghĩa đầy đủ và kiểm chứng qua automated test.

---

## PHASE 2 — JOB DATA ENGINE [COMPLETED]

- **Objective:** Xây dựng pipeline nhập liệu, làm sạch, chuẩn hóa lương/địa điểm/chức danh/kỹ năng, chống trùng lặp và nạp dữ liệu khởi tạo.
- **Tasks:**
  - [x] `P2-1`: Xây dựng `SalaryNormalizer` (phân tách VND/USD, Gross/Net, Monthly/Annual, khoảng lương, "Thỏa thuận" -> `null`).
  - [x] `P2-2`: Xây dựng `LocationNormalizer` (ánh xạ tỉnh thành Việt Nam & Remote/Hybrid) và `TitleNormalizer` (chuẩn hóa tiêu đề & nhận diện Seniority).
  - [x] `P2-3`: Xây dựng `SkillNormalizer` (Canonical Skills + `skill_aliases` lookup) và seed từ điển kỹ năng đa ngành (31 Canonical Skills + >110 Aliases).
  - [x] `P2-4`: Xây dựng `DeduplicationService` (External ID, Canonical URL, SHA-256 Content Signature, không gộp nhầm job cùng tên khác công ty/địa điểm).
  - [x] `P2-5`: Xây dựng CSV/JSON Ingestion Pipeline (`POST /api/jobs/import` & `GET /api/jobs/import`), ghi nhận `data_import_batches` và `job_posting_history`.
  - [x] `P2-6`: Tạo bộ dữ liệu khởi tạo 12 tin tuyển dụng đa ngành tại Việt Nam (gắn nhãn rõ `data_tier = 'SAMPLE'` và cho phép import dữ liệu `'VERIFIED'`).
  - [x] `P2-7`: Xây dựng giao diện Quản lý Dữ liệu & Import CSV (`DataIngestionManager` tại `/settings`) và viết Unit Tests cho toàn bộ Normalizers & Deduplicator (`tests/unit/phase2-data-engine.test.ts`).
- **Acceptance Criteria:** Import CSV hoạt động, phát hiện chính xác bản ghi trùng, chuẩn hóa đúng dữ liệu tuyển dụng Việt Nam, vượt qua 100% Unit Tests.

---

## PHASE 3 — JOB EXPLORER & SAVED JOBS [COMPLETED]

- **Objective:** Triển khai hệ thống tìm kiếm, lọc đa chiều, xem chi tiết việc làm và quản lý việc làm đã lưu.
- **Tasks:**
  - [x] `P3-1`: Xây dựng `GET /api/jobs` và `GET /api/jobs/:id` với bộ lọc đầy đủ, sắp xếp và phân trang.
  - [x] `P3-2`: Xây dựng trang `/jobs` (Search bar, Multi-filter panel, Quick Skill chips, Sort selector, Job Cards hiển thị rõ `DataTierBadge`, nguồn gốc, mức lương, kỹ năng, Pagination).
  - [x] `P3-3`: Xây dựng trang `/jobs/[id]` (Chi tiết JD, thông tin công ty, kỹ năng yêu cầu chuẩn hóa, liên kết gốc, SHA-256 content hash, Lưu việc làm & cập nhật trạng thái).
  - [x] `P3-4`: Xây dựng API `GET/POST/DELETE /api/jobs/:id/save` và trang `/saved-jobs` quản lý 6 trạng thái (`SAVED`, `APPLIED`, `INTERVIEW`, `REJECTED`, `OFFER`, `ACCEPTED`) cùng ghi chú cá nhân.
  - [x] `P3-5`: Kiểm thử tích hợp cho tìm kiếm, bộ lọc và lưu việc làm (`tests/unit/phase3-job-explorer.test.ts`).
- **Acceptance Criteria:** Người dùng tìm kiếm, lọc, xem chi tiết, lưu và cập nhật trạng thái ứng tuyển trên database thực tế.

---

## PHASE 4 — MARKET OVERVIEW DASHBOARD [COMPLETED]

- **Objective:** Xây dựng Dashboard phân tích thị trường lao động truy vấn trực tiếp từ database với cơ chế bảo vệ cỡ mẫu thống kê.
- **Tasks:**
  - [x] `P4-1`: Xây dựng các API `/api/market/overview`, `/trends`, `/skills`, `/industries`, `/salaries`, `/locations`.
  - [x] `P4-2`: Triển khai Sample Size Guardrail (ẩn/cảnh báo Median Salary khi số mẫu hợp lệ `< 5`, phân tách rõ `Real/Verified Data` và `Sample Data`).
  - [x] `P4-3`: Xây dựng trang `/dashboard` với 6 KPI Cards, 6 biểu đồ Recharts, bộ lọc động (Date Range, Industry, Category, Location, Experience, Employment Type, Data Tier) và thông tin thời điểm cập nhật (`Data Freshness`).
  - [x] `P4-4`: Xây dựng các chuyên trang phân tích sâu `/market/industries`, `/market/skills`, `/market/locations`, `/market/salary`.
  - [x] `P4-5`: Kiểm thử đối chiếu số liệu Dashboard với truy vấn cơ sở dữ liệu (`tests/unit/phase4-market-dashboard.test.ts`).
- **Acceptance Criteria:** Toàn bộ biểu đồ và KPI lấy từ DB thật, có thể kiểm chứng số liệu, xử lý đúng trạng thái `Insufficient Data`.

---

## PHASE 5 — CAREER PROFILE & RESUME PARSER [COMPLETED]

- **Objective:** Cho phép người dùng xây dựng hồ sơ năng lực, tải lên CV PDF/DOCX, bóc tách bằng AI và kiểm duyệt trước khi lưu.
- **Tasks:**
  - [x] `P5-1`: Xây dựng API `GET/PUT /api/career/profile` và `GET/PUT /api/career/skills`.
  - [x] `P5-2`: Xây dựng API `GET/POST /api/career/resume` (kiểm tra Magic Bytes PDF/DOCX, giới hạn 5MB, đường dẫn Private Bucket, khử PII khỏi logs).
  - [x] `P5-3`: Xây dựng `POST /api/career/resume/parse` (trích xuất văn bản PDF/DOCX, gọi AI Resume Parser với Zod Schema, lưu bản nháp `PENDING_REVIEW` và xác nhận `CONFIRMED`).
  - [x] `P5-4`: Xây dựng giao diện `/career/profile`, `/career/resume` (với màn hình **Editable Review Staging** để người dùng duyệt trước khi xác nhận), `/career/experience` và `/skills/assessment`.
  - [x] `P5-5`: Kiểm thử upload file, bảo mật PII và luồng xác nhận hồ sơ (`tests/unit/phase5-career-profile.test.ts`).
- **Acceptance Criteria:** Người dùng tải lên được CV PDF/DOCX, xem và chỉnh sửa kết quả AI trích xuất, xác nhận lưu vào hồ sơ và quản lý kỹ năng theo thang 1–5.

---

## PHASE 6 — AI JD ANALYZER & SKILL GAP MATCHING [COMPLETED]

- **Objective:** Bóc tách JD chuyên sâu bằng AI (có bằng chứng) và đối chiếu với Career Profile để tính điểm Matching Score minh bạch (0–100).
- **Tasks:**
  - [x] `P6-1`: Xây dựng AI JD Analyzer (`POST /api/jobs/:id/analyze` & `GET /api/jobs/:id/analysis`) với Zod validation, caching theo `content_hash`, tách biệt `EXTRACTED` (kèm `evidenceQuote`) và `INFERRED`, trả `null` khi không có trong JD.
  - [x] `P6-2`: Tích hợp giao diện JD Analyzer vào `/jobs/[id]` với thẻ hiển thị bằng chứng trích xuất.
  - [x] `P6-3`: Xây dựng `MatchingEngine` (`POST /api/matching/analyze`, `GET /api/matching/:id`, `GET /api/matching/history`) tính điểm 0–100 theo công thức trọng số minh bạch (Required Skills 45%, Preferred 15%, Proficiency 15%, Experience 15%, Education 10%).
  - [x] `P6-4`: Xây dựng trang `/skills/gap-analysis` trực quan hóa Matched Skills, Missing Skills, Proficiency Gap (1–5), Strengths, Weaknesses, Recommendations và lịch sử phân tích (append-only).
  - [x] `P6-5`: Viết Unit & Integration Tests cho JD Analyzer và công thức Matching Score (`tests/unit/phase6-ai-matching.test.ts`).
- **Acceptance Criteria:** Phân tích JD không bịa dữ liệu, chấm điểm Matching minh bạch, giải thích rõ ràng từng tiêu chí và lưu lịch sử phân tích không ghi đè.

---

## PHASE 7 — QA, SECURITY VERIFICATION & DEPLOYMENT [COMPLETED]

- **Objective:** Kiểm thử tổng thể toàn hệ thống, xác nhận RLS, tối ưu giao diện responsive và chuẩn bị vận hành production.
- **Tasks:**
  - [x] `P7-1`: Chạy toàn bộ Unit Tests, Integration Tests và E2E Route Verification theo `docs/TEST_PLAN.md` (43/43 tests PASSED across 7 test suites).
  - [x] `P7-2`: Kiểm thử bảo mật Row Level Security (RLS), Private Storage Signed URLs, Sliding Window Rate Limiting (`src/lib/security/rate-limiter.ts`) và Input Sanitization.
  - [x] `P7-3`: Hoàn thiện trang Career Roadmap (`/roadmap`) tự động khởi tạo từ Skill Gap và rà soát hiệu năng, khả năng truy cập (`prefers-reduced-motion`), giao diện Responsive trên Desktop/Tablet/Mobile.
  - [x] `P7-4`: Hoàn thiện tài liệu hướng dẫn triển khai Production (Vercel + Supabase) trong `README.md`.
- **Acceptance Criteria:** Đạt đủ 20 tiêu chí chất lượng cuối cùng (Section XIX), sẵn sàng vận hành thực tế.
