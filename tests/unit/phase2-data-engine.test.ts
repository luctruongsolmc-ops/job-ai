import { describe, it, expect } from 'vitest';
import { normalizeSalary } from '@/modules/ingestion/salary-normalizer';
import { normalizeLocation } from '@/modules/ingestion/location-normalizer';
import { normalizeJobTitle } from '@/modules/ingestion/title-normalizer';
import {
  normalizeSkillName,
  extractAndNormalizeSkillsFromList,
} from '@/modules/skills/skill-normalizer';
import {
  computeJobFingerprints,
  checkDuplicateAgainstExisting,
  canonicalizeJobUrl,
} from '@/modules/ingestion/deduplication';
import { parseCsvToObjects } from '@/modules/ingestion/csv-parser';
import {
  runIngestionPipelineOnRows,
  type PersistentJobDatabaseState,
} from '@/modules/ingestion/pipeline';
import { VIETNAM_SAMPLE_JOB_SEED } from '@/modules/ingestion/seed-data';

describe('Phase 2 — Salary Normalizer (Anti-Mixing & Anti-Fabrication)', () => {
  it('marks "Thỏa thuận" / "Negotiable" / "Cạnh tranh" as undisclosed with null values', () => {
    const res1 = normalizeSalary('Thỏa thuận');
    expect(res1.isSalaryDisclosed).toBe(false);
    expect(res1.salaryMin).toBeNull();
    expect(res1.salaryMax).toBeNull();
    expect(res1.salaryMinVndMonthly).toBeNull();

    const res2 = normalizeSalary('Lương cạnh tranh hấp dẫn');
    expect(res2.isSalaryDisclosed).toBe(false);
    expect(res2.salaryMin).toBeNull();
  });

  it('normalizes VND million range and detects GROSS/NET accurately', () => {
    const res = normalizeSalary('25 - 40 triệu VNĐ (GROSS)');
    expect(res.isSalaryDisclosed).toBe(true);
    expect(res.currency).toBe('VND');
    expect(res.salaryType).toBe('GROSS');
    expect(res.salaryMin).toBe(25_000_000);
    expect(res.salaryMax).toBe(40_000_000);
    expect(res.salaryMinVndMonthly).toBe(25_000_000);
    expect(res.salaryMaxVndMonthly).toBe(40_000_000);
  });

  it('normalizes USD monthly salaries and converts to monthly VND benchmark safely', () => {
    const res = normalizeSalary('$1,500 - $2,500/tháng (NET)', 25_000);
    expect(res.isSalaryDisclosed).toBe(true);
    expect(res.currency).toBe('USD');
    expect(res.salaryType).toBe('NET');
    expect(res.salaryMin).toBe(1500);
    expect(res.salaryMax).toBe(2500);
    expect(res.salaryMinVndMonthly).toBe(37_500_000);
    expect(res.salaryMaxVndMonthly).toBe(62_500_000);
  });

  it('handles upper-bound only ("Up to 35 triệu") without fabricating min salary', () => {
    const res = normalizeSalary('Tới 35 triệu');
    expect(res.isSalaryDisclosed).toBe(true);
    expect(res.salaryMin).toBeNull();
    expect(res.salaryMax).toBe(35_000_000);
  });
});

describe('Phase 2 — Vietnam Location & Title Normalizers', () => {
  it('maps HCMC, Hanoi, Da Nang and Remote districts to canonical province codes', () => {
    expect(normalizeLocation('Quận 1, TP.HCM').provinceCode).toBe('SG');
    expect(normalizeLocation('Cầu Giấy, Hà Nội').provinceCode).toBe('HN');
    expect(normalizeLocation('Hải Châu, Đà Nẵng').provinceCode).toBe('DN');
    expect(normalizeLocation('Yên Phong, Bắc Ninh').provinceCode).toBe('BN');

    const remote = normalizeLocation('Làm việc từ xa (Remote)');
    expect(remote.provinceCode).toBe('REMOTE');
    expect(remote.workMode).toBe('REMOTE');
  });

  it('strips promotional noise from job titles and detects seniority', () => {
    const norm = normalizeJobTitle(
      '[Urgent/Hot] Senior Backend Engineer (Golang) - Lương tới 45M'
    );
    expect(norm.normalizedTitle).toBe('Senior Backend Engineer (Golang)');
    expect(norm.seniorityLevel).toBe('SENIOR');

    const fresher = normalizeJobTitle('Fresher Data Analyst (SQL / Power BI)');
    expect(fresher.seniorityLevel).toBe('FRESHER');
  });
});

