// ============================================================================
// MARKET INTELLIGENCE & ANALYTICS ENGINE — JOBINTEL AI
// Computes all 6 KPIs and 6 analytical chart distributions directly from the
// persistent job database store, enforcing strict Sample Size Guardrails (n >= 5)
// and Data Provenance distinction (Real/Verified vs Sample Data).
// ============================================================================

import { z } from 'zod';
import {
  loadJobDatabaseState,
  type EnrichedJobPosting,
} from '@/modules/ingestion/pipeline';
import { getServerConfig } from '@/lib/config/env';

export const MarketFilterSchema = z.object({
  dateRangeDays: z.coerce.number().int().min(0).optional().default(0),
  industry: z.string().trim().optional().default(''),
  category: z.string().trim().optional().default(''),
  province: z.string().trim().optional().default(''),
  seniority: z.string().trim().optional().default(''),
  employmentType: z.string().trim().optional().default(''),
  sourceCode: z.string().trim().optional().default(''),
  dataTierFilter: z
    .enum(['ALL', 'REAL_ONLY', 'SAMPLE_ONLY'])
    .optional()
    .default('ALL'),
});

export type MarketFilterInput = z.infer<typeof MarketFilterSchema>;

export interface SalaryKpiSummary {
  status: 'AVAILABLE' | 'INSUFFICIENT_DATA';
  sampleSize: number;
  minRequiredSampleSize: number;
  medianSalaryMillionVnd: number | null;
  averageSalaryMillionVnd: number | null;
  p25SalaryMillionVnd: number | null;
  p75SalaryMillionVnd: number | null;
  currency: 'VND';
  period: 'MONTHLY';
}

export interface MarketOverviewAnalytics {
  filtersApplied: MarketFilterInput;
  dataFreshness: {
    lastUpdatedAt: string;
    totalFilteredJobs: number;
    realVerifiedCount: number;
    sampleDataCount: number;
    dominantDataMode: 'REAL_DOMINANT' | 'SAMPLE_DOMINANT' | 'EMPTY';
  };
  kpis: {
    totalActiveJobs: number;
    newJobsThisWeek: number;
    totalCompaniesHiring: number;
    salary: SalaryKpiSummary;
    mostDemandedSkills: Array<{
      skillId: string;
      name: string;
      slug: string;
      category: string;
      count: number;
      sharePercent: number;
    }>;
    mostActiveIndustries: Array<{
      slug: string;
      nameVi: string;
      count: number;
      sharePercent: number;
    }>;
  };
  charts: {
    jobPostingTrend: Array<{
      date: string;
      label: string;
      jobCount: number;
    }>;
    industryDistribution: Array<{
      industrySlug: string;
      industryName: string;
      jobCount: number;
      companyCount: number;
      sharePercent: number;
    }>;
    locationDistribution: Array<{
      provinceCode: string;
      provinceName: string;
      jobCount: number;
      onsiteCount: number;
      hybridCount: number;
      remoteCount: number;
      sharePercent: number;
    }>;
    salaryDistribution: {
      status: 'AVAILABLE' | 'INSUFFICIENT_DATA';
      sampleSize: number;
      minRequiredSampleSize: number;
      buckets: Array<{
        bucketLabel: string;
        minMillion: number;
        maxMillion: number | null;
        jobCount: number;
      }>;
      byExperienceLevel: Array<{
        seniority: string;
        sampleSize: number;
        medianMillionVnd: number | null;
        status: 'AVAILABLE' | 'INSUFFICIENT_SAMPLE';
      }>;
    };
    topRequiredSkills: Array<{
      skillId: string;
      name: string;
      slug: string;
      category: string;
      jobCount: number;
      demandPercent: number;
    }>;
    experienceLevelDistribution: Array<{
      seniority: string;
      jobCount: number;
      sharePercent: number;
    }>;
  };
}

function computePercentile(sortedValues: number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0]!;
  const pos = (sortedValues.length - 1) * percentile;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lower = sortedValues[base]!;
  const upper = sortedValues[base + 1] ?? lower;
  return Number((lower + rest * (upper - lower)).toFixed(1));
}

