# DATABASE SCHEMA & MIGRATION PLAN — JOBINTEL AI

**Database Engine:** PostgreSQL 17 (Supabase)  
**Primary Keys:** `UUID` (`gen_random_uuid()`)  
**Timestamps:** `TIMESTAMPTZ` (`created_at`, `updated_at`)  
**Security:** Row Level Security (RLS) kích hoạt trên toàn bộ 20 bảng.

---

## 1. SƠ ĐỒ QUAN HỆ THỰC THỂ (ENTITY RELATIONSHIP DIAGRAM)

```mermaid
erDiagram
    USERS ||--o| USER_PROFILES : "has"
    USERS ||--o{ RESUMES : "uploads"
    USERS ||--o{ USER_SKILLS : "possesses"
    USERS ||--o{ SAVED_JOBS : "tracks"
    USERS ||--o{ JOB_MATCHES : "evaluates"
    USERS ||--o{ CAREER_ROADMAPS : "plans"

    COMPANIES ||--o{ JOB_POSTINGS : "publishes"
    JOB_SOURCES ||--o{ JOB_POSTINGS : "provides"
    INDUSTRIES ||--o{ JOB_POSTINGS : "categorizes"
    JOB_CATEGORIES ||--o{ JOB_POSTINGS : "classifies"
    DATA_IMPORT_BATCHES ||--o{ JOB_POSTINGS : "ingests"

    JOB_POSTINGS ||--o{ JOB_SKILLS : "requires"
    JOB_POSTINGS ||--o{ JOB_ANALYSES : "analyzed_by"
    JOB_POSTINGS ||--o{ JOB_POSTING_HISTORY : "versions"
    JOB_POSTINGS ||--o{ SAVED_JOBS : "bookmarked_in"
    JOB_POSTINGS ||--o{ JOB_MATCHES : "matched_against"

    SKILLS ||--o{ SKILL_ALIASES : "mapped_via"
    SKILLS ||--o{ JOB_SKILLS : "referenced_in"
    SKILLS ||--o{ USER_SKILLS : "assessed_in"
    SKILLS ||--o{ RESUME_SKILLS : "extracted_in"

    RESUMES ||--o{ RESUME_SKILLS : "contains"
    CAREER_ROADMAPS ||--o{ ROADMAP_ITEMS : "includes"
```

---

## 2. CHI TIẾT 20 BẢNG CỐT LÕI (CORE TABLES SPECIFICATION)

### Nhóm 1: Danh mục & Nguồn dữ liệu (Taxonomies & Data Lineage)

#### 1. `industries` (Ngành nghề)
- `id` (UUID, PK)
- `slug` (TEXT, UNIQUE, NOT NULL) — vd: `information-technology`, `banking-finance`
- `name_vi` (TEXT, NOT NULL) — vd: `Công nghệ thông tin`
- `name_en` (TEXT, NOT NULL) — vd: `Information Technology`
- `description` (TEXT)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 2. `job_categories` (Nhóm công việc chuyên môn)
- `id` (UUID, PK)
- `industry_id` (UUID, FK -> `industries.id` ON DELETE SET NULL)
- `slug` (TEXT, UNIQUE, NOT NULL) — vd: `software-engineering`, `data-analytics`
- `name_vi` (TEXT, NOT NULL)
- `name_en` (TEXT, NOT NULL)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 3. `skills` (Từ điển Kỹ năng Chuẩn — Canonical Skills)
- `id` (UUID, PK)
- `canonical_name` (TEXT, UNIQUE, NOT NULL) — vd: `TypeScript`, `PostgreSQL`, `Project Management`
- `slug` (TEXT, UNIQUE, NOT NULL)
- `category` (TEXT, NOT NULL) — `TECHNICAL` | `SOFT_SKILL` | `TOOL` | `LANGUAGE` | `DOMAIN` | `CERTIFICATION`
- `description` (TEXT)
- `is_verified` (BOOLEAN, DEFAULT true)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 4. `skill_aliases` (Bí danh Kỹ năng để Chuẩn hóa)
- `id` (UUID, PK)
- `skill_id` (UUID, FK -> `skills.id` ON DELETE CASCADE, NOT NULL)
- `alias_name` (TEXT, NOT NULL) — vd: `ts`, `typescript.js`, `postgres`, `pg`
- `normalized_alias` (TEXT, UNIQUE, NOT NULL) — lowercase, trimmed để tra cứu O(1)
- `created_at` (TIMESTAMPTZ)

