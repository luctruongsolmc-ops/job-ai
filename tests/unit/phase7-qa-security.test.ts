import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  checkSlidingWindowRateLimit,
  resetRateLimiterBuckets,
  sanitizeUntrustedInput,
  sanitizeSafeUrl,
  sanitizeDeepPayload,
  isSafeExternalPublicUrl,
  sanitizeInternalRedirectPath,
  SECURITY_RESPONSE_HEADERS,
} from '@/lib/security/rate-limiter';
import {
  loadCareerStore,
  saveCareerStore,
  updateConfirmedCareerProfile,
  parseResumeTextToStructuredDraft,
  redactPersonalIdentifiers,
} from '@/modules/career/career-service';
import {
  upsertSavedJob,
  removeSavedJob,
} from '@/modules/jobs/job-service';
import {
  loadJobDatabaseState,
  runIngestionPipelineOnRows,
} from '@/modules/ingestion/pipeline';
import {
  runAndRecordJobMatch,
  getMatchReportById,
  loadMatchHistoryStore,
} from '@/modules/matching/matching-engine';
import {
  SUPER_ADMIN_EMAIL,
  isSuperAdminEmail,
} from '@/lib/security/auth-guard';

describe('Phase 7 — Security Rate Limiting & Untrusted Input Sanitization', () => {
  it('enforces sliding window rate limits on AI endpoints and returns retryAfterSeconds', () => {
    resetRateLimiterBuckets();
    const key = 'user-123:jd-analyze';
    const r1 = checkSlidingWindowRateLimit({
      key,
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 1000,
    });
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = checkSlidingWindowRateLimit({
      key,
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 2000,
    });
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    // 3rd request within window must be blocked
    const r3 = checkSlidingWindowRateLimit({
      key,
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 3000,
    });
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('sanitizes XSS script tags, iframe tags, inline event handlers, and null bytes', () => {
    const dirty =
      'Hello <script>fetch("http://evil.com")</script><img src=x onerror="alert(1)" /> World\u0000';
    const clean = sanitizeUntrustedInput(dirty);
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('onerror=');
    expect(clean).not.toContain('\u0000');
  });

  it('blocks advanced hacker XSS payloads across forms, comments, CV parser, and URLs, and enforces anti-clickjacking headers', () => {
    // 1. Obfuscated & unquoted XSS payloads
    const hackerPayloads = [
      '<svg/onload=alert(document.cookie)>',
      '<img src=1 onerror=alert(1)>',
      '<body onload=`fetch("//evil.com")`>',
      '<iframe src="&#x6a;avascript:alert(1)"></iframe>',
      '<object data="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="></object>',
      'j\nav\tascript:alert(document.domain)',
    ];

    for (const payload of hackerPayloads) {
      const sanitized = sanitizeUntrustedInput(payload);
      expect(sanitized).not.toMatch(/<(?:script|iframe|svg|img|body|object)/i);
      expect(sanitized).not.toMatch(/on(?:load|error|click)\s*=/i);
      expect(sanitized).not.toMatch(/javascript\s*:/i);
      expect(sanitized).not.toMatch(/data\s*:\s*text\/html/i);
    }

    // 2. Malicious URL protocol sanitization
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('&#x6a;avascript:alert(document.cookie)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeSafeUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeSafeUrl('https://vietnamworks.com/job-123')).toBe(
      'https://vietnamworks.com/job-123'
    );

    // 3. Stored XSS attack on Saved Job Notes/Comments
    const saved = upsertSavedJob({
      userId: 'hacker-test-user',
      jobId: 'test-job-xss',
      notes:
        'Ghi chú <script>evil()</script><img src=x onerror=alert(1)> phỏng vấn',
    });
    expect(saved.notes).toBe('Ghi chú  phỏng vấn');
    removeSavedJob({ userId: 'hacker-test-user', jobId: 'test-job-xss' });

    // 4. Stored XSS attack on Career Profile form & project URLs (using isolated tenant 'xss-audit-user')
    const updated = updateConfirmedCareerProfile(
      {
        fullName: 'Trương Quang Lực <script>alert(1)</script>',
        headline: 'Cost Accountant <img src=x onerror=alert(2)>',
        targetRole: 'Kế toán giá thành <svg onload=alert(3)>',
        currentSeniority: 'MIDDLE',
        totalExperienceYears: 2,
        highestEducation: 'BACHELOR',
        projectEntries: [
          {
            name: 'BOM System <iframe src="evil"></iframe>',
            role: 'Lead',
            technologies: ['Excel'],
            description: 'Mô tả dự án an toàn <script>hack()</script>',
            url: 'javascript:alert(document.cookie)',
          },
        ],
      },
      'xss-audit-user'
    );
    expect(updated.profile.full_name).toBe('Trương Quang Lực');
    expect(updated.profile.headline).toBe('Cost Accountant');
    expect(updated.profile.project_entries[0]?.name).toBe('BOM System');
    expect(updated.profile.project_entries[0]?.url).toBeNull();

    // 5. Stored XSS & javascript: URL attack on Job Ingestion Pipeline
    const existingState = loadJobDatabaseState();
    const { summary } = runIngestionPipelineOnRows({
      rawRows: [
        {
          title: 'Senior Dev <script>steal()</script>',
          companyName: 'TestCorp <img src=x onerror=alert(1)>',
          location: 'Hà Nội',
          salary: '30 triệu',
          description:
            'Mô tả công việc <svg/onload=alert(1)> chi tiết và an toàn.',
          originalUrl: 'javascript:alert(document.domain)',
        },
      ],
      existingState: { ...existingState, jobs: [] },
      dataTier: 'VERIFIED',
      sourceCode: 'XSS_TEST',
      sourceName: 'XSS Audit',
    });
    expect(summary.insertedJobs[0]?.original_title).toBe('Senior Dev');
    expect(summary.insertedJobs[0]?.company_name).toBe('TestCorp');
    expect(summary.insertedJobs[0]?.original_url).toBeNull();

    // 6. Anti-Clickjacking Headers verification
    expect(SECURITY_RESPONSE_HEADERS['X-Frame-Options']).toBe('DENY');
    expect(SECURITY_RESPONSE_HEADERS['Content-Security-Policy']).toContain(
      "frame-ancestors 'none'"
    );
    expect(SECURITY_RESPONSE_HEADERS['X-Content-Type-Options']).toBe('nosniff');

    // 7. Anti-SSRF Guard (SEC-04): blocks localhost, loopback, cloud metadata 169.254.169.254, and private RFC1918 IPs
    expect(isSafeExternalPublicUrl('http://127.0.0.1:3000/api/career/profile')).toBeNull();
    expect(isSafeExternalPublicUrl('http://localhost:8080/admin')).toBeNull();
    expect(
      isSafeExternalPublicUrl('http://169.254.169.254/latest/meta-data/iam')
    ).toBeNull();
    expect(isSafeExternalPublicUrl('http://10.0.0.1/internal')).toBeNull();
    expect(isSafeExternalPublicUrl('http://192.168.1.10/router')).toBeNull();
    expect(isSafeExternalPublicUrl('http://172.16.5.4/secret')).toBeNull();
    expect(isSafeExternalPublicUrl('http://[::1]:3000/')).toBeNull();
    expect(
      isSafeExternalPublicUrl('https://www.vietnamworks.com/ke-toan-123-jd')
    ).toBe('https://www.vietnamworks.com/ke-toan-123-jd');

    // 8. Open Redirect Guard (SEC-08): blocks external or protocol-relative redirects
    expect(sanitizeInternalRedirectPath('https://evil-phishing.com')).toBe(
      '/dashboard'
    );
    expect(sanitizeInternalRedirectPath('//evil-phishing.com')).toBe(
      '/dashboard'
    );
    expect(sanitizeInternalRedirectPath('/\\evil.com')).toBe('/dashboard');
    expect(sanitizeInternalRedirectPath('javascript:alert(1)')).toBe(
      '/dashboard'
    );
    expect(sanitizeInternalRedirectPath('/career/profile')).toBe(
      '/career/profile'
    );

    // 9. Multi-User Isolation & Anti-IDOR (SEC-01): User A and User B cannot access or overwrite each other's profiles or match reports
    updateConfirmedCareerProfile(
      {
        fullName: 'Nguyễn Văn A (User A)',
        currentSeniority: 'SENIOR',
        totalExperienceYears: 5,
        highestEducation: 'BACHELOR',
      },
      'user-a-uuid'
    );
    updateConfirmedCareerProfile(
      {
        fullName: 'Trần Thị B (User B)',
        currentSeniority: 'JUNIOR',
        totalExperienceYears: 1,
        highestEducation: 'BACHELOR',
      },
      'user-b-uuid'
    );

    const storeA = loadCareerStore('user-a-uuid');
    const storeB = loadCareerStore('user-b-uuid');
    expect(storeA.profile.full_name).toBe('Nguyễn Văn A (User A)');
    expect(storeB.profile.full_name).toBe('Trần Thị B (User B)');

    const sampleJob = loadJobDatabaseState().jobs[0]!;
    const reportA = runAndRecordJobMatch(sampleJob, 'user-a-uuid');
    expect(reportA.user_id).toBe('user-a-uuid');

    // User B attempting IDOR access on User A's match report must receive null
    expect(getMatchReportById(reportA.id, 'user-b-uuid')).toBeNull();
    expect(getMatchReportById(reportA.id, 'user-a-uuid')?.id).toBe(
      reportA.id
    );
    expect(
      loadMatchHistoryStore('user-b-uuid').some((r) => r.id === reportA.id)
    ).toBe(false);

    // 10. Spaced/Dotted Phone PII Redaction (SEC-06)
    const redactedPhone = redactPersonalIdentifiers(
      'SĐT liên hệ: 0912 345 678 hoặc +84 987.654.321'
    );
    expect(redactedPhone).not.toContain('0912 345 678');
    expect(redactedPhone).not.toContain('987.654.321');
    expect(redactedPhone).toContain('[PHONE_REDACTED]');

    // 11. System Admin RBAC Guard: Exclusively grants Admin role to truongluc10012004@gmail.com
    expect(SUPER_ADMIN_EMAIL).toBe('truongluc10012004@gmail.com');
    expect(isSuperAdminEmail('truongluc10012004@gmail.com')).toBe(true);
    expect(isSuperAdminEmail('  TRUONGLUC10012004@GMAIL.COM  ')).toBe(true);
    expect(isSuperAdminEmail('otheruser@gmail.com')).toBe(false);
    expect(isSuperAdminEmail('truongluc10012004@gmail.com.evil.com')).toBe(false);
    expect(isSuperAdminEmail(null)).toBe(false);
    expect(isSuperAdminEmail(undefined)).toBe(false);
  });
});

describe('Phase 7 — Row Level Security (RLS) Cross-User Isolation Audit', () => {
  const rlsSqlPath = path.resolve(
    __dirname,
    '../../supabase/migrations/0005_rls_and_storage_policies.sql'
  );
  const rlsSql = fs.readFileSync(rlsSqlPath, 'utf-8');

  it('enforces strict auth.uid() = user_id isolation across all private user tables', () => {
    const privateOwnerTables = [
      { table: 'user_profiles', clause: 'auth.uid() = id' },
      { table: 'resumes', clause: 'auth.uid() = user_id' },
      { table: 'resume_skills', clause: 'auth.uid() = user_id' },
      { table: 'user_skills', clause: 'auth.uid() = user_id' },
      { table: 'job_matches', clause: 'auth.uid() = user_id' },
      { table: 'saved_jobs', clause: 'auth.uid() = user_id' },
      { table: 'career_roadmaps', clause: 'auth.uid() = user_id' },
    ];

    for (const item of privateOwnerTables) {
      expect(rlsSql).toContain(`ON public.${item.table}`);
      expect(rlsSql).toContain(item.clause);
    }
  });

  it('enforces Private Storage bucket folder isolation for CV files', () => {
    expect(rlsSql).toContain(
      "bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text"
    );
  });
});

describe('Phase 7 — Complete Documentation & Sitemap Route Integrity Audit', () => {
  const rootDir = path.resolve(__dirname, '../..');

  it('verifies all 12 mandatory /docs files and 4 root documentation files exist', () => {
    const requiredDocs = [
      'docs/PRD.md',
      'docs/SITEMAP.md',
      'docs/ARCHITECTURE.md',
      'docs/DATABASE_SCHEMA.md',
      'docs/API_SPEC.md',
      'docs/AI_WORKFLOWS.md',
      'docs/DATA_PIPELINE.md',
      'docs/DESIGN_SYSTEM.md',
      'docs/SECURITY.md',
      'docs/MVP_ROADMAP.md',
      'docs/TEST_PLAN.md',
      'docs/DECISIONS.md',
      'README.md',
      'AGENTS.md',
      'TASKS.md',
      '.env.example',
    ];

    for (const relPath of requiredDocs) {
      const fullPath = path.join(rootDir, relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(200);
    }
  });

  it('verifies all 17 REST API routes and 15 UI pages are implemented (zero dead routes)', () => {
    const requiredAppFiles = [
      'src/app/page.tsx',
      'src/app/(auth)/login/page.tsx',
      'src/app/(auth)/register/page.tsx',
      'src/app/(app)/dashboard/page.tsx',
      'src/app/(app)/jobs/page.tsx',
      'src/app/(app)/jobs/[id]/page.tsx',
      'src/app/(app)/market/industries/page.tsx',
      'src/app/(app)/market/skills/page.tsx',
      'src/app/(app)/market/locations/page.tsx',
      'src/app/(app)/market/salary/page.tsx',
      'src/app/(app)/career/profile/page.tsx',
      'src/app/(app)/career/resume/page.tsx',
      'src/app/(app)/career/experience/page.tsx',
      'src/app/(app)/skills/assessment/page.tsx',
      'src/app/(app)/skills/gap-analysis/page.tsx',
      'src/app/(app)/saved-jobs/page.tsx',
      'src/app/(app)/roadmap/page.tsx',
      'src/app/(app)/settings/page.tsx',
      'src/app/api/jobs/route.ts',
      'src/app/api/jobs/import/route.ts',
      'src/app/api/jobs/[id]/route.ts',
      'src/app/api/jobs/[id]/analysis/route.ts',
      'src/app/api/jobs/[id]/analyze/route.ts',
      'src/app/api/jobs/[id]/save/route.ts',
      'src/app/api/market/overview/route.ts',
      'src/app/api/market/trends/route.ts',
      'src/app/api/market/skills/route.ts',
      'src/app/api/market/industries/route.ts',
      'src/app/api/market/salaries/route.ts',
      'src/app/api/market/locations/route.ts',
      'src/app/api/career/profile/route.ts',
      'src/app/api/career/resume/route.ts',
      'src/app/api/career/resume/parse/route.ts',
      'src/app/api/career/skills/route.ts',
      'src/app/api/matching/analyze/route.ts',
      'src/app/api/matching/[id]/route.ts',
      'src/app/api/matching/history/route.ts',
    ];

    for (const relPath of requiredAppFiles) {
      const fullPath = path.join(rootDir, relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
    }
  });
});
