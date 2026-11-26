# SYSTEM ARCHITECTURE — JOBINTEL AI

**Version:** 1.0.0  
**Architecture Pattern:** Modular Monolith (Next.js App Router + Service/Repository Layers + Supabase PostgreSQL)

---

## 1. TỔNG QUAN KIẾN TRÚC (ARCHITECTURAL OVERVIEW)

JOBINTEL AI được thiết kế theo mô hình **Modular Monolith**. Toàn bộ hệ thống vận hành trong một codebase thống nhất để tối ưu tốc độ phát triển MVP, đảm bảo an toàn kiểu dữ liệu đầu-cuối (End-to-End Type Safety), nhưng được phân tách nghiêm ngặt theo ranh giới miền nghiệp vụ (Domain Modules) và các tầng kiến trúc (Layered Architecture).

```mermaid
flowchart TD
    subgraph Client["Presentation Layer (Next.js App Router & React Server/Client Components)"]
        UI["Premium SaaS UI (Tailwind + shadcn/ui + Recharts)"]
        State["URL SearchParams & Scoped Client State"]
    end

    subgraph AppLayer["Application & API Layer"]
        RH["Next.js Route Handlers (/api/*)"]
        SA["Server Actions & Auth Middleware"]
        RL["Rate Limiter & Zod Input Validator"]
    end

    subgraph DomainLayer["Business Domain Modules (src/modules/*)"]
        M_Market["Market Analytics Module"]
        M_Jobs["Job Explorer & Ingestion Module"]
        M_Career["Career Profile & Resume Module"]
        M_Skills["Skill Normalization & Taxonomy Module"]
        M_Matching["Skill Gap & Matching Engine"]
        M_AI["AI Orchestration & Structured Output Engine"]
    end

    subgraph DataLayer["Data Access & Infrastructure Layer"]
        Repo["Repositories & Query Builders"]
        SupaClient["Supabase Server/Admin Clients (RLS Enforced)"]
        Storage["Supabase Private Storage (Signed URLs)"]
        LLM["LLM Provider Adapter (OpenAI / Gemini Structured Output)"]
    end

    subgraph DB["Persistence Layer (Supabase PostgreSQL)"]
        PG[("PostgreSQL 17 + Row Level Security + Full-Text/Trigram Indexes")]
    end

    UI --> RH
    UI --> SA
    RH --> RL
    SA --> RL
    RL --> M_Market & M_Jobs & M_Career & M_Skills & M_Matching
    M_Jobs & M_Career & M_Matching --> M_AI
    M_Market & M_Jobs & M_Career & M_Skills & M_Matching --> Repo
    M_AI --> LLM
    Repo --> SupaClient
    M_Career --> Storage
    SupaClient --> PG
```

---

## 2. PHÂN TÁCH CÁC TẦNG (LAYER RESPONSIBILITIES)

### 2.1 Presentation Layer (`src/app`, `src/components`)
- **Trách nhiệm:** Hiển thị giao diện, quản lý trạng thái tương tác UI (loading, error, empty states, animations), điều hướng và đồng bộ URL filter params.
- **Quy tắc nghiêm ngặt:** Không chứa truy vấn SQL/Supabase trực tiếp cho các nghiệp vụ phức tạp, không chứa công thức tính điểm Matching hay logic chuẩn hóa lương/kỹ năng trong React Component.

### 2.2 Application Layer (`src/app/api/*`, `src/lib/http/*`)
- **Trách nhiệm:** Tiếp nhận HTTP Request, xác thực phiên người dùng (Authentication), kiểm tra quyền truy cập (Authorization), xác thực dữ liệu đầu vào bằng **Zod Schema**, áp dụng Rate Limiting cho các tác vụ AI/Upload, và chuẩn hóa định dạng JSON trả về.

### 2.3 Business Domain Modules (`src/modules/*`)
Mỗi module đóng gói trọn vẹn logic nghiệp vụ của mình:
- `src/modules/market/`: Tính toán KPI thị trường, kiểm tra cỡ mẫu tối thiểu (`MIN_SALARY_SAMPLE_SIZE = 5` cho thống kê nhóm, `10` cho toàn thị trường), tổng hợp xu hướng theo thời gian/ngành/địa điểm.
- `src/modules/jobs/`: Tìm kiếm, lọc đa chiều, quản lý vòng đời tin tuyển dụng, lưu việc làm (`saved_jobs`).
- `src/modules/ingestion/`: Pipeline đọc CSV/JSON, làm sạch văn bản, chuẩn hóa mức lương, chuẩn hóa địa danh Việt Nam, tính `content_hash` (SHA-256) và phát hiện trùng lặp (Deduplication).
- `src/modules/skills/`: Quản lý từ điển kỹ năng chuẩn (`skills`) và bí danh (`skill_aliases`), thuật toán ánh xạ tên kỹ năng thô sang Canonical Skill ID.
- `src/modules/career/`: Quản lý hồ sơ cá nhân, trích xuất văn bản từ file PDF/DOCX, luồng lưu nháp kết quả AI để người dùng duyệt trước khi ghi vào bảng chính thức.
- `src/modules/matching/`: Công thức chấm điểm Matching Score (0–100) đa trọng số (Required Skills, Preferred Skills, Skill Proficiency 1–5, Experience, Education) và sinh báo cáo giải thích (Explainable Breakdown).
- `src/modules/ai/`: Adapter kết nối LLM (hỗ trợ OpenAI / Google Gemini qua cấu hình môi trường), quản lý Prompt Versioning, chống Prompt Injection, ép kiểu với Zod Structured Outputs, timeout và retry.