#### 5. `job_sources` (Nguồn thu thập dữ liệu)
- `id` (UUID, PK)
- `code` (TEXT, UNIQUE, NOT NULL) — vd: `CSV_IMPORT`, `MANUAL_ENTRY`, `PARTNER_API`, `USER_UPLOAD`, `SAMPLE_SEED`
- `name` (TEXT, NOT NULL)
- `source_type` (TEXT, NOT NULL) — `CSV` | `API` | `CAREER_PAGE` | `USER_SUBMITTED` | `SEED`
- `base_url` (TEXT)
- `is_trusted` (BOOLEAN, DEFAULT false)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 6. `data_import_batches` (Lô nhập dữ liệu & Kiểm soát chất lượng)
- `id` (UUID, PK)
- `source_id` (UUID, FK -> `job_sources.id`, NOT NULL)
- `imported_by` (UUID, FK -> `auth.users.id` ON DELETE SET NULL)
- `file_name` (TEXT)
- `data_tier` (TEXT, NOT NULL) — `RAW` | `CLEANED` | `ENRICHED` | `VERIFIED` | `SAMPLE`
- `total_rows` (INT, DEFAULT 0)
- `inserted_rows` (INT, DEFAULT 0)
- `duplicate_rows` (INT, DEFAULT 0)
- `failed_rows` (INT, DEFAULT 0)
- `error_log` (JSONB, DEFAULT '[]')
- `status` (TEXT, NOT NULL) — `PROCESSING` | `COMPLETED` | `FAILED`
- `started_at`, `completed_at`, `created_at` (TIMESTAMPTZ)

---

### Nhóm 2: Doanh nghiệp & Tin tuyển dụng (Companies & Job Postings)

