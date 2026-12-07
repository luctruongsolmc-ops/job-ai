// ============================================================================
// PERSISTENT JOB DATA ENGINE & INGESTION PIPELINE — JOBINTEL AI
// Executes: Raw Input -> Zod Validation -> Salary/Location/Title/Skill Normalization
// -> Deterministic Deduplication -> Persistent Store (Local JSON DB + Supabase sync)
// ============================================================================

import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import type {
  DataTier,
  DataImportBatchRecord,
  EducationLevel,
  EmploymentType,
  VerificationStatus,
  WorkMode,
} from '@/types/database';
import {
  RawJobImportRowSchema,
  mapFlexibleRowToRawJob,
  parseCsvToObjects,
  type RawJobImportRow,
} from '@/modules/ingestion/csv-parser';
import { normalizeSalary } from '@/modules/ingestion/salary-normalizer';
import { normalizeLocation } from '@/modules/ingestion/location-normalizer';
import { normalizeJobTitle } from '@/modules/ingestion/title-normalizer';
import {
  extractAndNormalizeSkillsFromList,
  type NormalizedSkillMatch,
} from '@/modules/skills/skill-normalizer';
import {
  sanitizeUntrustedInput,
  sanitizeSafeUrl,
} from '@/lib/security/rate-limiter';
import {
  computeJobFingerprints,
  canonicalizeJobUrl,
} from '@/modules/ingestion/deduplication';
import {
  SEED_INDUSTRIES,
  VIETNAM_SAMPLE_JOB_SEED,
} from '@/modules/ingestion/seed-data';

export interface EnrichedJobPosting {
  id: string;
  external_id: string | null;
  source_code: string;
  source_name: string;
  batch_id: string | null;
  company_id: string;
  company_name: string;
  company_slug: string;
  industry_id: string;
  industry_slug: string;
  industry_name_vi: string;
  category_name: string;
  original_title: string;
  normalized_title: string;
  seniority_level: string;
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
  currency: 'VND' | 'USD';
  salary_period: 'MONTHLY' | 'ANNUAL' | 'HOURLY';
  salary_type: 'GROSS' | 'NET' | 'UNKNOWN';
  compensation_type: 'FIXED' | 'TOTAL_COMPENSATION';
  salary_min_vnd_monthly: number | null;
  salary_max_vnd_monthly: number | null;
  is_salary_disclosed: boolean;
  experience_min_years: number | null;
  education_level: EducationLevel;
  employment_type: EmploymentType;
  posted_date: string;
  first_seen_date: string;
  last_seen_date: string;
  original_url: string | null;
  content_hash: string;
  dedup_signature: string;
  data_tier: DataTier;
  verification_status: VerificationStatus;
  status: 'ACTIVE' | 'EXPIRED' | 'CLOSED' | 'ARCHIVED';
  skills: NormalizedSkillMatch[];
  created_at: string;
  updated_at: string;
}

export interface PersistentJobDatabaseState {
  jobs: EnrichedJobPosting[];
  batches: DataImportBatchRecord[];
  history: Array<{
    id: string;
    job_id: string;
    change_reason: string;
    recorded_at: string;
  }>;
  lastUpdatedAt: string;
}

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), '.data');
const BUNDLED_DB_FILE_PATH = path.join(BUNDLED_DATA_DIR, 'jobintel-store.json');
const BUNDLED_GZ_FILE_PATH = path.join(
  BUNDLED_DATA_DIR,
  'jobintel-store.json.gz'
);
const RUNTIME_TMP_DATA_DIR = path.join(os.tmpdir(), 'jobintel-data');
const RUNTIME_TMP_DB_FILE_PATH = path.join(
  RUNTIME_TMP_DATA_DIR,
  'jobintel-store.json'
);

function getReadableDbFilePath(): string {
  if (fs.existsSync(RUNTIME_TMP_DB_FILE_PATH)) {
    try {
      const tmpStat = fs.statSync(RUNTIME_TMP_DB_FILE_PATH);
      const bundledStat = fs.existsSync(BUNDLED_DB_FILE_PATH)
        ? fs.statSync(BUNDLED_DB_FILE_PATH)
        : null;
      if (!bundledStat || tmpStat.mtimeMs >= bundledStat.mtimeMs) {
        return RUNTIME_TMP_DB_FILE_PATH;
      }
    } catch {
      // fallback
    }
  }
  return BUNDLED_DB_FILE_PATH;
}

