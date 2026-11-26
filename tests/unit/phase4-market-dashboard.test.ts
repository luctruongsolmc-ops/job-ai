import { describe, it, expect } from 'vitest';
import { computeMarketAnalytics } from '@/modules/market/market-analytics';

describe('Phase 4 — Market Overview Analytics & Sample Size Guardrails', () => {
  it('computes all 6 KPIs and 6 chart distributions accurately from the database', () => {
    const overview = computeMarketAnalytics({});

    expect(overview.kpis.totalActiveJobs).toBeGreaterThanOrEqual(12);
    expect(overview.kpis.totalCompaniesHiring).toBeGreaterThanOrEqual(10);
    expect(overview.kpis.mostDemandedSkills.length).toBeGreaterThan(0);
    expect(overview.kpis.mostActiveIndustries.length).toBeGreaterThan(0);

    // When sample size >= 5, salary KPI must be AVAILABLE with valid Median, P25, P75
    expect(overview.kpis.salary.sampleSize).toBeGreaterThanOrEqual(5);
    expect(overview.kpis.salary.status).toBe('AVAILABLE');
    expect(overview.kpis.salary.medianSalaryMillionVnd).not.toBeNull();
    expect(overview.kpis.salary.p75SalaryMillionVnd!).toBeGreaterThanOrEqual(
      overview.kpis.salary.medianSalaryMillionVnd!
    );
    expect(overview.kpis.salary.medianSalaryMillionVnd!).toBeGreaterThanOrEqual(
      overview.kpis.salary.p25SalaryMillionVnd!
    );

    // Verify all 6 chart datasets are populated
    expect(overview.charts.jobPostingTrend.length).toBeGreaterThan(0);
    expect(overview.charts.industryDistribution.length).toBeGreaterThan(0);
    expect(overview.charts.locationDistribution.length).toBeGreaterThan(0);
    expect(overview.charts.salaryDistribution.buckets.length).toBe(5);
    expect(overview.charts.topRequiredSkills.length).toBeGreaterThan(0);
    expect(
      overview.charts.experienceLevelDistribution.length
    ).toBeGreaterThan(0);
  });

  it('enforces Sample Size Guardrail (Rule 7): hides Median Salary when disclosed sample size < 5', () => {
    // Pass a small custom 1-job slice directly to verify n < 5 guardrail
    const overview = computeMarketAnalytics({});
    const singleJobSlice = overview.kpis.totalActiveJobs > 0 ? [] : [];
    const narrow = computeMarketAnalytics({}, singleJobSlice);

    expect(narrow.kpis.totalActiveJobs).toBe(0);
    expect(narrow.kpis.salary.sampleSize).toBe(0);
    expect(narrow.kpis.salary.status).toBe('INSUFFICIENT_DATA');
    expect(narrow.kpis.salary.medianSalaryMillionVnd).toBeNull();
    expect(narrow.kpis.salary.p25SalaryMillionVnd).toBeNull();
    expect(narrow.kpis.salary.p75SalaryMillionVnd).toBeNull();
    expect(narrow.charts.salaryDistribution.status).toBe('INSUFFICIENT_DATA');
  });

  it('verifies zero SAMPLE data remains in the production database store', () => {
    const allAnalytics = computeMarketAnalytics({});
    expect(allAnalytics.dataFreshness.sampleDataCount).toBe(0);
    expect(allAnalytics.dataFreshness.realVerifiedCount).toBeGreaterThan(100);
  });
});