#### 7. `companies` (Doanh nghiệp)
- `id` (UUID, PK)
- `name` (TEXT, NOT NULL)
- `normalized_name` (TEXT, UNIQUE, NOT NULL)
- `slug` (TEXT, UNIQUE, NOT NULL)
- `industry_id` (UUID, FK -> `industries.id` ON DELETE SET NULL)
- `company_size` (TEXT) — `1-50` | `51-200` | `201-500` | `501-1000` | `1000+` | `UNKNOWN`
- `website_url` (TEXT)
- `logo_url` (TEXT)
- `headquarters_province` (TEXT)
- `description` (TEXT)
- `is_verified` (BOOLEAN, DEFAULT false)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 8. `job_postings` (Tin tuyển dụng cốt lõi)
- `id` (UUID, PK)
- `external_id` (TEXT) — ID từ nguồn gốc (nếu có)
- `source_id` (UUID, FK -> `job_sources.id`, NOT NULL)
- `batch_id` (UUID, FK -> `data_import_batches.id` ON DELETE SET NULL)
- `company_id` (UUID, FK -> `companies.id` ON DELETE RESTRICT, NOT NULL)
- `industry_id` (UUID, FK -> `industries.id` ON DELETE SET NULL)
- `category_id` (UUID, FK -> `job_categories.id` ON DELETE SET NULL)
- `original_title` (TEXT, NOT NULL)
- `normalized_title` (TEXT, NOT NULL)
- `seniority_level` (TEXT) — `INTERN` | `FRESHER` | `JUNIOR` | `MIDDLE` | `SENIOR` | `LEAD` | `MANAGER` | `DIRECTOR` | `UNSPECIFIED`
- `original_description` (TEXT, NOT NULL)
- `requirements_text` (TEXT)
- `benefits_text` (TEXT)
- `location_raw` (TEXT)
- `province_code` (TEXT, NOT NULL, DEFAULT 'UNKNOWN') — Mã tỉnh thành chuẩn (vd: `SG` - TP.HCM, `HN` - Hà Nội, `DN` - Đà Nẵng, `REMOTE`)
- `province_name` (TEXT, NOT NULL, DEFAULT 'Chưa xác định')
- `work_mode` (TEXT, DEFAULT 'ONSITE') — `ONSITE` | `HYBRID` | `REMOTE`
- `salary_raw` (TEXT)
- `salary_min` (NUMERIC(15,2)) — Giá trị nguyên bản theo `currency`
- `salary_max` (NUMERIC(15,2))
- `currency` (TEXT, DEFAULT 'VND') — `VND` | `USD`
- `salary_period` (TEXT, DEFAULT 'MONTHLY') — `MONTHLY` | `ANNUAL` | `HOURLY`
- `salary_type` (TEXT, DEFAULT 'GROSS') — `GROSS` | `NET` | `UNKNOWN`
- `compensation_type` (TEXT, DEFAULT 'FIXED') — `FIXED` | `TOTAL_COMPENSATION`
- `salary_min_vnd_monthly` (NUMERIC(15,2)) — Chỉ quy đổi khi cùng hệ quy chiếu chuẩn để phục vụ filter/analytics
- `salary_max_vnd_monthly` (NUMERIC(15,2))
- `is_salary_disclosed` (BOOLEAN, DEFAULT false)
- `experience_min_years` (NUMERIC(4,1))
- `experience_max_years` (NUMERIC(4,1))
- `education_level` (TEXT) — `NONE` | `HIGH_SCHOOL` | `COLLEGE` | `BACHELOR` | `MASTER` | `PHD` | `UNSPECIFIED`
- `employment_type` (TEXT, DEFAULT 'FULL_TIME') — `FULL_TIME` | `PART_TIME` | `CONTRACT` | `INTERNSHIP` | `FREELANCE`
- `posted_date` (TIMESTAMPTZ)
- `expiration_date` (TIMESTAMPTZ)
- `first_seen_date` (TIMESTAMPTZ, NOT NULL, DEFAULT now())
- `last_seen_date` (TIMESTAMPTZ, NOT NULL, DEFAULT now())
- `original_url` (TEXT)
- `content_hash` (TEXT, NOT NULL) — SHA-256 hash của `(normalized_company + normalized_title + province_code + normalized_description_excerpt)`
- `dedup_signature` (TEXT, NOT NULL) — Chữ ký chống trùng
- `data_tier` (TEXT, NOT NULL, DEFAULT 'RAW') — `RAW` | `CLEANED` | `ENRICHED` | `VERIFIED` | `SAMPLE`
- `verification_status` (TEXT, NOT NULL, DEFAULT 'UNVERIFIED') — `UNVERIFIED` | `VERIFIED` | `FLAGGED`
- `status` (TEXT, NOT NULL, DEFAULT 'ACTIVE') — `ACTIVE` | `EXPIRED` | `CLOSED` | `ARCHIVED`
- `deleted_at` (TIMESTAMPTZ)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 9. `job_skills` (Kỹ năng yêu cầu của Tin tuyển dụng)
- `id` (UUID, PK)
- `job_id` (UUID, FK -> `job_postings.id` ON DELETE CASCADE, NOT NULL)
- `skill_id` (UUID, FK -> `skills.id` ON DELETE CASCADE, NOT NULL)
- `requirement_type` (TEXT, NOT NULL, DEFAULT 'REQUIRED') — `REQUIRED` | `PREFERRED`
- `required_proficiency` (SMALLINT, CHECK 1..5, DEFAULT 3)
- `extraction_source` (TEXT, NOT NULL, DEFAULT 'RULE_BASED') — `EXTRACTED` (có mặt trực tiếp) | `INFERRED` (AI suy luận có căn cứ) | `MANUAL`
- `evidence_text` (TEXT) — Đoạn trích dẫn từ JD chứng minh kỹ năng này
- `created_at` (TIMESTAMPTZ)
- *Unique Constraint:* `(job_id, skill_id)`

#### 10. `job_posting_history` (Lịch sử thay đổi Tin tuyển dụng)
- `id` (UUID, PK)
- `job_id` (UUID, FK -> `job_postings.id` ON DELETE CASCADE, NOT NULL)
- `snapshot_data` (JSONB, NOT NULL)
- `change_reason` (TEXT) — `RE_IMPORT` | `STATUS_CHANGE` | `SALARY_UPDATE` | `AI_ENRICHMENT`
- `recorded_at` (TIMESTAMPTZ, DEFAULT now())

#### 11. `job_analyses` (Kết quả AI Phân tích JD)
- `id` (UUID, PK)
- `job_id` (UUID, FK -> `job_postings.id` ON DELETE CASCADE, NOT NULL)
- `model_name` (TEXT, NOT NULL)
- `prompt_version` (TEXT, NOT NULL)
- `content_hash` (TEXT, NOT NULL)
- `extracted_data` (JSONB, NOT NULL) — Dữ liệu trích xuất có bằng chứng trực tiếp trong JD
- `inferred_data` (JSONB, NOT NULL) — Dữ liệu AI suy luận/chuẩn hóa
- `confidence_score` (NUMERIC(4,3), CHECK 0..1)
- `status` (TEXT, NOT NULL) — `COMPLETED` | `FAILED` | `PARTIAL`
- `error_message` (TEXT)
- `token_usage` (JSONB)
- `created_at` (TIMESTAMPTZ, DEFAULT now())