export function filterJobsForMarket(
  allJobs: EnrichedJobPosting[],
  filter: MarketFilterInput
): EnrichedJobPosting[] {
  const nowMs = Date.now();

  return allJobs.filter((job) => {
    if (job.status !== 'ACTIVE') return false;

    if (filter.dataTierFilter === 'REAL_ONLY' && job.data_tier === 'SAMPLE') {
      return false;
    }
    if (filter.dataTierFilter === 'SAMPLE_ONLY' && job.data_tier !== 'SAMPLE') {
      return false;
    }

    if (
      filter.sourceCode &&
      job.source_code.toUpperCase() !== filter.sourceCode.toUpperCase()
    ) {
      return false;
    }

    if (filter.industry && job.industry_slug !== filter.industry) {
      return false;
    }

    if (
      filter.category &&
      job.category_name.toLowerCase() !== filter.category.toLowerCase()
    ) {
      return false;
    }

    if (filter.province && job.province_code !== filter.province) {
      return false;
    }

    if (filter.seniority && job.seniority_level !== filter.seniority) {
      return false;
    }

    if (
      filter.employmentType &&
      job.employment_type !== filter.employmentType
    ) {
      return false;
    }

    if (filter.dateRangeDays && filter.dateRangeDays > 0) {
      const postedMs = Date.parse(job.posted_date);
      if (!Number.isNaN(postedMs)) {
        const ageDays = (nowMs - postedMs) / (1000 * 60 * 60 * 24);
        if (ageDays > filter.dateRangeDays) {
          return false;
        }
      }
    }

    return true;
  });
}

export function getMidpointSalaryMillionVnd(
  job: EnrichedJobPosting
): number | null {
  if (!job.is_salary_disclosed) return null;
  const min = job.salary_min_vnd_monthly;
  const max = job.salary_max_vnd_monthly;

  let vnd: number | null = null;
  if (min !== null && max !== null) {
    vnd = (min + max) / 2;
  } else if (max !== null) {
    vnd = max;
  } else if (min !== null) {
    vnd = min;
  }

  if (vnd === null || vnd <= 0) return null;
  return Number((vnd / 1_000_000).toFixed(1));
}

const marketAnalyticsCache = new Map<
  string,
  { stateSignature: string; createdAtMs: number; result: MarketOverviewAnalytics }
>();

