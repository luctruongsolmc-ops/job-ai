// ============================================================================
// JOBINTEL AI — STRICT DATABASE & DOMAIN TYPES
// Mirrors all 20 PostgreSQL tables in supabase/migrations/0001..0005
// ============================================================================

export type DataTier = 'RAW' | 'CLEANED' | 'ENRICHED' | 'VERIFIED' | 'SAMPLE';
export type VerificationStatus = 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED';
export type JobStatus = 'ACTIVE' | 'EXPIRED' | 'CLOSED' | 'ARCHIVED';
export type SeniorityLevel =
  | 'INTERN'
  | 'FRESHER'
  | 'JUNIOR'
  | 'MIDDLE'
  | 'SENIOR'
  | 'LEAD'
  | 'MANAGER'
  | 'DIRECTOR'
  | 'UNSPECIFIED';
export type EducationLevel =
  | 'NONE'
  | 'HIGH_SCHOOL'
  | 'COLLEGE'
  | 'BACHELOR'
  | 'MASTER'
  | 'PHD'
  | 'UNSPECIFIED';
export type EmploymentType =
  | 'FULL_TIME'
  | 'PART_TIME'
  | 'CONTRACT'
  | 'INTERNSHIP'
  | 'FREELANCE'
  | 'UNSPECIFIED';
export type WorkMode = 'ONSITE' | 'HYBRID' | 'REMOTE' | 'UNSPECIFIED';
export type CurrencyCode = 'VND' | 'USD';
export type SalaryPeriod = 'MONTHLY' | 'ANNUAL' | 'HOURLY';
export type SalaryType = 'GROSS' | 'NET' | 'UNKNOWN';
export type CompensationType = 'FIXED' | 'TOTAL_COMPENSATION';
export type SkillCategory =
  | 'TECHNICAL'
  | 'SOFT_SKILL'
  | 'TOOL'
  | 'LANGUAGE'
  | 'DOMAIN'
  | 'CERTIFICATION';
export type SkillRequirementType = 'REQUIRED' | 'PREFERRED';
export type ExtractionSource = 'EXTRACTED' | 'INFERRED' | 'MANUAL';
export type SkillProficiencyLevel = 1 | 2 | 3 | 4 | 5;
export type ApplicationStatus =
  | 'SAVED'
  | 'APPLIED'
  | 'INTERVIEW'
  | 'REJECTED'
  | 'OFFER'
  | 'ACCEPTED';
export type ResumeParseStatus =
  | 'UPLOADED'
  | 'PARSING'
  | 'PENDING_REVIEW'
  | 'CONFIRMED'
  | 'FAILED';
export type UserRole = 'USER' | 'ADMIN';

export interface IndustryRecord {
  id: string;
  slug: string;
  name_vi: string;
  name_en: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobCategoryRecord {
  id: string;
  industry_id: string | null;
  slug: string;
  name_vi: string;
  name_en: string;
  created_at: string;
  updated_at: string;
}

export interface SkillRecord {
  id: string;
  canonical_name: string;
  slug: string;
  category: SkillCategory;
  description: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface SkillAliasRecord {
  id: string;
  skill_id: string;
  alias_name: string;
  normalized_alias: string;
  created_at: string;
}

export interface JobSourceRecord {
  id: string;
  code: string;
  name: string;
  source_type: 'CSV' | 'API' | 'CAREER_PAGE' | 'USER_SUBMITTED' | 'SEED';
  base_url: string | null;
  is_trusted: boolean;
  created_at: string;
  updated_at: string;
}

export interface DataImportBatchRecord {
  id: string;
  source_id: string;
  imported_by: string | null;
  file_name: string | null;
  data_tier: DataTier;
  total_rows: number;
  inserted_rows: number;
  duplicate_rows: number;
  failed_rows: number;
  error_log: Array<{ row: number; message: string }>;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  started_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface CompanyRecord {
  id: string;
  name: string;
  normalized_name: string;
  slug: string;
  industry_id: string | null;
  company_size: '1-50' | '51-200' | '201-500' | '501-1000' | '1000+' | 'UNKNOWN';
  website_url: string | null;
  logo_url: string | null;
  headquarters_province: string | null;
  description: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface JobPostingRecord {
  id: string;
  external_id: string | null;
  source_id: string;
  batch_id: string | null;
  company_id: string;
  industry_id: string | null;
  category_id: string | null;
  original_title: string;
  normalized_title: string;
  seniority_level: SeniorityLevel;
  original_description: string;
  requirements_text: string | null;
  benefits_text: string | null;
  location_raw: string | null;
  province_code: string;
  province_name: string;
  work_mode: WorkMode;
  salary_raw: string | null;
  salary_min: number | null;
  salary_max: number | null;
  currency: CurrencyCode;
  salary_period: SalaryPeriod;
  salary_type: SalaryType;
  compensation_type: CompensationType;
  salary_min_vnd_monthly: number | null;
  salary_max_vnd_monthly: number | null;
  is_salary_disclosed: boolean;
  experience_min_years: number | null;
  experience_max_years: number | null;
  education_level: EducationLevel;
  employment_type: EmploymentType;
  posted_date: string;
  expiration_date: string | null;
  first_seen_date: string;
  last_seen_date: string;
  original_url: string | null;
  content_hash: string;
  dedup_signature: string;
  data_tier: DataTier;
  verification_status: VerificationStatus;
  status: JobStatus;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EducationEntry {
  institution: string;
  degree: EducationLevel;
  major: string;
  startYear: number | null;
  endYear: number | null;
  description: string | null;
}

export interface ExperienceEntry {
  company: string;
  roleTitle: string;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  summary: string;
}

export interface ProjectEntry {
  name: string;
  role: string;
  technologies: string[];
  description: string;
  url: string | null;
}

export interface CertificationEntry {
  name: string;
  issuer: string;
  issueYear: number | null;
  credentialUrl: string | null;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  full_name: string | null;
  headline: string | null;
  target_role: string | null;
  target_industry_id: string | null;
  current_seniority: Exclude<SeniorityLevel, 'UNSPECIFIED'>;
  total_experience_years: number;
  highest_education: Exclude<EducationLevel, 'UNSPECIFIED'>;
  preferred_provinces: string[];
  desired_salary_min_vnd: number | null;
  desired_work_mode: WorkMode;
  education_entries: EducationEntry[];
  experience_entries: ExperienceEntry[];
  project_entries: ProjectEntry[];
  certification_entries: CertificationEntry[];
  career_goals: string | null;
  role: UserRole;
  is_profile_confirmed: boolean;
  created_at: string;
  updated_at: string;
}