export function resolveIndustry(
  rawIndustry?: string | null,
  rawTitle?: string | null,
  rawCategory?: string | null
) {
  const combined = `${rawIndustry ?? ''} ${rawTitle ?? ''} ${rawCategory ?? ''}`.toLowerCase();
  const findBySlug = (slug: string) =>
    SEED_INDUSTRIES.find((i) => i.slug === slug) ?? SEED_INDUSTRIES[0]!;

  // 1. Accounting, Auditing & Tax (Kế toán, Kiểm toán & Thuế)
  if (
    /kế\s*toán|kiểm\s*toán|thuế\b|accountant|accounting|auditor|audit\b|tax\b|giá\s*thành|công\s*nợ|chief\s*accountant|general\s*accountant/i.test(
      combined
    )
  ) {
    return findBySlug('accounting-auditing');
  }

  // 2. Sales & Business Development (Kinh doanh, Bán hàng & Phát triển Thị trường)
  if (
    /kinh\s*doanh|bán\s*hàng|\bsales\b|business\s*development|\bbd\s*manager|account\s*manager|account\s*executive|tư\s*vấn\s*bán\s*hàng|phát\s*triển\s*thị\s*trường|telesales|chốt\s*sale|đại\s*diện\s*thương\s*mại/i.test(
      combined
    ) &&
    !/marketing|digital\s*marketing|seo|content/i.test(rawTitle ?? '')
  ) {
    return findBySlug('sales-business');
  }

  // 3. Banking, Finance & Investment (Tài chính - Ngân hàng & Đầu tư)
  if (
    /tài\s*chính|ngân\s*hàng|\bbank\b|banking|finance|financial|đầu\s*tư|investment|chứng\s*khoán|bảo\s*hiểm|insurance|tín\s*dụng|credit|thẩm\s*định\s*giá|treasury|quỹ/i.test(
      combined
    )
  ) {
    return findBySlug('banking-finance');
  }

  // 4. Marketing, Media & E-Commerce (Marketing, Truyền thông & Thương mại điện tử)
  if (
    /marketing|truyền\s*thông|thương\s*mại\s*điện\s*tử|e-commerce|ecommerce|digital|seo|sem|content|brand|pr\b|quảng\s*cáo|social\s*media|livestream|tiktok|shopee/i.test(
      combined
    )
  ) {
    return findBySlug('marketing-ecommerce');
  }

  // 5. Construction, Architecture & Real Estate (Xây dựng, Kiến trúc & Bất động sản)
  if (
    /xây\s*dựng|kiến\s*trúc|bất\s*động\s*sản|nội\s*thất|công\s*trình|civil\s*engineer|architect|real\s*estate|kết\s*cấu|giám\s*sát\s*thi\s*công|dự\s*toán|mep\b|hvac/i.test(
      combined
    )
  ) {
    return findBySlug('construction-real-estate');
  }

  // 6. Manufacturing, Supply Chain & Logistics (Sản xuất, Chuỗi cung ứng & Logistics)
  if (
    /sản\s*xuất|logistics|chuỗi\s*cung\s*ứng|supply\s*chain|manufacturing|xuất\s*nhập\s*khẩu|mua\s*hàng|thu\s*mua|procurement|purchasing|kho\s*vận|vật\s*tư|nhà\s*máy|cơ\s*khí|điện\s*tử|tự\s*động\s*hóa|qa\/qc|chất\s*lượng|kế\s*hoạch\s*sản\s*xuất|bom\b|vận\s*tải/i.test(
      combined
    )
  ) {
    return findBySlug('manufacturing-logistics');
  }

  // 7. HR, Administration & Legal (Nhân sự, Hành chính & Pháp chế)
  if (
    /nhân\s*sự|hành\s*chính|tuyển\s*dụng|\bhr\b|human\s*resource|talent\s*acquisition|c&b|pháp\s*chế|pháp\s*lý|luật|legal|compliance|counsel|thư\s*ký|trợ\s*lý|assistant/i.test(
      combined
    )
  ) {
    return findBySlug('hr-admin-legal');
  }

  // 8. Education, Healthcare & Professional Services (Giáo dục, Y tế & Dịch vụ Chuyên môn)
  if (
    /giáo\s*dục|đào\s*tạo|giáo\s*viên|giảng\s*viên|teacher|trainer|academic|y\s*tế|dược|bác\s*sĩ|điều\s*dưỡng|bệnh\s*viện|medical|pharma|healthcare|clinic/i.test(
      combined
    )
  ) {
    return findBySlug('education-healthcare');
  }

  // 9. Customer Service & Operations (Dịch vụ Khách hàng & Vận hành)
  if (
    /chăm\s*sóc\s*khách\s*hàng|dịch\s*vụ\s*khách\s*hàng|customer\s*service|customer\s*support|cskh|call\s*center|vận\s*hành|operations|lễ\s*tân|khách\s*sạn|nhà\s*hàng|hospitality/i.test(
      combined
    )
  ) {
    return findBySlug('customer-service-operations');
  }

  return findBySlug('information-technology');
}

