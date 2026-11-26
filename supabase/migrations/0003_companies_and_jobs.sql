-- ============================================================================
-- MIGRATION 0003: COMPANIES, JOB POSTINGS, JOB SKILLS, HISTORY & ANALYSES
-- Tables: companies, job_postings, job_skills, job_posting_history, job_analyses
-- ============================================================================

-- 7. companies
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  industry_id UUID REFERENCES public.industries(id) ON DELETE SET NULL,
  company_size TEXT DEFAULT 'UNKNOWN' CHECK (company_size IN ('1-50', '51-200', '201-500', '501-1000', '1000+', 'UNKNOWN')),
  website_url TEXT,
  logo_url TEXT,
  headquarters_province TEXT,
  description TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_companies_industry ON public.companies(industry_id);

DROP TRIGGER IF EXISTS trg_companies_updated_at ON public.companies;
CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. job_postings
CREATE TABLE IF NOT EXISTS public.job_postings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT,
  source_id UUID NOT NULL REFERENCES public.job_sources(id) ON DELETE RESTRICT,
  batch_id UUID REFERENCES public.data_import_batches(id) ON DELETE SET NULL,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  industry_id UUID REFERENCES public.industries(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.job_categories(id) ON DELETE SET NULL,
  original_title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  seniority_level TEXT NOT NULL DEFAULT 'UNSPECIFIED' CHECK (seniority_level IN ('INTERN', 'FRESHER', 'JUNIOR', 'MIDDLE', 'SENIOR', 'LEAD', 'MANAGER', 'DIRECTOR', 'UNSPECIFIED')),
  original_description TEXT NOT NULL,
  requirements_text TEXT,
  benefits_text TEXT,
  location_raw TEXT,
  province_code TEXT NOT NULL DEFAULT 'UNKNOWN',
  province_name TEXT NOT NULL DEFAULT 'Chưa xác định',
  work_mode TEXT NOT NULL DEFAULT 'ONSITE' CHECK (work_mode IN ('ONSITE', 'HYBRID', 'REMOTE')),
  salary_raw TEXT,
  salary_min NUMERIC(15,2),
  salary_max NUMERIC(15,2),
  currency TEXT NOT NULL DEFAULT 'VND' CHECK (currency IN ('VND', 'USD')),
  salary_period TEXT NOT NULL DEFAULT 'MONTHLY' CHECK (salary_period IN ('MONTHLY', 'ANNUAL', 'HOURLY')),
  salary_type TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (salary_type IN ('GROSS', 'NET', 'UNKNOWN')),
  compensation_type TEXT NOT NULL DEFAULT 'FIXED' CHECK (compensation_type IN ('FIXED', 'TOTAL_COMPENSATION')),
  salary_min_vnd_monthly NUMERIC(15,2),
  salary_max_vnd_monthly NUMERIC(15,2),
  is_salary_disclosed BOOLEAN NOT NULL DEFAULT false,
  experience_min_years NUMERIC(4,1),
  experience_max_years NUMERIC(4,1),
  education_level TEXT NOT NULL DEFAULT 'UNSPECIFIED' CHECK (education_level IN ('NONE', 'HIGH_SCHOOL', 'COLLEGE', 'BACHELOR', 'MASTER', 'PHD', 'UNSPECIFIED')),
  employment_type TEXT NOT NULL DEFAULT 'FULL_TIME' CHECK (employment_type IN ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'FREELANCE')),
  posted_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  expiration_date TIMESTAMPTZ,
  first_seen_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  original_url TEXT,
  content_hash TEXT NOT NULL,
  dedup_signature TEXT NOT NULL,
  data_tier TEXT NOT NULL DEFAULT 'RAW' CHECK (data_tier IN ('RAW', 'CLEANED', 'ENRICHED', 'VERIFIED', 'SAMPLE')),
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED', 'FLAGGED')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CLOSED', 'ARCHIVED')),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_postings_status_posted ON public.job_postings(status, posted_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_job_postings_industry_category ON public.job_postings(industry_id, category_id);
CREATE INDEX IF NOT EXISTS idx_job_postings_company ON public.job_postings(company_id);
CREATE INDEX IF NOT EXISTS idx_job_postings_province ON public.job_postings(province_code);
CREATE INDEX IF NOT EXISTS idx_job_postings_seniority_employment ON public.job_postings(seniority_level, employment_type);
CREATE INDEX IF NOT EXISTS idx_job_postings_salary_vnd ON public.job_postings(salary_min_vnd_monthly, salary_max_vnd_monthly) WHERE is_salary_disclosed = true;
CREATE INDEX IF NOT EXISTS idx_job_postings_content_hash ON public.job_postings(content_hash);
CREATE INDEX IF NOT EXISTS idx_job_postings_dedup_signature ON public.job_postings(dedup_signature);
CREATE INDEX IF NOT EXISTS idx_job_postings_data_tier ON public.job_postings(data_tier);

DROP TRIGGER IF EXISTS trg_job_postings_updated_at ON public.job_postings;
CREATE TRIGGER trg_job_postings_updated_at
  BEFORE UPDATE ON public.job_postings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. job_skills
CREATE TABLE IF NOT EXISTS public.job_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  requirement_type TEXT NOT NULL DEFAULT 'REQUIRED' CHECK (requirement_type IN ('REQUIRED', 'PREFERRED')),
  required_proficiency SMALLINT NOT NULL DEFAULT 3 CHECK (required_proficiency BETWEEN 1 AND 5),
  extraction_source TEXT NOT NULL DEFAULT 'EXTRACTED' CHECK (extraction_source IN ('EXTRACTED', 'INFERRED', 'MANUAL')),
  evidence_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, skill_id)
);

CREATE INDEX IF NOT EXISTS idx_job_skills_skill_id ON public.job_skills(skill_id, requirement_type);
CREATE INDEX IF NOT EXISTS idx_job_skills_job_id ON public.job_skills(job_id);

-- 10. job_posting_history
CREATE TABLE IF NOT EXISTS public.job_posting_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  snapshot_data JSONB NOT NULL,
  change_reason TEXT NOT NULL DEFAULT 'RE_IMPORT' CHECK (change_reason IN ('RE_IMPORT', 'STATUS_CHANGE', 'SALARY_UPDATE', 'AI_ENRICHMENT')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_posting_history_job ON public.job_posting_history(job_id, recorded_at DESC);

-- 11. job_analyses
CREATE TABLE IF NOT EXISTS public.job_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  model_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  inferred_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_score NUMERIC(4,3) CHECK (confidence_score BETWEEN 0 AND 1),
  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'FAILED', 'PARTIAL')),
  error_message TEXT,
  token_usage JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_analyses_job_hash ON public.job_analyses(job_id, content_hash, prompt_version);
