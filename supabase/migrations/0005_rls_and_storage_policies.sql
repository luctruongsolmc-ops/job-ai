-- ============================================================================
-- MIGRATION 0005: ROW LEVEL SECURITY (RLS) & PRIVATE STORAGE POLICIES
-- Strict Separation between Public Market Data and Private User Career Data
-- Enforces Anti-Privilege Escalation on user_profiles.role (SEC-02)
-- and Admin-Only Write Policies on Market Catalog tables (SEC-05).
-- ============================================================================

-- Helper function to check if the current user is an ADMIN (exclusively truongluc10012004@gmail.com or role = 'ADMIN')
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND (role = 'ADMIN' OR lower(trim(email)) = 'truongluc10012004@gmail.com')
  )
  OR lower(trim(COALESCE(auth.jwt()->>'email', ''))) = 'truongluc10012004@gmail.com';
$$;

-- Trigger to prevent non-admin users from escalating their own role to 'ADMIN' (SEC-02)
CREATE OR REPLACE FUNCTION public.prevent_role_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_setting('role', true) IS DISTINCT FROM 'service_role' AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Forbidden: Users cannot modify their own privilege role.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.user_profiles;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_privilege_escalation();

-- Enable RLS across all public tables
ALTER TABLE public.industries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_posting_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resume_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_items ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. PUBLIC MARKET & TAXONOMY TABLES (Readable by Everyone, Writable by Admin)
-- ============================================================================

CREATE POLICY "Public read industries" ON public.industries FOR SELECT USING (true);
CREATE POLICY "Admin write industries" ON public.industries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read job_categories" ON public.job_categories FOR SELECT USING (true);
CREATE POLICY "Admin write job_categories" ON public.job_categories FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read skills" ON public.skills FOR SELECT USING (true);
CREATE POLICY "Admin insert skills" ON public.skills FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admin update skills" ON public.skills FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read skill_aliases" ON public.skill_aliases FOR SELECT USING (true);
CREATE POLICY "Admin insert skill_aliases" ON public.skill_aliases FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Public read job_sources" ON public.job_sources FOR SELECT USING (true);
CREATE POLICY "Admin write job_sources" ON public.job_sources FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read data_import_batches" ON public.data_import_batches FOR SELECT USING (true);
CREATE POLICY "Admin insert data_import_batches" ON public.data_import_batches FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR auth.uid() = imported_by);
CREATE POLICY "Admin update data_import_batches" ON public.data_import_batches FOR UPDATE TO authenticated USING (public.is_admin() OR auth.uid() = imported_by);

CREATE POLICY "Public read companies" ON public.companies FOR SELECT USING (true);
CREATE POLICY "Admin insert companies" ON public.companies FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admin update companies" ON public.companies FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read active job_postings" ON public.job_postings FOR SELECT USING (deleted_at IS NULL);
CREATE POLICY "Admin insert job_postings" ON public.job_postings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admin update job_postings" ON public.job_postings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read job_skills" ON public.job_skills FOR SELECT USING (true);
CREATE POLICY "Admin write job_skills" ON public.job_skills FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read job_posting_history" ON public.job_posting_history FOR SELECT USING (true);
CREATE POLICY "Admin insert job_posting_history" ON public.job_posting_history FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Public read job_analyses" ON public.job_analyses FOR SELECT USING (true);
CREATE POLICY "Authenticated insert job_analyses" ON public.job_analyses FOR INSERT TO authenticated WITH CHECK (true);

-- ============================================================================
-- 2. PRIVATE USER TABLES (Strict Owner-Only Isolation: auth.uid() = user_id)
-- ============================================================================

-- user_profiles (Role column locked against self-escalation)
CREATE POLICY "Users read own profile" ON public.user_profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.user_profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id AND role = 'USER');
CREATE POLICY "Users update own profile" ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND (role = 'USER' OR public.is_admin()));
CREATE POLICY "Users delete own profile" ON public.user_profiles
  FOR DELETE TO authenticated USING (auth.uid() = id);

-- resumes
CREATE POLICY "Users read own resumes" ON public.resumes
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own resumes" ON public.resumes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own resumes" ON public.resumes
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own resumes" ON public.resumes
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- resume_skills
CREATE POLICY "Users read own resume_skills" ON public.resume_skills
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own resume_skills" ON public.resume_skills
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own resume_skills" ON public.resume_skills
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own resume_skills" ON public.resume_skills
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- user_skills
CREATE POLICY "Users read own user_skills" ON public.user_skills
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own user_skills" ON public.user_skills
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own user_skills" ON public.user_skills
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own user_skills" ON public.user_skills
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- job_matches
CREATE POLICY "Users read own job_matches" ON public.job_matches
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own job_matches" ON public.job_matches
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own job_matches" ON public.job_matches
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- saved_jobs
CREATE POLICY "Users read own saved_jobs" ON public.saved_jobs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own saved_jobs" ON public.saved_jobs
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own saved_jobs" ON public.saved_jobs
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own saved_jobs" ON public.saved_jobs
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- career_roadmaps
CREATE POLICY "Users read own career_roadmaps" ON public.career_roadmaps
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own career_roadmaps" ON public.career_roadmaps
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own career_roadmaps" ON public.career_roadmaps
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own career_roadmaps" ON public.career_roadmaps
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- roadmap_items (owned via parent career_roadmaps)
CREATE POLICY "Users manage own roadmap_items" ON public.roadmap_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.career_roadmaps r
      WHERE r.id = roadmap_items.roadmap_id AND r.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.career_roadmaps r
      WHERE r.id = roadmap_items.roadmap_id AND r.user_id = auth.uid()
    )
  );

-- ============================================================================
-- 3. SUPABASE PRIVATE STORAGE BUCKET FOR RESUMES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resumes',
  'resumes',
  false,
  5242880,
  ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users upload own resume files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users read own resume files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users delete own resume files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);