---

### Nhóm 3: Hồ sơ Người dùng & Sự nghiệp (Users, Career Profile & Resumes)

#### 12. `users` / `user_profiles` (Hồ sơ Người dùng liên kết `auth.users`)
*Lưu ý: Bảng `auth.users` do Supabase Auth quản lý; bảng `public.user_profiles` mở rộng thông tin nghề nghiệp với quan hệ 1-1.*
- `id` (UUID, PK, FK -> `auth.users.id` ON DELETE CASCADE)
- `email` (TEXT, NOT NULL)
- `full_name` (TEXT)
- `headline` (TEXT)
- `target_role` (TEXT)
- `target_industry_id` (UUID, FK -> `industries.id` ON DELETE SET NULL)
- `current_seniority` (TEXT) — `INTERN` | `FRESHER` | `JUNIOR` | `MIDDLE` | `SENIOR` | `LEAD` | `MANAGER`
- `total_experience_years` (NUMERIC(4,1), DEFAULT 0)
- `highest_education` (TEXT) — `HIGH_SCHOOL` | `COLLEGE` | `BACHELOR` | `MASTER` | `PHD`
- `preferred_provinces` (TEXT[], DEFAULT '{}')
- `desired_salary_min_vnd` (NUMERIC(15,2))
- `desired_work_mode` (TEXT)
- `education_entries` (JSONB, DEFAULT '[]') — Mảng cấu trúc trường, chuyên ngành, bằng cấp, năm tốt nghiệp
- `experience_entries` (JSONB, DEFAULT '[]') — Mảng cấu trúc công ty, vị trí, thời gian, mô tả thành tựu
- `project_entries` (JSONB, DEFAULT '[]') — Mảng cấu trúc dự án, vai trò, công nghệ, link
- `certification_entries` (JSONB, DEFAULT '[]') — Mảng cấu trúc tên chứng chỉ, tổ chức cấp, năm
- `career_goals` (TEXT)
- `role` (TEXT, DEFAULT 'USER') — `USER` | `ADMIN`
- `is_profile_confirmed` (BOOLEAN, DEFAULT false)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 13. `resumes` (Quản lý File CV & Kết quả Bóc tách)
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `file_name` (TEXT, NOT NULL)
- `storage_path` (TEXT, NOT NULL) — Đường dẫn trong Supabase Storage Private Bucket (`resumes/{user_id}/{uuid}.pdf`), tuyệt đối không lưu binary file trong DB
- `mime_type` (TEXT, NOT NULL)
- `file_size_bytes` (INT, NOT NULL)
- `extracted_text_hash` (TEXT)
- `parsed_draft_json` (JSONB) — Kết quả AI bóc tách đang chờ người dùng kiểm tra (Review Staging)
- `parse_status` (TEXT, NOT NULL, DEFAULT 'UPLOADED') — `UPLOADED` | `PARSING` | `PENDING_REVIEW` | `CONFIRMED` | `FAILED`
- `model_name` (TEXT)
- `prompt_version` (TEXT)
- `is_active` (BOOLEAN, DEFAULT true)
- `confirmed_at` (TIMESTAMPTZ)
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 14. `resume_skills` (Kỹ năng trích xuất từ từng CV)
- `id` (UUID, PK)
- `resume_id` (UUID, FK -> `resumes.id` ON DELETE CASCADE, NOT NULL)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `skill_id` (UUID, FK -> `skills.id` ON DELETE SET NULL)
- `raw_skill_name` (TEXT, NOT NULL)
- `suggested_proficiency` (SMALLINT, CHECK 1..5, DEFAULT 2)
- `evidence_text` (TEXT)
- `is_confirmed` (BOOLEAN, DEFAULT false)
- `created_at` (TIMESTAMPTZ)

#### 15. `user_skills` (Kỹ năng Chính thức đã Xác nhận của Người dùng)
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `skill_id` (UUID, FK -> `skills.id` ON DELETE CASCADE, NOT NULL)
- `proficiency_level` (SMALLINT, NOT NULL, CHECK 1..5) — `1: Beginner`, `2: Basic`, `3: Intermediate`, `4: Advanced`, `5: Expert`
- `years_of_experience` (NUMERIC(4,1), DEFAULT 0)
- `source` (TEXT, DEFAULT 'MANUAL') — `MANUAL` | `RESUME_CONFIRMED` | `ASSESSMENT`
- `is_verified` (BOOLEAN, DEFAULT true)
- `created_at`, `updated_at` (TIMESTAMPTZ)
- *Unique Constraint:* `(user_id, skill_id)`