export function resolveJobCategory(
  rawCategory?: string | null,
  rawTitle?: string | null,
  industrySlug?: string
): string {
  const combined = `${rawCategory ?? ''} ${rawTitle ?? ''}`.toLowerCase();
  if (/kế\s*toán|kiểm\s*toán|thuế|accountant|accounting|audit/i.test(combined) || industrySlug === 'accounting-auditing') {
    return 'Accounting & Auditing';
  }
  if (/kinh\s*doanh|bán\s*hàng|\bsales\b|business\s*development|account\s*manager|tư\s*vấn/i.test(combined) || industrySlug === 'sales-business') {
    return 'Sales & Business Development';
  }
  if (/data|ai\b|machine\s*learning|bi\b|phân\s*tích\s*dữ\s*liệu|analytics/i.test(combined)) {
    return 'Data & AI';
  }
  if (/product\s*manager|project\s*manager|business\s*analyst|\bba\b|scrum|quản\s*lý\s*dự\s*án/i.test(combined)) {
    return 'Product & Project Management';
  }
  if (/tài\s*chính|ngân\s*hàng|finance|bank|đầu\s*tư|tín\s*dụng|bảo\s*hiểm/i.test(combined) || industrySlug === 'banking-finance') {
    return 'Finance & Accounting';
  }
  if (/marketing|seo|content|digital|brand|truyền\s*thông|e-commerce/i.test(combined) || industrySlug === 'marketing-ecommerce') {
    return 'Marketing & Growth';
  }
  if (/xây\s*dựng|kiến\s*trúc|công\s*trình|cơ\s*điện|mep|civil|architect/i.test(combined) || industrySlug === 'construction-real-estate') {
    return 'Engineering & Construction';
  }
  if (/sản\s*xuất|chuỗi\s*cung\s*ứng|logistics|mua\s*hàng|출|kho|vật\s*tư|supply\s*chain|procurement|qa\/qc/i.test(combined) || industrySlug === 'manufacturing-logistics') {
    return 'Supply Chain & Operations';
  }
  if (/nhân\s*sự|hành\s*chính|tuyển\s*dụng|\bhr\b|pháp\s*chế|legal|admin/i.test(combined) || industrySlug === 'hr-admin-legal') {
    return 'HR & Administration';
  }
  if (/khách\s*hàng|customer|cskh|vận\s*hành|operation/i.test(combined) || industrySlug === 'customer-service-operations') {
    return 'Customer Service & Operations';
  }
  if (rawCategory && rawCategory.trim() && rawCategory !== 'Chuyên môn chung') {
    return rawCategory.trim();
  }
  return 'Software Engineering';
}

