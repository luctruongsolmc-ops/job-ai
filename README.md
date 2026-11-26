# JOBINTEL AI — AI-Powered Labor Market Intelligence Platform

> *"Understand the market. Discover your potential. Build your career."*

**JOBINTEL AI** là nền tảng phân tích thị trường lao động ứng dụng AI tập trung vào thị trường Việt Nam trên đa ngành nghề. Hệ thống giúp ứng viên tìm việc, sinh viên mới tốt nghiệp, người chuyển đổi nghề nghiệp và người đang phát triển sự nghiệp hiểu rõ nhu cầu thị trường thực tế, khám phá cơ hội nghề nghiệp, bóc tách Job Description (JD), đánh giá khoảng cách kỹ năng (Skill Gap) và tính toán mức độ phù hợp có khả năng giải thích (Explainable Matching).

---

## 1. KIẾN TRÚC & CÔNG NGHỆ (TECH STACK)

- **Frontend:** Next.js (App Router), React, TypeScript (Strict Mode), Tailwind CSS, `shadcn/ui`, Lucide Icons, Recharts, Framer Motion (Hardware-accelerated UI transitions theo chuẩn `/premium-frontend-ui`).
- **Backend:** Next.js Route Handlers, Server-side Modular Domain Services (`src/modules/*`), Zod Validation.
- **Database & Storage:** PostgreSQL 17 (Supabase), Supabase Auth, Supabase Private Storage (Signed URLs), Row Level Security (RLS) trên toàn bộ 20 bảng.
- **AI Engine:** Structured Outputs (OpenAI / Google Gemini thông qua cấu hình môi trường + Deterministic Evidence Extractor Fallback), chống Prompt Injection, phân tách dữ liệu trích xuất (`EXTRACTED`) và suy luận (`INFERRED`).
- **Testing:** Vitest (Unit & Integration Tests), Playwright / Browser Verification (E2E).

---

## 2. TÀI LIỆU KỸ THUẬT (`/docs`)

Toàn bộ thiết kế hệ thống được duy trì tại thư mục `/docs`:
- [PRD.md](./docs/PRD.md) — Yêu cầu sản phẩm & Chân dung người dùng
- [SITEMAP.md](./docs/SITEMAP.md) — Cấu trúc điều hướng & Phân quyền Route
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Kiến trúc Modular Monolith & Phân tầng
- [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) — Thiết kế 20 bảng PostgreSQL, Indexes, RLS & Migration Plan
- [API_SPEC.md](./docs/API_SPEC.md) — Đặc tả REST API & Zod Validation
- [AI_WORKFLOWS.md](./docs/AI_WORKFLOWS.md) — Luồng AI JD Analyzer, Resume Parser & Công thức Matching Score
- [DATA_PIPELINE.md](./docs/DATA_PIPELINE.md) — Pipeline Chuẩn hóa Lương, Địa điểm, Kỹ năng & Chống trùng lặp
- [DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Hệ thống Thiết kế Data Intelligence SaaS & Premium Frontend UI
- [SECURITY.md](./docs/SECURITY.md) — Kiến trúc Bảo mật, RLS & Quyền riêng tư
- [MVP_ROADMAP.md](./docs/MVP_ROADMAP.md) — Lộ trình Phát triển theo từng Phase
- [TEST_PLAN.md](./docs/TEST_PLAN.md) — Kế hoạch Kiểm thử & Đảm bảo Chất lượng
- [DECISIONS.md](./docs/DECISIONS.md) — Hồ sơ Quyết định Kiến trúc (ADR)

---

## 3. HƯỚNG DẪN CÀI ĐẶT & KHỞI CHẠY

1. Sao chép biến môi trường:
   ```bash
   cp .env.example .env.local
   ```
2. Điền thông tin kết nối Supabase và LLM API Key vào `.env.local`.
3. Cài đặt dependencies & chạy môi trường phát triển (sẽ được khởi tạo ở Phase 1):
   ```bash
   npm install
   npm run dev
   ```