---

### Nhóm 4: Matching, Lưu việc làm & Lộ trình (Matching, Saved Jobs & Roadmaps)

#### 16. `job_matches` (Lịch sử Đối chiếu & Phân tích Khoảng cách Kỹ năng — Append-Only)
*Lưu ý: Không bao giờ ghi đè (overwrite) kết quả cũ để bảo toàn lịch sử phân tích.*
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `job_id` (UUID, FK -> `job_postings.id` ON DELETE CASCADE, NOT NULL)
- `overall_score` (NUMERIC(5,2), NOT NULL, CHECK 0..100)
- `skill_match_score` (NUMERIC(5,2), NOT NULL)
- `proficiency_match_score` (NUMERIC(5,2), NOT NULL)
- `experience_match_score` (NUMERIC(5,2), NOT NULL)
- `education_match_score` (NUMERIC(5,2), NOT NULL)
- `matched_skills` (JSONB, NOT NULL, DEFAULT '[]')
- `missing_skills` (JSONB, NOT NULL, DEFAULT '[]')
- `proficiency_gaps` (JSONB, NOT NULL, DEFAULT '[]')
- `strengths` (JSONB, NOT NULL, DEFAULT '[]')
- `weaknesses` (JSONB, NOT NULL, DEFAULT '[]')
- `recommendations` (JSONB, NOT NULL, DEFAULT '[]')
- `explanation_summary` (TEXT, NOT NULL)
- `formula_version` (TEXT, NOT NULL, DEFAULT 'v1.0')
- `profile_snapshot_hash` (TEXT)
- `created_at` (TIMESTAMPTZ, DEFAULT now())

#### 17. `saved_jobs` (Quản lý Việc làm đã lưu & Trạng thái Ứng tuyển)
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `job_id` (UUID, FK -> `job_postings.id` ON DELETE CASCADE, NOT NULL)
- `application_status` (TEXT, NOT NULL, DEFAULT 'SAVED') — `SAVED` | `APPLIED` | `INTERVIEW` | `REJECTED` | `OFFER` | `ACCEPTED`
- `notes` (TEXT)
- `latest_match_id` (UUID, FK -> `job_matches.id` ON DELETE SET NULL)
- `applied_at` (TIMESTAMPTZ)
- `status_updated_at` (TIMESTAMPTZ, DEFAULT now())
- `created_at`, `updated_at` (TIMESTAMPTZ)
- *Unique Constraint:* `(user_id, job_id)`

#### 18. `career_roadmaps` (Lộ trình Phát triển Nghề nghiệp)
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `auth.users.id` ON DELETE CASCADE, NOT NULL)
- `target_job_id` (UUID, FK -> `job_postings.id` ON DELETE SET NULL)
- `target_role_title` (TEXT, NOT NULL)
- `based_on_match_id` (UUID, FK -> `job_matches.id` ON DELETE SET NULL)
- `title` (TEXT, NOT NULL)
- `timeline_weeks` (INT, DEFAULT 12)
- `status` (TEXT, DEFAULT 'ACTIVE') — `DRAFT` | `ACTIVE` | `COMPLETED` | `ARCHIVED`
- `created_at`, `updated_at` (TIMESTAMPTZ)

#### 19. `roadmap_items` (Các mục tiêu học tập trong Lộ trình)
- `id` (UUID, PK)
- `roadmap_id` (UUID, FK -> `career_roadmaps.id` ON DELETE CASCADE, NOT NULL)
- `skill_id` (UUID, FK -> `skills.id` ON DELETE SET NULL)
- `title` (TEXT, NOT NULL)
- `learning_objective` (TEXT, NOT NULL)
- `target_proficiency` (SMALLINT, CHECK 1..5)
- `priority` (TEXT, NOT NULL, DEFAULT 'HIGH') — `CRITICAL` | `HIGH` | `MEDIUM` | `LOW`
- `estimated_weeks` (INT, DEFAULT 2)
- `sort_order` (INT, DEFAULT 0)
- `status` (TEXT, NOT NULL, DEFAULT 'PENDING') — `PENDING` | `IN_PROGRESS` | `COMPLETED`
- `resource_links` (JSONB, DEFAULT '[]')
- `user_notes` (TEXT)
- `created_at`, `updated_at` (TIMESTAMPTZ)