function normalizeEducationLevel(raw?: string | null): EducationLevel {
  if (!raw || !raw.trim()) return 'UNSPECIFIED';
  const upper = raw.trim().toUpperCase();
  const valid: EducationLevel[] = [
    'NONE',
    'HIGH_SCHOOL',
    'COLLEGE',
    'BACHELOR',
    'MASTER',
    'PHD',
    'UNSPECIFIED',
  ];
  if (valid.includes(upper as EducationLevel)) {
    return upper as EducationLevel;
  }
  if (/thạc\s*sĩ|master/i.test(raw)) return 'MASTER';
  if (/tiến\s*sĩ|phd/i.test(raw)) return 'PHD';
  if (/cao\s*đẳng|college/i.test(raw)) return 'COLLEGE';
  if (/đại\s*học|cử\s*nhân|kỹ\s*sư|bachelor/i.test(raw)) return 'BACHELOR';
  if (/thpt|trung\s*học|high\s*school/i.test(raw)) return 'HIGH_SCHOOL';
  if (/không\s*yêu\s*cầu/i.test(raw)) return 'NONE';
  return 'UNSPECIFIED';
}

function normalizeEmploymentType(raw?: string | null): EmploymentType {
  if (!raw || !raw.trim()) return 'UNSPECIFIED';
  const upper = raw.trim().toUpperCase();
  const valid: EmploymentType[] = [
    'FULL_TIME',
    'PART_TIME',
    'CONTRACT',
    'INTERNSHIP',
    'FREELANCE',
    'UNSPECIFIED',
  ];
  if (valid.includes(upper as EmploymentType)) {
    return upper as EmploymentType;
  }
  if (/full[\s-]*time|toàn\s*thời\s*gian/i.test(raw)) return 'FULL_TIME';
  if (/part[\s-]*time|bán\s*thời\s*gian/i.test(raw)) return 'PART_TIME';
  if (/intern|thực\s*tập/i.test(raw)) return 'INTERNSHIP';
  if (/contract|hợp\s*đồng/i.test(raw)) return 'CONTRACT';
  if (/freelance/i.test(raw)) return 'FREELANCE';
  return 'UNSPECIFIED';
}

function parseExperienceYears(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  const match = String(raw).match(/\d+(?:[.,]\d+)?/);
  if (!match) return null;
  const val = Number(match[0].replace(',', '.'));
  return Number.isFinite(val) && val >= 0 ? val : null;
}