### 2.4 Data Access Layer (`src/lib/db/*`, `supabase/migrations/*`)
- Sử dụng Supabase Client với kiểu dữ liệu TypeScript sinh tự động/định nghĩa chặt chẽ và SQL Views/Functions cho các truy vấn thống kê hiệu năng cao.
- Mọi truy vấn dữ liệu cá nhân đều đi qua Supabase Server Client gắn JWT của người dùng để **PostgreSQL Row Level Security (RLS)** kiểm soát ở tầng cơ sở dữ liệu.

---

## 3. CẤU TRÚC THƯ MỤC DỰ ÁN (DIRECTORY STRUCTURE)

```text
job-ai/
├── docs/                           # Toàn bộ tài liệu kiến trúc & nghiệp vụ
├── supabase/
│   ├── migrations/                 # Các file SQL migration có đánh số thứ tự
│   └── seed/                       # Dữ liệu danh mục chuẩn (Ngành, Tỉnh thành, Kỹ năng, Sample Jobs)
├── src/
│   ├── app/                        # Next.js App Router (Pages, Layouts, Route Handlers)
│   │   ├── (auth)/                 # Login, Register
│   │   ├── (app)/                  # Dashboard, Jobs, Market, Career, Skills, Saved Jobs, Settings
│   │   └── api/                    # RESTful Route Handlers (/api/jobs, /api/market, /api/career, /api/matching)
│   ├── components/
│   │   ├── ui/                     # shadcn/ui primitives
│   │   ├── layout/                 # Sidebar, Topbar, PageHeader, DataFreshnessBadge
│   │   ├── charts/                 # Recharts wrappers với Empty/Insufficient Data states
│   │   └── shared/                 # EmptyState, ErrorBoundary, ConfirmDialog, SkillBadge
│   ├── modules/                    # Các Domain Modules độc lập
│   │   ├── ai/                     # LLM Provider Adapter, Prompts, Zod Output Schemas
│   │   ├── career/                 # Profile Service, Resume Text Extractor, Staging Review
│   │   ├── ingestion/              # CSV Parser, Normalizers (Salary, Location, Title), Deduplicator
│   │   ├── jobs/                   # Job Repository, Search & Filter Service, Saved Jobs Service
│   │   ├── market/                 # Market Analytics Service, Sample Size Guardrails
│   │   ├── matching/               # Skill Gap & Explainable Matching Calculator
│   │   └── skills/                 # Canonical Skill Dictionary & Alias Matcher
│   ├── lib/
│   │   ├── supabase/               # Browser, Server, Middleware & Admin Clients
│   │   ├── validation/             # Shared Zod Schemas
│   │   ├── security/               # Rate Limiter, Input Sanitizer, File Validator
│   │   └── utils/                  # Formatters (VND currency, Dates, Percentages)
│   └── types/                      # Global TypeScript Interfaces & Database Types
└── tests/
    ├── unit/                       # Kiểm thử Normalizers, Matching Formula, Deduplication, Zod Schemas
    ├── integration/                # Kiểm thử API Route Handlers & Database Queries
    └── e2e/                        # Kiểm thử luồng người dùng quan trọng
```

---

## 4. KHẢ NĂNG MỞ RỘNG & XỬ LÝ TÁC VỤ NỀN (SCALABILITY & BACKGROUND JOBS)

1. **Tác vụ Import & Chuẩn hóa Dữ liệu:** Được xử lý theo từng lô (`data_import_batches`), ghi nhận chi tiết số lượng bản ghi thành công, bản ghi trùng lặp và bản ghi lỗi.
2. **Tác vụ Phân tích AI (JD Analyzer & Resume Parser):**
   - Lưu kết quả phân tích vào `job_analyses` kèm `content_hash`, `model_name`, `prompt_version`.
   - Nếu JD không thay đổi (`content_hash` trùng khớp và đã có bản phân tích hợp lệ cùng `prompt_version`), hệ thống trả kết quả từ cache database ngay lập tức mà không tốn chi phí gọi lại LLM.
3. **Thống kê Thị trường (Market Analytics):**
   - Kết hợp truy vấn tổng hợp được đánh chỉ mục (Indexed Aggregations) và Database Views/RPC functions trong PostgreSQL để đảm bảo dashboard luôn phản hồi tức thời mà không phải tải toàn bộ bảng về Node.js.