---

## 3. CHIẾN LƯỢC CHỈ MỤC (INDEXING STRATEGY)

1. **Tìm kiếm & Lọc Tin tuyển dụng (`job_postings`):**
   - `idx_job_postings_status_posted`: `(status, posted_date DESC)` WHERE `deleted_at IS NULL`
   - `idx_job_postings_industry_category`: `(industry_id, category_id)`
   - `idx_job_postings_province`: `(province_code)`
   - `idx_job_postings_seniority_employment`: `(seniority_level, employment_type)`
   - `idx_job_postings_salary_vnd`: `(salary_min_vnd_monthly, salary_max_vnd_monthly)` WHERE `is_salary_disclosed = true`
   - `idx_job_postings_content_hash`: `(content_hash)`
   - `idx_job_postings_dedup_signature`: `(dedup_signature)`
   - `idx_job_postings_data_tier`: `(data_tier)`
2. **Tra cứu Kỹ năng Chuẩn hóa (`skill_aliases`, `job_skills`):**
   - `idx_skill_aliases_normalized`: UNIQUE `(normalized_alias)`
   - `idx_job_skills_skill_id`: `(skill_id, requirement_type)`
3. **Truy vấn Dữ liệu Cá nhân (`user_skills`, `saved_jobs`, `job_matches`):**
   - `idx_user_skills_user`: `(user_id)`
   - `idx_saved_jobs_user_status`: `(user_id, application_status, updated_at DESC)`
   - `idx_job_matches_user_job`: `(user_id, job_id, created_at DESC)`

---

## 4. CHÍNH SÁCH ROW LEVEL SECURITY (RLS POLICIES)

| Nhóm bảng | Quyền `SELECT` | Quyền `INSERT / UPDATE / DELETE` |
| :--- | :--- | :--- |
| **Public Reference & Market Data** (`industries`, `job_categories`, `skills`, `skill_aliases`, `companies`, `job_sources`, `job_postings`, `job_skills`, `job_analyses`) | Cho phép `anon` và `authenticated` đọc các bản ghi đang hoạt động (`deleted_at IS NULL`). | Chỉ cho phép `service_role` hoặc user có `role = 'ADMIN'` trong `user_profiles`. |
| **Private User Data** (`user_profiles`, `resumes`, `resume_skills`, `user_skills`, `job_matches`, `saved_jobs`, `career_roadmaps`, `roadmap_items`) | **Strict Owner Only:** `auth.uid() = user_id` (hoặc `auth.uid() = id` với `user_profiles`). | **Strict Owner Only:** `auth.uid() = user_id`. Không user nào đọc hoặc sửa được dữ liệu của user khác. |
| **Admin / Ingestion Logs** (`data_import_batches`, `job_posting_history`) | Cho phép `authenticated` xem thông tin độ tươi dữ liệu; chi tiết lỗi chỉ dành cho `ADMIN`. | Chỉ `service_role` hoặc `ADMIN`. |

---

## 5. KẾ HOẠCH MIGRATION (MIGRATION PLAN)

1. `0001_extensions_and_enums.sql`: Kích hoạt `pgcrypto`, `pg_trgm`, tạo hàm trigger `set_updated_at()`.
2. `0002_core_taxonomies.sql`: Tạo `industries`, `job_categories`, `skills`, `skill_aliases`, `job_sources`, `data_import_batches`.
3. `0003_companies_and_jobs.sql`: Tạo `companies`, `job_postings`, `job_skills`, `job_posting_history`, `job_analyses` cùng hệ thống Indexes.
4. `0004_user_career_and_matching.sql`: Tạo `user_profiles` (kèm trigger tự động khởi tạo khi có `auth.users` mới), `resumes`, `resume_skills`, `user_skills`, `job_matches`, `saved_jobs`, `career_roadmaps`, `roadmap_items`.
5. `0005_rls_and_storage_policies.sql`: Thiết lập toàn bộ chính sách RLS cho 20 bảng và cấu hình Private Bucket `resumes` trên Supabase Storage.
6. `0006_analytics_views_and_seed.sql`: Tạo SQL Helper Functions cho Market Overview Dashboard và nạp dữ liệu danh mục chuẩn (Ngành nghề, 63 Tỉnh thành, Từ điển Kỹ năng cốt lõi, và lô dữ liệu mẫu được gắn cờ `data_tier = 'SAMPLE'`).