function slugifyCompany(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface IngestionBatchSummary {
  batch: DataImportBatchRecord;
  insertedJobs: EnrichedJobPosting[];
  duplicateDetails: Array<{
    rowNumber: number;
    title: string;
    companyName: string;
    matchedJobId: string;
    reason: string;
  }>;
  errors: Array<{ row: number; message: string }>;
}

export function runIngestionPipelineOnRows(params: {
  rawRows: Array<Record<string, unknown>>;
  existingState: PersistentJobDatabaseState;
  dataTier: DataTier;
  sourceCode: string;
  sourceName: string;
  fileName?: string | null;
  importedBy?: string | null;
}): {
  updatedState: PersistentJobDatabaseState;
  summary: IngestionBatchSummary;
} {
  const batchId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const jobs = [...params.existingState.jobs];
  const history = [...params.existingState.history];
  const insertedJobs: EnrichedJobPosting[] = [];
  const duplicateDetails: IngestionBatchSummary['duplicateDetails'] = [];
  const errors: Array<{ row: number; message: string }> = [];

  // Pre-build O(1) dedup lookup maps once instead of O(N*M) scanning 15,000+ jobs per row
  const byExternalId = new Map<string, number>();
  const byCanonicalUrl = new Map<string, number>();
  const byDedupSignature = new Map<string, number>();
  const byContentHash = new Map<string, number>();

  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i]!;
    if (j.external_id?.trim()) {
      byExternalId.set(`${j.source_code}::${j.external_id.trim()}`, i);
    }
    const normUrl = canonicalizeJobUrl(j.original_url);
    if (normUrl) {
      byCanonicalUrl.set(normUrl, i);
    }
    if (j.dedup_signature) {
      byDedupSignature.set(j.dedup_signature, i);
    }
    if (j.content_hash) {
      byContentHash.set(j.content_hash, i);
    }
  }

  for (let idx = 0; idx < params.rawRows.length; idx++) {
    const rowNum = idx + 1;
    const rawRow = params.rawRows[idx]!;
    const mapped =
      'title' in rawRow && 'companyName' in rawRow
        ? rawRow
        : mapFlexibleRowToRawJob(rawRow);

    const parsed = RawJobImportRowSchema.safeParse(mapped);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      errors.push({ row: rowNum, message: msg });
      continue;
    }

    const rawValidated: RawJobImportRow = parsed.data;
    const validRow: RawJobImportRow = {
      ...rawValidated,
      title: sanitizeUntrustedInput(rawValidated.title),
      companyName: sanitizeUntrustedInput(rawValidated.companyName),
      location: rawValidated.location
        ? sanitizeUntrustedInput(rawValidated.location)
        : rawValidated.location,
      description: sanitizeUntrustedInput(rawValidated.description),
      requirements: rawValidated.requirements
        ? sanitizeUntrustedInput(rawValidated.requirements)
        : null,
      benefits: rawValidated.benefits
        ? sanitizeUntrustedInput(rawValidated.benefits)
        : null,
      originalUrl: sanitizeSafeUrl(rawValidated.originalUrl),
    };
    const normTitle = normalizeJobTitle(validRow.title, validRow.seniority);
    const normLocation = normalizeLocation(validRow.location, validRow.workMode);
    const normSalary = normalizeSalary(validRow.salary);
    const normSkills = extractAndNormalizeSkillsFromList(validRow.skills);
    const industry = resolveIndustry(
      validRow.industry,
      validRow.title,
      validRow.category
    );
    const resolvedCategory = resolveJobCategory(
      validRow.category,
      validRow.title,
      industry.slug
    );
    const companySlug = slugifyCompany(validRow.companyName);

    const fingerprints = computeJobFingerprints({
      sourceCode: params.sourceCode,
      externalId: validRow.externalId,
      originalUrl: validRow.originalUrl,
      companyName: validRow.companyName,
      normalizedTitle: normTitle.normalizedTitle,
      provinceCode: normLocation.provinceCode,
      originalDescription: validRow.description,
    });

    const candidateExtId = validRow.externalId?.trim() || null;
    let matchedIdx: number | undefined;
    let matchReason:
      | 'EXTERNAL_ID'
      | 'CANONICAL_URL'
      | 'DEDUP_SIGNATURE'
      | 'CONTENT_HASH'
      | null = null;

    if (candidateExtId) {
      const idxHit = byExternalId.get(`${params.sourceCode}::${candidateExtId}`);
      if (idxHit !== undefined) {
        matchedIdx = idxHit;
        matchReason = 'EXTERNAL_ID';
      }
    }
    if (matchedIdx === undefined && fingerprints.canonicalUrl) {
      const idxHit = byCanonicalUrl.get(fingerprints.canonicalUrl);
      if (idxHit !== undefined) {
        matchedIdx = idxHit;
        matchReason = 'CANONICAL_URL';
      }
    }
    if (matchedIdx === undefined) {
      const idxHit = byDedupSignature.get(fingerprints.dedupSignature);
      if (idxHit !== undefined) {
        matchedIdx = idxHit;
        matchReason = 'DEDUP_SIGNATURE';
      }
    }
    if (matchedIdx === undefined) {
      const idxHit = byContentHash.get(fingerprints.contentHash);
      if (idxHit !== undefined) {
        matchedIdx = idxHit;
        matchReason = 'CONTENT_HASH';
      }
    }

    if (matchedIdx !== undefined) {
      const matchedJob = jobs[matchedIdx]!;
      // Update last_seen_date on matched job and record history
      jobs[matchedIdx] = {
        ...matchedJob,
        last_seen_date: nowIso,
        updated_at: nowIso,
      };
      history.push({
        id: crypto.randomUUID(),
        job_id: matchedJob.id,
        change_reason: `RE_IMPORT (${matchReason})`,
        recorded_at: nowIso,
      });
      duplicateDetails.push({
        rowNumber: rowNum,
        title: normTitle.normalizedTitle,
        companyName: validRow.companyName,
        matchedJobId: matchedJob.id,
        reason: matchReason ?? 'DEDUP_SIGNATURE',
      });
      continue;
    }

    const newJob: EnrichedJobPosting = {
      id: crypto.randomUUID(),
      external_id: validRow.externalId ?? null,
      source_code: params.sourceCode,
      source_name: validRow.sourceName || params.sourceName,
      batch_id: batchId,
      company_id: `comp-${companySlug}`,
      company_name: validRow.companyName,
      company_slug: companySlug,
      industry_id: industry.id,
      industry_slug: industry.slug,
      industry_name_vi: industry.nameVi,
      category_name: resolvedCategory,
      original_title: normTitle.originalTitle,
      normalized_title: normTitle.normalizedTitle,
      seniority_level: normTitle.seniorityLevel,
      original_description: validRow.description,
      requirements_text: validRow.requirements ?? null,
      benefits_text: validRow.benefits ?? null,
      location_raw: normLocation.locationRaw,
      province_code: normLocation.provinceCode,
      province_name: normLocation.provinceName,
      work_mode: normLocation.workMode,
      salary_raw: normSalary.salaryRaw,
      salary_min: normSalary.salaryMin,
      salary_max: normSalary.salaryMax,
      currency: normSalary.currency,
      salary_period: normSalary.salaryPeriod,
      salary_type: normSalary.salaryType,
      compensation_type: normSalary.compensationType,
      salary_min_vnd_monthly: normSalary.salaryMinVndMonthly,
      salary_max_vnd_monthly: normSalary.salaryMaxVndMonthly,
      is_salary_disclosed: normSalary.isSalaryDisclosed,
      experience_min_years: parseExperienceYears(validRow.experienceYears),
      education_level: normalizeEducationLevel(validRow.educationLevel),
      employment_type: normalizeEmploymentType(validRow.employmentType),
      posted_date:
        validRow.postedDate && !Number.isNaN(Date.parse(validRow.postedDate))
          ? new Date(validRow.postedDate).toISOString()
          : nowIso,
      first_seen_date: nowIso,
      last_seen_date: nowIso,
      original_url: fingerprints.canonicalUrl,
      content_hash: fingerprints.contentHash,
      dedup_signature: fingerprints.dedupSignature,
      data_tier: params.dataTier,
      verification_status:
        params.dataTier === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
      status: 'ACTIVE',
      skills: normSkills,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const newIdx = jobs.length;
    jobs.push(newJob);
    insertedJobs.push(newJob);

    if (newJob.external_id?.trim()) {
      byExternalId.set(`${newJob.source_code}::${newJob.external_id.trim()}`, newIdx);
    }
    if (newJob.original_url) {
      byCanonicalUrl.set(newJob.original_url, newIdx);
    }
    byDedupSignature.set(newJob.dedup_signature, newIdx);
    byContentHash.set(newJob.content_hash, newIdx);
  }

  const batchRecord: DataImportBatchRecord = {
    id: batchId,
    source_id: params.sourceCode,
    imported_by: params.importedBy ?? null,
    file_name: params.fileName ?? null,
    data_tier: params.dataTier,
    total_rows: params.rawRows.length,
    inserted_rows: insertedJobs.length,
    duplicate_rows: duplicateDetails.length,
    failed_rows: errors.length,
    error_log: errors,
    status: 'COMPLETED',
    started_at: nowIso,
    completed_at: new Date().toISOString(),
    created_at: nowIso,
  };

  const updatedState: PersistentJobDatabaseState = {
    jobs,
    batches: [batchRecord, ...params.existingState.batches],
    history,
    lastUpdatedAt: nowIso,
  };

  return {
    updatedState,
    summary: {
      batch: batchRecord,
      insertedJobs,
      duplicateDetails,
      errors,
    },
  };
}

