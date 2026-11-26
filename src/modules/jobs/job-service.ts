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

function computeRelevanceScore(job: EnrichedJobPosting, query: string): number {
  if (!query) return 0;
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);

  let score = 0;
  const titleLower = job.normalized_title.toLowerCase();
  const companyLower = job.company_name.toLowerCase();
  const skillNames = job.skills.map((s) => s.canonicalName.toLowerCase());
  const descLower = job.original_description.toLowerCase();

  for (const token of tokens) {
    if (titleLower.includes(token)) score += 10;
    if (companyLower.includes(token)) score += 7;
    if (skillNames.some((sk) => sk.includes(token))) score += 8;
    if (descLower.includes(token)) score += 2;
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

export function searchAndFilterJobs(
  rawQuery: Partial<JobSearchQuery>,
  userId: string = 'local-user'
): JobSearchResultEnvelope {
  const query = JobSearchQuerySchema.parse(rawQuery);
  const dbState = loadJobDatabaseState();
  const savedEntries = loadSavedJobsStore().filter(
    (s) => s.user_id === userId
  );
  const savedMap = new Map<string, SavedJobEntry>();
  for (const entry of savedEntries) {
    savedMap.set(entry.job_id, entry);
  }

  const activeJobs = dbState.jobs.filter((j) => j.status === 'ACTIVE');

  // Compute global facets before narrow filtering
  const realCount = activeJobs.filter((j) => j.data_tier !== 'SAMPLE').length;
  const sampleCount = activeJobs.filter((j) => j.data_tier === 'SAMPLE').length;

  const industryCounts = new Map<string, number>();
  const provinceCounts = new Map<string, { name: string; count: number }>();
  const skillCounts = new Map<string, { name: string; count: number }>();

  for (const job of activeJobs) {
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

  // Apply multi-dimensional filters
  const nowMs = Date.now();
  const filtered = activeJobs.filter((job) => {
    // 1. Data tier filter
    if (query.dataTierFilter === 'REAL_ONLY' && job.data_tier === 'SAMPLE') {
      return false;
    }
    if (query.dataTierFilter === 'SAMPLE_ONLY' && job.data_tier !== 'SAMPLE') {
      return false;
    }

    // 1b. Platform Source Code filter (TOPCV, VIETNAMWORKS, YBOX, JOBSGO, UPZI)
    if (
      query.sourceCode &&
      job.source_code.toUpperCase() !== query.sourceCode.toUpperCase()
    ) {
      return false;
    }

    // 2. Industry filter
    if (query.industry && job.industry_slug !== query.industry) {
      return false;
    }

    // 3. Province filter
    if (query.province && job.province_code !== query.province) {
      return false;
    }

    // 4. Seniority filter
    if (
      query.seniority &&
      job.seniority_level !== (query.seniority as SeniorityLevel)
    ) {
      return false;
    }

    // 5. Employment Type filter
    if (
      query.employmentType &&
      job.employment_type !== (query.employmentType as EmploymentType)
    ) {
      return false;
    }

    // 6. Work Mode filter
    if (query.workMode && job.work_mode !== (query.workMode as WorkMode)) {
      return false;
    }

    // 7. Canonical Skill filter
    if (
      query.skill &&
      !job.skills.some(
        (s) =>
          s.slug.toLowerCase() === query.skill.toLowerCase() ||
          s.canonicalName.toLowerCase() === query.skill.toLowerCase()
      )
    ) {
      return false;
    }

    // 8. Salary minimum filter (in Million VND/month)
    if (query.salaryMinMillion && query.salaryMinMillion > 0) {
      const thresholdVnd = query.salaryMinMillion * 1_000_000;
      const jobMaxOrMin =
        job.salary_max_vnd_monthly ?? job.salary_min_vnd_monthly;
      if (!job.is_salary_disclosed || !jobMaxOrMin || jobMaxOrMin < thresholdVnd) {
        return false;
      }
    }

    // 9. Experience max years filter
    if (
      query.experienceMaxYears !== undefined &&
      job.experience_min_years !== null &&
      job.experience_min_years > query.experienceMaxYears
    ) {
      return false;
    }

    // 10. Posted date filter
    if (query.postedWithinDays && query.postedWithinDays > 0) {
      const postedMs = Date.parse(job.posted_date);
      if (!Number.isNaN(postedMs)) {
        const diffDays = (nowMs - postedMs) / (1000 * 60 * 60 * 24);
        if (diffDays > query.postedWithinDays) {
          return false;
        }
      }
    }

    // 11. Full-text search across title, company, skills, and description
    if (query.q) {
      const score = computeRelevanceScore(job, query.q);
      if (score <= 0) return false;
    }

    return true;
  });

  // Sort results
  const sorted = [...filtered].sort((a, b) => {
    if (query.sortBy === 'salary_desc') {
      const salA = a.salary_max_vnd_monthly ?? a.salary_min_vnd_monthly ?? -1;
      const salB = b.salary_max_vnd_monthly ?? b.salary_min_vnd_monthly ?? -1;
      if (salB !== salA) return salB - salA;
    }

    if (query.q) {
      const scoreDiff =
        computeRelevanceScore(b, query.q) - computeRelevanceScore(a, query.q);
      if (scoreDiff !== 0) return scoreDiff;
    }

    return Date.parse(b.posted_date) - Date.parse(a.posted_date);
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
    facets: {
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
    },
    lastUpdatedAt: dbState.lastUpdatedAt,
  };
}

export function getJobDetailById(
  jobId: string,
  userId: string = 'local-user'
): JobWithUserContext | null {
  const dbState = loadJobDatabaseState();
  const job = dbState.jobs.find((j) => j.id === jobId);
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
