-- ============================================================================
-- MIGRATION 0004: USER PROFILES, RESUMES, USER SKILLS, MATCHING & ROADMAPS
-- Tables: user_profiles, resumes, resume_skills, user_skills, job_matches, saved_jobs, career_roadmaps, roadmap_items
-- ============================================================================

-- 12. user_profiles (1-to-1 extension of auth.users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  headline TEXT,
  target_role TEXT,
  target_industry_id UUID REFERENCES public.industries(id) ON DELETE SET NULL,
  current_seniority TEXT DEFAULT 'JUNIOR' CHECK (current_seniority IN ('INTERN', 'FRESHER', 'JUNIOR', 'MIDDLE', 'SENIOR', 'LEAD', 'MANAGER', 'DIRECTOR')),
  total_experience_years NUMERIC(4,1) NOT NULL DEFAULT 0,
  highest_education TEXT DEFAULT 'BACHELOR' CHECK (highest_education IN ('NONE', 'HIGH_SCHOOL', 'COLLEGE', 'BACHELOR', 'MASTER', 'PHD')),
  preferred_provinces TEXT[] NOT NULL DEFAULT '{}',
  desired_salary_min_vnd NUMERIC(15,2),
  desired_work_mode TEXT DEFAULT 'ONSITE' CHECK (desired_work_mode IN ('ONSITE', 'HYBRID', 'REMOTE')),
  education_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  experience_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  project_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  certification_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  career_goals TEXT,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  is_profile_confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create user_profiles row whenever a new auth.users row is created
-- Automatically assigns role = 'ADMIN' to truongluc10012004@gmail.com
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    CASE
      WHEN lower(trim(COALESCE(NEW.email, ''))) = 'truongluc10012004@gmail.com' THEN 'ADMIN'
      ELSE 'USER'
    END
  )
  ON CONFLICT (id) DO UPDATE
    SET role = CASE
      WHEN lower(trim(COALESCE(EXCLUDED.email, ''))) = 'truongluc10012004@gmail.com' THEN 'ADMIN'
      ELSE public.user_profiles.role
    END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 13. resumes (Metadata & Review Staging only; files stored in Supabase Storage Private Bucket)
CREATE TABLE IF NOT EXISTS public.resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INT NOT NULL,
  extracted_text_hash TEXT,
  parsed_draft_json JSONB,
  parse_status TEXT NOT NULL DEFAULT 'UPLOADED' CHECK (parse_status IN ('UPLOADED', 'PARSING', 'PENDING_REVIEW', 'CONFIRMED', 'FAILED')),
  model_name TEXT,
  prompt_version TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_created ON public.resumes(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_resumes_updated_at ON public.resumes;
CREATE TRIGGER trg_resumes_updated_at
  BEFORE UPDATE ON public.resumes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. resume_skills
CREATE TABLE IF NOT EXISTS public.resume_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id UUID NOT NULL REFERENCES public.resumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_id UUID REFERENCES public.skills(id) ON DELETE SET NULL,
  raw_skill_name TEXT NOT NULL,
  suggested_proficiency SMALLINT NOT NULL DEFAULT 2 CHECK (suggested_proficiency BETWEEN 1 AND 5),
  evidence_text TEXT,
  is_confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resume_skills_resume ON public.resume_skills(resume_id);
CREATE INDEX IF NOT EXISTS idx_resume_skills_user ON public.resume_skills(user_id);

-- 15. user_skills (Confirmed user skills on 1-5 proficiency scale)
CREATE TABLE IF NOT EXISTS public.user_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  proficiency_level SMALLINT NOT NULL CHECK (proficiency_level BETWEEN 1 AND 5),
  years_of_experience NUMERIC(4,1) NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'RESUME_CONFIRMED', 'ASSESSMENT')),
  is_verified BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, skill_id)
);

CREATE INDEX IF NOT EXISTS idx_user_skills_user ON public.user_skills(user_id);

DROP TRIGGER IF EXISTS trg_user_skills_updated_at ON public.user_skills;
CREATE TRIGGER trg_user_skills_updated_at
  BEFORE UPDATE ON public.user_skills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 16. job_matches (Append-only matching & skill gap analysis history)
CREATE TABLE IF NOT EXISTS public.job_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  overall_score NUMERIC(5,2) NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  skill_match_score NUMERIC(5,2) NOT NULL CHECK (skill_match_score BETWEEN 0 AND 100),
  proficiency_match_score NUMERIC(5,2) NOT NULL CHECK (proficiency_match_score BETWEEN 0 AND 100),
  experience_match_score NUMERIC(5,2) NOT NULL CHECK (experience_match_score BETWEEN 0 AND 100),
  education_match_score NUMERIC(5,2) NOT NULL CHECK (education_match_score BETWEEN 0 AND 100),
  matched_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  proficiency_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation_summary TEXT NOT NULL,
  formula_version TEXT NOT NULL DEFAULT 'v1.0',
  profile_snapshot_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_matches_user_job ON public.job_matches(user_id, job_id, created_at DESC);

-- 17. saved_jobs (Application lifecycle tracking)
CREATE TABLE IF NOT EXISTS public.saved_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  application_status TEXT NOT NULL DEFAULT 'SAVED' CHECK (application_status IN ('SAVED', 'APPLIED', 'INTERVIEW', 'REJECTED', 'OFFER', 'ACCEPTED')),
  notes TEXT,
  latest_match_id UUID REFERENCES public.job_matches(id) ON DELETE SET NULL,
  applied_at TIMESTAMPTZ,
  status_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_jobs_user_status ON public.saved_jobs(user_id, application_status, updated_at DESC);

DROP TRIGGER IF EXISTS trg_saved_jobs_updated_at ON public.saved_jobs;
CREATE TRIGGER trg_saved_jobs_updated_at
  BEFORE UPDATE ON public.saved_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 18. career_roadmaps
CREATE TABLE IF NOT EXISTS public.career_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_job_id UUID REFERENCES public.job_postings(id) ON DELETE SET NULL,
  target_role_title TEXT NOT NULL,
  based_on_match_id UUID REFERENCES public.job_matches(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  timeline_weeks INT NOT NULL DEFAULT 12,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_career_roadmaps_user ON public.career_roadmaps(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_career_roadmaps_updated_at ON public.career_roadmaps;
CREATE TRIGGER trg_career_roadmaps_updated_at
  BEFORE UPDATE ON public.career_roadmaps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. roadmap_items
CREATE TABLE IF NOT EXISTS public.roadmap_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID NOT NULL REFERENCES public.career_roadmaps(id) ON DELETE CASCADE,
  skill_id UUID REFERENCES public.skills(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  learning_objective TEXT NOT NULL,
  target_proficiency SMALLINT CHECK (target_proficiency BETWEEN 1 AND 5),
  priority TEXT NOT NULL DEFAULT 'HIGH' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  estimated_weeks INT NOT NULL DEFAULT 2,
  sort_order INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED')),
  resource_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_items_roadmap ON public.roadmap_items(roadmap_id, sort_order);

DROP TRIGGER IF EXISTS trg_roadmap_items_updated_at ON public.roadmap_items;
CREATE TRIGGER trg_roadmap_items_updated_at
  BEFORE UPDATE ON public.roadmap_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