let cachedDbMemory: {
  mtimeMs: number;
  lastStatCheckMs: number;
  state: PersistentJobDatabaseState;
} | null = null;

let pendingAsyncDiskTimer: ReturnType<typeof setTimeout> | null = null;
let latestPendingState: PersistentJobDatabaseState | null = null;

export function loadJobDatabaseState(): PersistentJobDatabaseState {
  const isTestEnv =
    Boolean(process.env.VITEST) || process.env.NODE_ENV === 'test';

  // Fast 0ms in-memory hot path: avoid synchronous fs.statSync on every API request
  if (
    !isTestEnv &&
    cachedDbMemory &&
    Date.now() - cachedDbMemory.lastStatCheckMs < 30_000
  ) {
    return cachedDbMemory.state;
  }

  const activeDbPath = getReadableDbFilePath();
  const fileExists = fs.existsSync(activeDbPath);
  if (fileExists) {
    try {
      const stat = fs.statSync(activeDbPath);
      if (cachedDbMemory && cachedDbMemory.mtimeMs === stat.mtimeMs) {
        cachedDbMemory.lastStatCheckMs = Date.now();
        return cachedDbMemory.state;
      }
    } catch {
      // Proceed to disk read
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const content = fs.readFileSync(activeDbPath, 'utf-8');
        if (!content.trim()) continue;
        const parsed = JSON.parse(content) as PersistentJobDatabaseState;
        if (Array.isArray(parsed.jobs)) {
          // Ensure zero SAMPLE records remain in active database state and re-classify into the expanded 10-industry taxonomy if needed
          const nonSampleJobs = parsed.jobs.filter(
            (j) => j.data_tier !== 'SAMPLE'
          );
          const hasExpandedTaxonomy = nonSampleJobs.some(
            (j) =>
              j.industry_slug === 'accounting-auditing' ||
              j.industry_slug === 'sales-business'
          );
          if (
            nonSampleJobs.length !== parsed.jobs.length ||
            (nonSampleJobs.length > 0 && !hasExpandedTaxonomy)
          ) {
            const upgradedJobs = nonSampleJobs.map((j) => {
              const ind = resolveIndustry(
                j.industry_name_vi,
                j.original_title,
                j.category_name
              );
              const cat = resolveJobCategory(
                j.category_name,
                j.original_title,
                ind.slug
              );
              return {
                ...j,
                industry_id: ind.id,
                industry_slug: ind.slug,
                industry_name_vi: ind.nameVi,
                category_name: cat,
              };
            });
            const cleanedState: PersistentJobDatabaseState = {
              ...parsed,
              jobs: upgradedJobs,
              batches: (parsed.batches || []).filter(
                (b) => b.data_tier !== 'SAMPLE'
              ),
              lastUpdatedAt: new Date().toISOString(),
            };
            saveJobDatabaseState(cleanedState);
            return cleanedState;
          }
          try {
            const stat = fs.statSync(activeDbPath);
            cachedDbMemory = {
              mtimeMs: stat.mtimeMs,
              lastStatCheckMs: Date.now(),
              state: parsed,
            };
          } catch {
            // Ignore stat error
          }
          return parsed;
        }
      } catch {
        // Retry reading if another worker thread is mid-rename
      }
    }
  }

  if (cachedDbMemory) {
    return cachedDbMemory.state;
  }

  // Fallback for Vercel Serverless cold starts: gunzip `.data/jobintel-store.json.gz` (~3.8 MB -> ~25ms!)
  if (fs.existsSync(BUNDLED_GZ_FILE_PATH)) {
    try {
      const gzBuffer = fs.readFileSync(BUNDLED_GZ_FILE_PATH);
      const rawJson = zlib.gunzipSync(gzBuffer).toString('utf-8');
      const parsedGz = JSON.parse(rawJson) as PersistentJobDatabaseState;
      if (Array.isArray(parsedGz.jobs)) {
        const stat = fs.statSync(BUNDLED_GZ_FILE_PATH);
        cachedDbMemory = {
          mtimeMs: stat.mtimeMs,
          lastStatCheckMs: Date.now(),
          state: parsedGz,
        };
        return parsedGz;
      }
    } catch {
      // Fall through to empty state
    }
  }

  const emptyState: PersistentJobDatabaseState = {
    jobs: [],
    batches: [],
    history: [],
    lastUpdatedAt: new Date().toISOString(),
  };

  if (!fileExists) {
    saveJobDatabaseState(emptyState);
  }
  return emptyState;
}