export function computeMarketAnalytics(
  rawFilter: Partial<MarketFilterInput> = {},
  customJobs?: EnrichedJobPosting[]
): MarketOverviewAnalytics {
  const filter = MarketFilterSchema.parse(rawFilter);
  const config = getServerConfig();
  const minSalarySampleSize = config.minSalarySampleSize || 5;

  const dbState = loadJobDatabaseState();
  const stateSignature = `${dbState.jobs.length}|${dbState.lastUpdatedAt}|${minSalarySampleSize}`;
  const filterCacheKey = !customJobs
    ? `${filter.dateRangeDays}|${filter.industry}|${filter.category}|${filter.province}|${filter.seniority}|${filter.employmentType}|${filter.sourceCode}|${filter.dataTierFilter}`
    : null;

  if (filterCacheKey) {
    const hit = marketAnalyticsCache.get(filterCacheKey);
    if (
      hit &&
      hit.stateSignature === stateSignature &&
      Date.now() - hit.createdAtMs < 60_000
    ) {
      return hit.result;
    }
  }

  const sourceJobs = customJobs ?? dbState.jobs;
  const jobs = filterJobsForMarket(sourceJobs, filter);

  const totalActiveJobs = jobs.length;
  const realVerifiedCount = jobs.filter((j) => j.data_tier !== 'SAMPLE').length;
  const sampleDataCount = jobs.filter((j) => j.data_tier === 'SAMPLE').length;

  // Determine Reference Latest Date in dataset so "New Jobs This Week" works consistently
  const maxPostedMs = jobs.reduce((max, j) => {
    const t = Date.parse(j.posted_date);
    return !Number.isNaN(t) && t > max ? t : max;
  }, Date.now());

  const newJobsThisWeek = jobs.filter((j) => {
    const t = Date.parse(j.posted_date);
    if (Number.isNaN(t)) return false;
    const diffDays = (maxPostedMs - t) / (1000 * 60 * 60 * 24);
    return diffDays <= 7;
  }).length;

  const uniqueCompanies = new Set(jobs.map((j) => j.company_slug));
  const totalCompaniesHiring = uniqueCompanies.size;

  // Salary KPI with Sample Size Guardrail (n >= minSalarySampleSize)
  const salaryMidpointsMillion = jobs
    .map(getMidpointSalaryMillionVnd)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  const salarySampleSize = salaryMidpointsMillion.length;
  const isSalarySufficient = salarySampleSize >= minSalarySampleSize;

  const salaryKpi: SalaryKpiSummary = isSalarySufficient
    ? {
        status: 'AVAILABLE',
        sampleSize: salarySampleSize,
        minRequiredSampleSize: minSalarySampleSize,
        medianSalaryMillionVnd: computePercentile(salaryMidpointsMillion, 0.5),
        averageSalaryMillionVnd: Number(
          (
            salaryMidpointsMillion.reduce((acc, v) => acc + v, 0) /
            salarySampleSize
          ).toFixed(1)
        ),
        p25SalaryMillionVnd: computePercentile(salaryMidpointsMillion, 0.25),
        p75SalaryMillionVnd: computePercentile(salaryMidpointsMillion, 0.75),
        currency: 'VND',
        period: 'MONTHLY',
      }
    : {
        status: 'INSUFFICIENT_DATA',
        sampleSize: salarySampleSize,
        minRequiredSampleSize: minSalarySampleSize,
        medianSalaryMillionVnd: null,
        averageSalaryMillionVnd: null,
        p25SalaryMillionVnd: null,
        p75SalaryMillionVnd: null,
        currency: 'VND',
        period: 'MONTHLY',
      };

  // Skill Aggregations
  const skillCounter = new Map<
    string,
    { skillId: string; name: string; slug: string; category: string; count: number }
  >();
  for (const job of jobs) {
    for (const sk of job.skills) {
      const existing = skillCounter.get(sk.skillId);
      if (existing) {
        existing.count += 1;
      } else {
        skillCounter.set(sk.skillId, {
          skillId: sk.skillId,
          name: sk.canonicalName,
          slug: sk.slug,
          category: sk.category,
          count: 1,
        });
      }
    }
  }

  const sortedSkills = Array.from(skillCounter.values()).sort(
    (a, b) => b.count - a.count
  );

  const mostDemandedSkills = sortedSkills.slice(0, 6).map((sk) => ({
    ...sk,
    sharePercent:
      totalActiveJobs > 0
        ? Number(((sk.count / totalActiveJobs) * 100).toFixed(1))
        : 0,
  }));

  const topRequiredSkills = sortedSkills.slice(0, 12).map((sk) => ({
    skillId: sk.skillId,
    name: sk.name,
    slug: sk.slug,
    category: sk.category,
    jobCount: sk.count,
    demandPercent:
      totalActiveJobs > 0
        ? Number(((sk.count / totalActiveJobs) * 100).toFixed(1))
        : 0,
  }));

  // Industry Distribution
  const industryMap = new Map<
    string,
    { nameVi: string; jobCount: number; companies: Set<string> }
  >();
  for (const job of jobs) {
    const existing = industryMap.get(job.industry_slug);
    if (existing) {
      existing.jobCount += 1;
      existing.companies.add(job.company_slug);
    } else {
      industryMap.set(job.industry_slug, {
        nameVi: job.industry_name_vi,
        jobCount: 1,
        companies: new Set([job.company_slug]),
      });
    }
  }

  const industryDistribution = Array.from(industryMap.entries())
    .map(([industrySlug, val]) => ({
      industrySlug,
      industryName: val.nameVi,
      jobCount: val.jobCount,
      companyCount: val.companies.size,
      sharePercent:
        totalActiveJobs > 0
          ? Number(((val.jobCount / totalActiveJobs) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.jobCount - a.jobCount);

  const mostActiveIndustries = industryDistribution.slice(0, 4).map((ind) => ({
    slug: ind.industrySlug,
    nameVi: ind.industryName,
    count: ind.jobCount,
    sharePercent: ind.sharePercent,
  }));

  // Location Distribution
  const locationMap = new Map<
    string,
    {
      provinceName: string;
      jobCount: number;
      onsiteCount: number;
      hybridCount: number;
      remoteCount: number;
    }
  >();
  for (const job of jobs) {
    const existing = locationMap.get(job.province_code) ?? {
      provinceName: job.province_name,
      jobCount: 0,
      onsiteCount: 0,
      hybridCount: 0,
      remoteCount: 0,
    };
    existing.jobCount += 1;
    if (job.work_mode === 'ONSITE') existing.onsiteCount += 1;
    if (job.work_mode === 'HYBRID') existing.hybridCount += 1;
    if (job.work_mode === 'REMOTE') existing.remoteCount += 1;
    locationMap.set(job.province_code, existing);
  }

  const locationDistribution = Array.from(locationMap.entries())
    .map(([provinceCode, val]) => ({
      provinceCode,
      provinceName: val.provinceName,
      jobCount: val.jobCount,
      onsiteCount: val.onsiteCount,
      hybridCount: val.hybridCount,
      remoteCount: val.remoteCount,
      sharePercent:
        totalActiveJobs > 0
          ? Number(((val.jobCount / totalActiveJobs) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.jobCount - a.jobCount);

  // Job Posting Trend by Date
  const trendMap = new Map<string, number>();
  for (const job of jobs) {
    const dateKey = job.posted_date.slice(0, 10);
    trendMap.set(dateKey, (trendMap.get(dateKey) ?? 0) + 1);
  }
  const jobPostingTrend = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, jobCount]) => ({
      date,
      label: date.slice(5).replace('-', '/'),
      jobCount,
    }));

  // Salary Distribution Histogram Buckets (in Million VND/month)
  const BUCKET_DEFS = [
    { bucketLabel: 'Dưới 20M', minMillion: 0, maxMillion: 20 },
    { bucketLabel: '20M - 30M', minMillion: 20, maxMillion: 30 },
    { bucketLabel: '30M - 45M', minMillion: 30, maxMillion: 45 },
    { bucketLabel: '45M - 60M', minMillion: 45, maxMillion: 60 },
    { bucketLabel: 'Trên 60M', minMillion: 60, maxMillion: null },
  ];

  const buckets = BUCKET_DEFS.map((b) => {
    const count = salaryMidpointsMillion.filter((val) => {
      if (b.maxMillion === null) return val >= b.minMillion;
      return val >= b.minMillion && val < b.maxMillion;
    }).length;
    return {
      ...b,
      jobCount: count,
    };
  });

  // Experience Level Distribution & Salary by Seniority
  const seniorityOrder = [
    'INTERN',
    'FRESHER',
    'JUNIOR',
    'MIDDLE',
    'SENIOR',
    'LEAD',
    'MANAGER',
    'DIRECTOR',
  ];
  const seniorityCountMap = new Map<string, number>();
  const senioritySalariesMap = new Map<string, number[]>();

  for (const job of jobs) {
    seniorityCountMap.set(
      job.seniority_level,
      (seniorityCountMap.get(job.seniority_level) ?? 0) + 1
    );
    const mid = getMidpointSalaryMillionVnd(job);
    if (mid !== null) {
      const list = senioritySalariesMap.get(job.seniority_level) ?? [];
      list.push(mid);
      senioritySalariesMap.set(job.seniority_level, list);
    }
  }

  const experienceLevelDistribution = seniorityOrder
    .filter((level) => (seniorityCountMap.get(level) ?? 0) > 0)
    .map((seniority) => {
      const jobCount = seniorityCountMap.get(seniority) ?? 0;
      return {
        seniority,
        jobCount,
        sharePercent:
          totalActiveJobs > 0
            ? Number(((jobCount / totalActiveJobs) * 100).toFixed(1))
            : 0,
      };
    });

  const byExperienceLevel = seniorityOrder
    .filter((level) => (seniorityCountMap.get(level) ?? 0) > 0)
    .map((seniority) => {
      const vals = (senioritySalariesMap.get(seniority) ?? []).sort(
        (a, b) => a - b
      );
      const hasEnough = vals.length >= 2;
      return {
        seniority,
        sampleSize: vals.length,
        medianMillionVnd: hasEnough ? computePercentile(vals, 0.5) : null,
        status: (hasEnough ? 'AVAILABLE' : 'INSUFFICIENT_SAMPLE') as
          | 'AVAILABLE'
          | 'INSUFFICIENT_SAMPLE',
      };
    });

  const dominantDataMode =
    totalActiveJobs === 0
      ? 'EMPTY'
      : realVerifiedCount >= sampleDataCount
      ? 'REAL_DOMINANT'
      : 'SAMPLE_DOMINANT';

  const result: MarketOverviewAnalytics = {
    filtersApplied: filter,
    dataFreshness: {
      lastUpdatedAt: dbState.lastUpdatedAt,
      totalFilteredJobs: totalActiveJobs,
      realVerifiedCount,
      sampleDataCount,
      dominantDataMode,
    },
    kpis: {
      totalActiveJobs,
      newJobsThisWeek,
      totalCompaniesHiring,
      salary: salaryKpi,
      mostDemandedSkills,
      mostActiveIndustries,
    },
    charts: {
      jobPostingTrend,
      industryDistribution,
      locationDistribution,
      salaryDistribution: {
        status: isSalarySufficient ? 'AVAILABLE' : 'INSUFFICIENT_DATA',
        sampleSize: salarySampleSize,
        minRequiredSampleSize: minSalarySampleSize,
        buckets,
        byExperienceLevel,
      },
      topRequiredSkills,
      experienceLevelDistribution,
    },
  };

  if (filterCacheKey) {
    if (marketAnalyticsCache.size >= 40) {
      marketAnalyticsCache.clear();
    }
    marketAnalyticsCache.set(filterCacheKey, {
      stateSignature,
      createdAtMs: Date.now(),
      result,
    });
  }

  return result;
}
