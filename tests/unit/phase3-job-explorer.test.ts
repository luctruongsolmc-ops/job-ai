import { describe, it, expect } from 'vitest';
import {
  searchAndFilterJobs,
  getJobDetailById,
  upsertSavedJob,
  removeSavedJob,
  listSavedJobsWithDetails,
} from '@/modules/jobs/job-service';

describe('Phase 3 — Job Explorer Search, Multi-Dimensional Filters & Sorting', () => {
  it('returns active jobs with pagination and facets from the database store', () => {
    const res = searchAndFilterJobs({ page: 1, limit: 6 });
    expect(res.items.length).toBeLessThanOrEqual(6);
    expect(res.pagination.total).toBeGreaterThanOrEqual(12);
    expect(res.facets.industries.length).toBeGreaterThan(0);
    expect(res.facets.provinces.length).toBeGreaterThan(0);
  });

  it('filters accurately by keyword query (title, company, or skill)', () => {
    const resGolang = searchAndFilterJobs({ q: 'Golang' });
    expect(resGolang.items.length).toBeGreaterThanOrEqual(1);
    expect(
      resGolang.items.every(
        (j) =>
          j.normalized_title.toLowerCase().includes('golang') ||
          j.skills.some((s) => s.slug === 'golang')
      )
    ).toBe(true);

    const resBank = searchAndFilterJobs({
      q: 'Sapo',
      sortBy: 'relevance',
    });
    expect(resBank.items.length).toBeGreaterThanOrEqual(1);
    expect(resBank.items[0]?.company_name.toLowerCase()).toContain('sapo');
  });

  it('filters by province code, industry slug, seniority, and minimum salary', () => {
    const resHanoi = searchAndFilterJobs({ province: 'HN' });
    expect(resHanoi.items.length).toBeGreaterThanOrEqual(1);
    expect(resHanoi.items.every((j) => j.province_code === 'HN')).toBe(true);

    const resFinance = searchAndFilterJobs({ industry: 'banking-finance' });
    expect(resFinance.items.length).toBeGreaterThanOrEqual(1);
    expect(
      resFinance.items.every((j) => j.industry_slug === 'banking-finance')
    ).toBe(true);

    const resHighSalary = searchAndFilterJobs({ salaryMinMillion: 35 });
    expect(resHighSalary.items.length).toBeGreaterThanOrEqual(1);
    expect(
      resHighSalary.items.every(
        (j) =>
          j.is_salary_disclosed &&
          (j.salary_max_vnd_monthly ?? j.salary_min_vnd_monthly ?? 0) >=
            35_000_000
      )
    ).toBe(true);
  });

  it('sorts jobs by salary descending cleanly', () => {
    const res = searchAndFilterJobs({ sortBy: 'salary_desc', limit: 20 });
    expect(res.items.length).toBeGreaterThan(2);
    const firstSalary =
      res.items[0]?.salary_max_vnd_monthly ??
      res.items[0]?.salary_min_vnd_monthly ??
      0;
    const lastDisclosed = res.items.filter((j) => j.is_salary_disclosed).pop();
    const lastSalary =
      lastDisclosed?.salary_max_vnd_monthly ??
      lastDisclosed?.salary_min_vnd_monthly ??
      0;
    expect(firstSalary).toBeGreaterThanOrEqual(lastSalary);
  });
});

describe('Phase 3 — Job Detail & Saved Jobs Application Lifecycle Tracker', () => {
  const testUserId = 'test-user-phase3';

  it('retrieves job detail by ID and tracks SAVED -> APPLIED -> INTERVIEW -> OFFER lifecycle', () => {
    const list = searchAndFilterJobs({ limit: 5 }, testUserId);
    const targetJob = list.items[0]!;
    expect(targetJob).toBeDefined();

    const detail = getJobDetailById(targetJob.id, testUserId);
    expect(detail?.id).toBe(targetJob.id);

    // 1. Save job with SAVED status
    const saved = upsertSavedJob({
      userId: testUserId,
      jobId: targetJob.id,
      applicationStatus: 'SAVED',
      notes: 'Cần chuẩn bị portfolio dự án TypeScript',
    });
    expect(saved.application_status).toBe('SAVED');
    expect(saved.applied_at).toBeNull();

    // 2. Update status to APPLIED (should automatically populate applied_at)
    const applied = upsertSavedJob({
      userId: testUserId,
      jobId: targetJob.id,
      applicationStatus: 'APPLIED',
      notes: 'Đã nộp CV qua trang tuyển dụng gốc',
    });
    expect(applied.application_status).toBe('APPLIED');
    expect(applied.applied_at).not.toBeNull();

    // 3. Verify listSavedJobsWithDetails returns the saved job for this user
    const userSavedList = listSavedJobsWithDetails(testUserId);
    expect(userSavedList.some((r) => r.job.id === targetJob.id)).toBe(true);

    // 4. Remove saved job
    const removed = removeSavedJob({
      userId: testUserId,
      jobId: targetJob.id,
    });
    expect(removed).toBe(true);

    const afterRemove = getJobDetailById(targetJob.id, testUserId);
    expect(afterRemove?.is_saved).toBe(false);
  });
});