describe('Phase 2 — Canonical Skill Normalizer & Aliases', () => {
  it('maps aliases like ReactJS, React.js, TS, Postgres to identical Canonical Skills', () => {
    const r1 = normalizeSkillName('ReactJS');
    const r2 = normalizeSkillName('react.js');
    expect(r1?.skillId).toBe('sk-react');
    expect(r1?.canonicalName).toBe('React');
    expect(r1?.skillId).toBe(r2?.skillId);

    const pg = normalizeSkillName('Postgres');
    expect(pg?.canonicalName).toBe('PostgreSQL');

    const list = extractAndNormalizeSkillsFromList(
      'ReactJS, react.js, TypeScript, TS, Postgres, VAS'
    );
    // Deduplicates ReactJS & react.js, TypeScript & TS
    expect(list.map((s) => s.canonicalName)).toEqual([
      'React',
      'TypeScript',
      'PostgreSQL',
      'Kế toán VAS / IFRS',
    ]);
  });
});

describe('Phase 2 — Deterministic Deduplication & CSV Ingestion Pipeline', () => {
  it('strips tracking query parameters from canonical job URLs', () => {
    expect(
      canonicalizeJobUrl(
        'https://careers.example.vn/jobs/123/?utm_source=facebook&fbclid=xyz987'
      )
    ).toBe('https://careers.example.vn/jobs/123');
  });

  it('does NOT merge jobs that have identical titles but different companies or locations', () => {
    const jobA = {
      sourceCode: 'CSV',
      companyName: 'FPT Software',
      normalizedTitle: 'Senior Backend Engineer',
      provinceCode: 'HN',
      originalDescription: 'Phát triển hệ thống Backend với Golang và PostgreSQL.',
    };
    const jobB = {
      sourceCode: 'CSV',
      companyName: 'VNG Corporation',
      normalizedTitle: 'Senior Backend Engineer',
      provinceCode: 'SG',
      originalDescription: 'Phát triển hệ thống Backend với Golang và PostgreSQL.',
    };

    const fpA = computeJobFingerprints(jobA);
    const fpB = computeJobFingerprints(jobB);

    const dup = checkDuplicateAgainstExisting(jobB, fpB, [
      {
        id: 'job-a-id',
        sourceCode: 'CSV',
        externalId: null,
        originalUrl: null,
        contentHash: fpA.contentHash,
        dedupSignature: fpA.dedupSignature,
      },
    ]);

    expect(dup.isDuplicate).toBe(false);
  });

  it('ingests CSV rows, detects duplicates on second import, and validates errors', () => {
    const csv = `external_id,title,company,industry,location,salary,skills,description,url
TEST-01,"Senior Data Analyst",Techcombank,Tài chính - Ngân hàng,Hà Nội,25 - 35 triệu,"SQL, Power BI, Python","Phân tích dữ liệu ngân hàng bán lẻ và xây dựng dashboard quản trị.",https://careers.example.vn/jobs/t01
TEST-02,"Bad Row Missing JD",ACB Bank,Tài chính,TP.HCM,20 triệu,"SQL","Ngắn",https://careers.example.vn/jobs/t02`;

    const parsedRows = parseCsvToObjects(csv);
    expect(parsedRows.length).toBe(2);

    const emptyState: PersistentJobDatabaseState = {
      jobs: [],
      batches: [],
      history: [],
      lastUpdatedAt: new Date().toISOString(),
    };

    // First import: 1 valid row inserted, 1 invalid row failed (description < 10 chars)
    const firstRun = runIngestionPipelineOnRows({
      rawRows: parsedRows,
      existingState: emptyState,
      dataTier: 'CLEANED',
      sourceCode: 'CSV_IMPORT',
      sourceName: 'Unit Test CSV',
    });

    expect(firstRun.summary.batch.inserted_rows).toBe(1);
    expect(firstRun.summary.batch.failed_rows).toBe(1);
    expect(firstRun.summary.batch.duplicate_rows).toBe(0);

    // Second import with identical CSV: valid row must be detected as duplicate
    const secondRun = runIngestionPipelineOnRows({
      rawRows: parsedRows,
      existingState: firstRun.updatedState,
      dataTier: 'CLEANED',
      sourceCode: 'CSV_IMPORT',
      sourceName: 'Unit Test CSV',
    });

    expect(secondRun.summary.batch.inserted_rows).toBe(0);
    expect(secondRun.summary.batch.duplicate_rows).toBe(1);
    expect(secondRun.summary.duplicateDetails[0]?.reason).toBe('EXTERNAL_ID');
  });

  it('verifies all 12 Vietnam multi-industry sample seed records pass pipeline validation', () => {
    const emptyState: PersistentJobDatabaseState = {
      jobs: [],
      batches: [],
      history: [],
      lastUpdatedAt: new Date().toISOString(),
    };

    const seedRun = runIngestionPipelineOnRows({
      rawRows: VIETNAM_SAMPLE_JOB_SEED as unknown as Array<
        Record<string, unknown>
      >,
      existingState: emptyState,
      dataTier: 'SAMPLE',
      sourceCode: 'SAMPLE_SEED',
      sourceName: 'Seed Test',
    });

    expect(seedRun.summary.batch.inserted_rows).toBe(12);
    expect(seedRun.summary.batch.failed_rows).toBe(0);
    expect(
      seedRun.updatedState.jobs.every((j) => j.data_tier === 'SAMPLE')
    ).toBe(true);
  });
});