async function flushStateToDiskAsync(
  stateToWrite: PersistentJobDatabaseState
): Promise<void> {
  const payload = JSON.stringify(stateToWrite);
  for (const target of [
    { dir: BUNDLED_DATA_DIR, file: BUNDLED_DB_FILE_PATH },
    { dir: RUNTIME_TMP_DATA_DIR, file: RUNTIME_TMP_DB_FILE_PATH },
  ]) {
    try {
      await fs.promises.mkdir(target.dir, { recursive: true });
      const tmpFile = `${target.file}.${process.pid}.${Date.now()}.tmp`;
      await fs.promises.writeFile(tmpFile, payload, 'utf-8');
      try {
        await fs.promises.rename(tmpFile, target.file);
      } catch {
        await fs.promises.copyFile(tmpFile, target.file);
        await fs.promises.unlink(tmpFile).catch(() => {});
      }
      const stat = await fs.promises.stat(target.file);
      if (cachedDbMemory && cachedDbMemory.state === stateToWrite) {
        cachedDbMemory.mtimeMs = stat.mtimeMs;
        cachedDbMemory.lastStatCheckMs = Date.now();
      }
      return;
    } catch {
      // Try next writable directory (/tmp on Vercel)
    }
  }
}

export function saveJobDatabaseState(state: PersistentJobDatabaseState): void {
  const now = Date.now();
  cachedDbMemory = {
    mtimeMs: cachedDbMemory?.mtimeMs ?? now,
    lastStatCheckMs: now,
    state,
  };

  const isTestEnv =
    Boolean(process.env.VITEST) || process.env.NODE_ENV === 'test';

  // In production/dev runtime, persist asynchronously with 3s debounce so HTTP requests
  // NEVER block the Node.js event loop serializing 14,000+ jobs to disk!
  if (!isTestEnv) {
    latestPendingState = state;
    if (!pendingAsyncDiskTimer) {
      pendingAsyncDiskTimer = setTimeout(() => {
        pendingAsyncDiskTimer = null;
        const snapshot = latestPendingState;
        latestPendingState = null;
        if (snapshot) {
          void flushStateToDiskAsync(snapshot);
        }
      }, 3000);
    }
    return;
  }

  const payload = JSON.stringify(state);

  for (const target of [
    { dir: BUNDLED_DATA_DIR, file: BUNDLED_DB_FILE_PATH },
    { dir: RUNTIME_TMP_DATA_DIR, file: RUNTIME_TMP_DB_FILE_PATH },
  ]) {
    try {
      if (!fs.existsSync(target.dir)) {
        fs.mkdirSync(target.dir, { recursive: true });
      }
      const tmpFile = `${target.file}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpFile, payload, 'utf-8');
      try {
        fs.renameSync(tmpFile, target.file);
      } catch {
        fs.copyFileSync(tmpFile, target.file);
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // Ignore temp cleanup failure
        }
      }
      try {
        const stat = fs.statSync(target.file);
        cachedDbMemory = {
          mtimeMs: stat.mtimeMs,
          lastStatCheckMs: Date.now(),
          state,
        };
      } catch {
        // keep in-memory cache
      }
      return;
    } catch {
      // Try next writable directory (/tmp on Vercel)
    }
  }
}

export function ingestCsvTextIntoStore(params: {
  csvText: string;
  dataTier: DataTier;
  sourceName: string;
  fileName?: string;
}): IngestionBatchSummary {
  const currentState = loadJobDatabaseState();
  const rawRows = parseCsvToObjects(params.csvText);
  const { updatedState, summary } = runIngestionPipelineOnRows({
    rawRows,
    existingState: currentState,
    dataTier: params.dataTier,
    sourceCode: 'CSV_IMPORT',
    sourceName: params.sourceName || 'CSV Import',
    fileName: params.fileName ?? 'uploaded_jobs.csv',
  });
  saveJobDatabaseState(updatedState);
  return summary;
}
