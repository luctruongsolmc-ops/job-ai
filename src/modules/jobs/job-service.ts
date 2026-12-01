// ============================================================================
// JOB EXPLORER & SAVED JOBS DOMAIN SERVICE — JOBINTEL AI
// Provides full-text search (title, company, skills), multi-dimensional filters,
// sorting (relevance, posted_date, salary_desc), pagination, and application
// lifecycle tracking (SAVED, APPLIED, INTERVIEW, REJECTED, OFFER, ACCEPTED).
// ============================================================================

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import type {
  ApplicationStatus,
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/types/database';
import {
  loadJobDatabaseState,
  type EnrichedJobPosting,
} from '@/modules/ingestion/pipeline';
import { SEED_INDUSTRIES } from '@/modules/ingestion/seed-data';
import { VIETNAM_PROVINCES } from '@/modules/ingestion/location-normalizer';
import { CANONICAL_SKILLS_DICTIONARY } from '@/modules/skills/skill-normalizer';
import { sanitizeUntrustedInput } from '@/lib/security/rate-limiter';

export const JobSearchQuerySchema = z.object({
  q: z.string().trim().optional().default(''),
  industry: z.string().trim().optional().default(''),
  province: z.string().trim().optional().default(''),
  seniority: z.string().trim().optional().default(''),
  employmentType: z.string().trim().optional().default(''),
  workMode: z.string().trim().optional().default(''),
  skill: z.string().trim().optional().default(''),
  sourceCode: z.string().trim().optional().default(''),
  salaryMinMillion: z.coerce.number().min(0).optional().default(0),
  experienceMaxYears: z.coerce.number().min(0).optional(),
  postedWithinDays: z.coerce.number().min(0).optional().default(0),
  dataTierFilter: z
    .enum(['ALL', 'REAL_ONLY', 'SAMPLE_ONLY'])
    .optional()
    .default('ALL'),
  sortBy: z
    .enum(['posted_date', 'relevance', 'salary_desc'])
    .optional()
    .default('posted_date'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(9),
});

export type JobSearchQuery = z.infer<typeof JobSearchQuerySchema>;

export interface SavedJobEntry {
  id: string;
  user_id: string;
  job_id: string;
  application_status: ApplicationStatus;
  notes: string;
  applied_at: string | null;
  status_updated_at: string;
  created_at: string;
  updated_at: string;
}

export interface JobWithUserContext extends EnrichedJobPosting {
  is_saved: boolean;
  saved_entry: SavedJobEntry | null;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SAVED_JOBS_FILE = path.join(DATA_DIR, 'jobintel-saved-jobs.json');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'jobintel-data');
const TMP_SAVED_JOBS_FILE = path.join(TMP_DATA_DIR, 'jobintel-saved-jobs.json');
let inMemorySavedJobs: SavedJobEntry[] | null = null;

export function loadSavedJobsStore(): SavedJobEntry[] {
  for (const candidateFile of [TMP_SAVED_JOBS_FILE, SAVED_JOBS_FILE]) {
    try {
      if (fs.existsSync(candidateFile)) {
        const raw = fs.readFileSync(candidateFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemorySavedJobs = parsed as SavedJobEntry[];
          return inMemorySavedJobs;
        }
      }
    } catch {
      // try next
    }
  }
  return inMemorySavedJobs ?? [];
}

export function saveSavedJobsStore(entries: SavedJobEntry[]): void {
  inMemorySavedJobs = entries;
  const serialized = JSON.stringify(entries, null, 2);
  for (const target of [
    { dir: DATA_DIR, file: SAVED_JOBS_FILE },
    { dir: TMP_DATA_DIR, file: TMP_SAVED_JOBS_FILE },
  ]) {
    try {
      if (!fs.existsSync(target.dir)) {
        fs.mkdirSync(target.dir, { recursive: true });
      }
      fs.writeFileSync(target.file, serialized, 'utf-8');
      return;
    } catch {
      // Fallback to /tmp in read-only environments
    }
  }
}

interface IndexedJobMeta {
  titleLower: string;
  companyLower: string;
  skillNamesLower: string[];
  skillSlugsLower: string[];
  descLower: string;
  postedMs: number;
}

const jobIndexWeakMap = new WeakMap<EnrichedJobPosting, IndexedJobMeta>();

function getIndexedJobMeta(job: EnrichedJobPosting): IndexedJobMeta {
  let meta = jobIndexWeakMap.get(job);
  if (!meta) {
    const parsedMs = Date.parse(job.posted_date);
    meta = {
      titleLower: job.normalized_title.toLowerCase(),
      companyLower: job.company_name.toLowerCase(),
      skillNamesLower: job.skills.map((s) => s.canonicalName.toLowerCase()),
      skillSlugsLower: job.skills.map((s) => s.slug.toLowerCase()),
      descLower: job.original_description.slice(0, 600).toLowerCase(),
      postedMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
    };
    jobIndexWeakMap.set(job, meta);
  }
  return meta;
}

function computeRelevanceScore(
  job: EnrichedJobPosting,
  tokens: string[]
): number {
  if (tokens.length === 0) return 0;
  const meta = getIndexedJobMeta(job);

  let score = 0;
  for (const token of tokens) {
    if (meta.titleLower.includes(token)) score += 10;
    if (meta.companyLower.includes(token)) score += 7;
    if (meta.skillNamesLower.some((sk) => sk.includes(token))) score += 8;
    if (meta.descLower.includes(token)) score += 2;
  }

  return score;
}

export interface JobSearchResultEnvelope {
  items: JobWithUserContext[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  facets: {
    industries: Array<{ slug: string; nameVi: string; count: number }>;
    provinces: Array<{ code: string; name: string; count: number }>;
    skills: Array<{ slug: string; name: string; count: number }>;
    dataTierSummary: {
      totalCount: number;
      realCount: number;
      sampleCount: number;
    };
  };
  lastUpdatedAt: string;
}

let cachedFacetsSnapshot: {
  cacheKey: string;
  activeJobs: EnrichedJobPosting[];
  byIdMap: Map<string, EnrichedJobPosting>;
  facets: JobSearchResultEnvelope['facets'];
} | null = null;

function getCachedActiveJobsAndFacets(dbState: ReturnType<typeof loadJobDatabaseState>) {
  const cacheKey = `${dbState.jobs.length}|${dbState.lastUpdatedAt}`;
  if (cachedFacetsSnapshot && cachedFacetsSnapshot.cacheKey === cacheKey) {
    return cachedFacetsSnapshot;
  }

  const activeJobs: EnrichedJobPosting[] = [];
  const byIdMap = new Map<string, EnrichedJobPosting>();
  let realCount = 0;
  let sampleCount = 0;
  const industryCounts = new Map<string, number>();
  const provinceCounts = new Map<string, { name: string; count: number }>();
  const skillCounts = new Map<string, { name: string; count: number }>();

  for (const job of dbState.jobs) {
    byIdMap.set(job.id, job);
    if (job.status !== 'ACTIVE') continue;
    activeJobs.push(job);

    if (job.data_tier === 'SAMPLE') sampleCount++;
    else realCount++;

    industryCounts.set(
      job.industry_slug,
      (industryCounts.get(job.industry_slug) ?? 0) + 1
    );

    const prevProv = provinceCounts.get(job.province_code);
    provinceCounts.set(job.province_code, {
      name: job.province_name,
      count: (prevProv?.count ?? 0) + 1,
    });

    for (const sk of job.skills) {
      const prevSk = skillCounts.get(sk.slug);
      skillCounts.set(sk.slug, {
        name: sk.canonicalName,
        count: (prevSk?.count ?? 0) + 1,
      });
    }
  }

  const facets: JobSearchResultEnvelope['facets'] = {
    industries: SEED_INDUSTRIES.map((ind) => ({
      slug: ind.slug,
      nameVi: ind.nameVi,
      count: industryCounts.get(ind.slug) ?? 0,
    })),
    provinces: [
      ...VIETNAM_PROVINCES.map((p) => ({
        code: p.code,
        name: p.name,
        count: provinceCounts.get(p.code)?.count ?? 0,
      })).filter((p) => p.count > 0),
      ...(provinceCounts.has('REMOTE')
        ? [
            {
              code: 'REMOTE',
              name: 'Làm việc từ xa (Remote)',
              count: provinceCounts.get('REMOTE')?.count ?? 0,
            },
          ]
        : []),
    ],
    skills: Array.from(skillCounts.entries())
      .map(([slug, val]) => ({ slug, name: val.name, count: val.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 18),
    dataTierSummary: {
      totalCount: activeJobs.length,
      realCount,
      sampleCount,
    },
  };

  cachedFacetsSnapshot = { cacheKey, activeJobs, byIdMap, facets };
  return cachedFacetsSnapshot;
}

export function searchAndFilterJobs(
  rawQuery: Partial<JobSearchQuery>,
  userId: string = 'local-user'
): JobSearchResultEnvelope {
  const query = JobSearchQuerySchema.parse(rawQuery);
  const dbState = loadJobDatabaseState();
  const { activeJobs, facets } = getCachedActiveJobsAndFacets(dbState);

  const savedEntries = loadSavedJobsStore().filter(
    (s) => s.user_id === userId
  );
  const savedMap = new Map<string, SavedJobEntry>();
  for (const entry of savedEntries) {
    savedMap.set(entry.job_id, entry);
  }

  const querySourceUpper = query.sourceCode ? query.sourceCode.toUpperCase() : '';
  const querySkillLower = query.skill ? query.skill.toLowerCase() : '';
  const searchTokens = query.q
    ? query.q
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 0)
    : [];
  const scoreMap = searchTokens.length > 0 ? new Map<string, number>() : null;

  // Apply multi-dimensional filters
  const nowMs = Date.now();
  const filtered = activeJobs.filter((job) => {
    if (query.dataTierFilter === 'REAL_ONLY' && job.data_tier === 'SAMPLE') {
      return false;
    }
    if (query.dataTierFilter === 'SAMPLE_ONLY' && job.data_tier !== 'SAMPLE') {
      return false;
    }
    if (querySourceUpper && job.source_code.toUpperCase() !== querySourceUpper) {
      return false;
    }
    if (query.industry && job.industry_slug !== query.industry) {
      return false;
    }
    if (query.province && job.province_code !== query.province) {
      return false;
    }
    if (
      query.seniority &&
      job.seniority_level !== (query.seniority as SeniorityLevel)
    ) {
      return false;
    }
    if (
      query.employmentType &&
      job.employment_type !== (query.employmentType as EmploymentType)
    ) {
      return false;
    }
    if (query.workMode && job.work_mode !== (query.workMode as WorkMode)) {
      return false;
    }
    if (querySkillLower) {
      const meta = getIndexedJobMeta(job);
      if (
        !meta.skillSlugsLower.includes(querySkillLower) &&
        !meta.skillNamesLower.includes(querySkillLower)
      ) {
        return false;
      }
    }
    if (query.salaryMinMillion && query.salaryMinMillion > 0) {
      const thresholdVnd = query.salaryMinMillion * 1_000_000;
      const jobMaxOrMin =
        job.salary_max_vnd_monthly ?? job.salary_min_vnd_monthly;
      if (!job.is_salary_disclosed || !jobMaxOrMin || jobMaxOrMin < thresholdVnd) {
        return false;
      }
    }
    if (
      query.experienceMaxYears !== undefined &&
      job.experience_min_years !== null &&
      job.experience_min_years > query.experienceMaxYears
    ) {
      return false;
    }
    if (query.postedWithinDays && query.postedWithinDays > 0) {
      const postedMs = getIndexedJobMeta(job).postedMs;
      if (postedMs > 0) {
        const diffDays = (nowMs - postedMs) / 86_400_000;
        if (diffDays > query.postedWithinDays) {
          return false;
        }
      }
    }
    if (searchTokens.length > 0) {
      const score = computeRelevanceScore(job, searchTokens);
      if (score <= 0) return false;
      scoreMap!.set(job.id, score);
    }

    return true;
  });

  // Sort results using pre-parsed timestamps & cached relevance scores
  const sorted =
    query.sortBy === 'posted_date' && searchTokens.length === 0
      ? filtered
      : [...filtered].sort((a, b) => {
          if (query.sortBy === 'salary_desc') {
            const salA =
              a.salary_max_vnd_monthly ?? a.salary_min_vnd_monthly ?? -1;
            const salB =
              b.salary_max_vnd_monthly ?? b.salary_min_vnd_monthly ?? -1;
            if (salB !== salA) return salB - salA;
          }

          if (scoreMap) {
            const scoreDiff =
              (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0);
            if (scoreDiff !== 0) return scoreDiff;
          }

          return getIndexedJobMeta(b).postedMs - getIndexedJobMeta(a).postedMs;
        });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const safePage = Math.min(query.page, totalPages);
  const startIdx = (safePage - 1) * query.limit;
  const pagedItems = sorted.slice(startIdx, startIdx + query.limit).map((job) => {
    const saved = savedMap.get(job.id) ?? null;
    return {
      ...job,
      is_saved: Boolean(saved),
      saved_entry: saved,
    };
  });

  return {
    items: pagedItems,
    pagination: {
      page: safePage,
      limit: query.limit,
      total,
      totalPages,
    },
    facets,
    lastUpdatedAt: dbState.lastUpdatedAt,
  };
}

export function getJobDetailById(
  jobId: string,
  userId: string = 'local-user'
): JobWithUserContext | null {
  const dbState = loadJobDatabaseState();
  const { byIdMap } = getCachedActiveJobsAndFacets(dbState);
  const job = byIdMap.get(jobId) ?? dbState.jobs.find((j) => j.id === jobId);
  if (!job) return null;

  const saved =
    loadSavedJobsStore().find(
      (s) => s.user_id === userId && s.job_id === jobId
    ) ?? null;

  return {
    ...job,
    is_saved: Boolean(saved),
    saved_entry: saved,
  };
}

export function upsertSavedJob(params: {
  userId: string;
  jobId: string;
  applicationStatus?: ApplicationStatus;
  notes?: string;
}): SavedJobEntry {
  const all = loadSavedJobsStore();
  const nowIso = new Date().toISOString();
  const sanitizedNotes =
    params.notes !== undefined
      ? sanitizeUntrustedInput(params.notes)
      : undefined;
  const existingIdx = all.findIndex(
    (s) => s.user_id === params.userId && s.job_id === params.jobId
  );

  if (existingIdx >= 0) {
    const current = all[existingIdx]!;
    const nextStatus = params.applicationStatus ?? current.application_status;
    const updated: SavedJobEntry = {
      ...current,
      application_status: nextStatus,
      notes: sanitizedNotes !== undefined ? sanitizedNotes : current.notes,
      applied_at:
        nextStatus === 'APPLIED' && !current.applied_at
          ? nowIso
          : current.applied_at,
      status_updated_at:
        nextStatus !== current.application_status
          ? nowIso
          : current.status_updated_at,
      updated_at: nowIso,
    };
    all[existingIdx] = updated;
    saveSavedJobsStore(all);
    return updated;
  }

  const status = params.applicationStatus ?? 'SAVED';
  const created: SavedJobEntry = {
    id: crypto.randomUUID(),
    user_id: params.userId,
    job_id: params.jobId,
    application_status: status,
    notes: sanitizedNotes ?? '',
    applied_at: status === 'APPLIED' ? nowIso : null,
    status_updated_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  };

  all.unshift(created);
  saveSavedJobsStore(all);
  return created;
}

export function removeSavedJob(params: {
  userId: string;
  jobId: string;
}): boolean {
  const all = loadSavedJobsStore();
  const filtered = all.filter(
    (s) => !(s.user_id === params.userId && s.job_id === params.jobId)
  );
  if (filtered.length === all.length) return false;
  saveSavedJobsStore(filtered);
  return true;
}

export function listSavedJobsWithDetails(
  userId: string = 'local-user'
): Array<{
  saved: SavedJobEntry;
  job: EnrichedJobPosting;
}> {
  const dbState = loadJobDatabaseState();
  const jobMap = new Map<string, EnrichedJobPosting>();
  for (const job of dbState.jobs) {
    jobMap.set(job.id, job);
  }

  const userSaved = loadSavedJobsStore().filter((s) => s.user_id === userId);
  const results: Array<{ saved: SavedJobEntry; job: EnrichedJobPosting }> = [];

  for (const saved of userSaved) {
    const job = jobMap.get(saved.job_id);
    if (job) {
      results.push({ saved, job });
    }
  }

  return results;
}

export function getCanonicalSkillsCatalog() {
  return CANONICAL_SKILLS_DICTIONARY;
}
