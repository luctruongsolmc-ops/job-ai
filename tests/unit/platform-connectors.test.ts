import { describe, it, expect } from 'vitest';
import {
  VIETNAM_JOB_CONNECTORS,
  detectPlatformFromUrl,
  isAntiBotOrCaptchaGated,
  extractStructuredJobFromHtmlOrJsonLd,
  ingestJobFromPlatformConnector,
} from '@/modules/ingestion/platform-connectors';
import { syncRealtimePlatformFeeds } from '@/modules/ingestion/realtime-sync';
import { searchAndFilterJobs } from '@/modules/jobs/job-service';
import { computeMarketAnalytics } from '@/modules/market/market-analytics';

describe('Multi-Platform Recruitment Connector Hub (TopCV, VietnamWorks, YBOX, JobsGO, Upzi)', () => {
  it('defines all 5 major Vietnamese recruitment platforms with compliant ingestion modes', () => {
    const codes = VIETNAM_JOB_CONNECTORS.map((c) => c.code);
    expect(codes).toEqual([
      'TOPCV',
      'VIETNAMWORKS',
      'YBOX',
      'JOBSGO',
      'UPZI',
    ]);
  });

  it('automatically detects platform source from URLs', () => {
    expect(
      detectPlatformFromUrl('https://www.topcv.vn/viec-lam/backend-123.html')
        .code
    ).toBe('TOPCV');
    expect(
      detectPlatformFromUrl('https://www.vietnamworks.com/data-analyst-456-jd')
        .code
    ).toBe('VIETNAMWORKS');
    expect(
      detectPlatformFromUrl('https://ybox.vn/tuyen-dung/mt-2026').code
    ).toBe('YBOX');
    expect(
      detectPlatformFromUrl('https://jobsgo.vn/viec-lam/ke-toan-789.html').code
    ).toBe('JOBSGO');
    expect(
      detectPlatformFromUrl('https://upzi.vn/jobs/ai-engineer-101').code
    ).toBe('UPZI');
  });

  it('strictly detects and blocks CAPTCHA / Cloudflare Turnstile pages without bypassing them', () => {
    const cloudflareHtml =
      '<html><head><title>Just a moment...</title></head><body><div class="cf-turnstile">Verify you are human</div></body></html>';
    const check = isAntiBotOrCaptchaGated(cloudflareHtml, 403);
    expect(check.gated).toBe(true);
    expect(check.reason).toContain('tuyệt đối không vượt CAPTCHA');
  });

  it('extracts Schema.org JobPosting JSON-LD from TopCV / JobsGO / VietnamWorks HTML or JSON', () => {
    const sampleHtml = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "JobPosting",
              "identifier": { "value": "TOPCV-UNIT-901" },
              "title": "Senior AI & Data Engineer (Python / SQL)",
              "hiringOrganization": { "name": "TopCV Enterprise Partner" },
              "jobLocation": { "address": { "addressLocality": "Cầu Giấy, Hà Nội" } },
              "baseSalary": {
                "currency": "VND",
                "value": { "minValue": 35000000, "maxValue": 50000000 }
              },
              "skills": ["Python", "SQL", "PostgreSQL", "Docker"],
              "description": "Phát triển hệ thống AI Recommendation và Data Pipeline quy mô lớn tại Hà Nội."
            }
          </script>
        </head>
        <body>Job Content</body>
      </html>
    `;

    const extracted = extractStructuredJobFromHtmlOrJsonLd({
      htmlOrJsonText: sampleHtml,
      sourceUrl: 'https://www.topcv.vn/viec-lam/senior-ai-data-engineer-901.html',
      fallbackPlatform: 'TOPCV',
    });

    expect(extracted.extractionMethod).toBe('SCHEMA_ORG_JSON_LD');
    expect(extracted.extractedRow).not.toBeNull();
    expect(extracted.extractedRow?.title).toBe(
      'Senior AI & Data Engineer (Python / SQL)'
    );

    const summary = ingestJobFromPlatformConnector({
      platformCode: 'TOPCV',
      rawRow: extracted.extractedRow!,
    });

    expect(
      summary.batch.inserted_rows + summary.batch.duplicate_rows
    ).toBe(1);
  });

  it('synchronizes real-time multi-platform feeds (TopCV, VietnamWorks, YBOX, JobsGO, Upzi) directly into Market Overview and Job Explorer', async () => {
    const report = await syncRealtimePlatformFeeds({
      probeNetwork: false,
    });

    expect(report.platforms.length).toBe(5);
    expect(report.totalJobsInDatabase).toBeGreaterThanOrEqual(19);

    // Verify Job Explorer (/jobs) can filter directly by platform sourceCode (e.g., TOPCV, VIETNAMWORKS)
    const topcvJobs = searchAndFilterJobs({ sourceCode: 'TOPCV' });
    expect(topcvJobs.items.length).toBeGreaterThanOrEqual(2);
    expect(topcvJobs.items.every((j) => j.source_code === 'TOPCV')).toBe(true);

    // Verify Market Overview (/dashboard) updates real-time analytics per platform
    const vnwAnalytics = computeMarketAnalytics({ sourceCode: 'VIETNAMWORKS' });
    expect(vnwAnalytics.kpis.totalActiveJobs).toBeGreaterThanOrEqual(2);
  });
});
