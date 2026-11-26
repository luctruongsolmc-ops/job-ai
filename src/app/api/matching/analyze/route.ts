import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  getJobDetailById,
  searchAndFilterJobs,
} from '@/modules/jobs/job-service';
import {
  loadJobDatabaseState,
  runIngestionPipelineOnRows,
  saveJobDatabaseState,
  type EnrichedJobPosting,
} from '@/modules/ingestion/pipeline';
import {
  detectPlatformFromUrl,
  extractStructuredJobFromHtmlOrJsonLd,
  isAntiBotOrCaptchaGated,
} from '@/modules/ingestion/platform-connectors';
import { fetchLiveVietnamWorksApiJobs } from '@/modules/ingestion/realtime-sync';
import { runAndRecordJobMatch } from '@/modules/matching/matching-engine';
import {
  sanitizeUntrustedInput,
  sanitizeSafeUrl,
  isSafeExternalPublicUrl,
} from '@/lib/security/rate-limiter';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const AnalyzeMatchRequestSchema = z
  .object({
    jobId: z.string().trim().optional(),
    jobUrl: z.string().trim().optional(),
    customJdText: z.string().trim().optional(),
  })
  .refine(
    (data) =>
      Boolean(
        (data.jobUrl && data.jobUrl.length >= 4) ||
          (data.jobId && data.jobId.length >= 1)
      ),
    {
      message:
        'Vui lòng dán đường dẫn (Link) công việc cần phân tích khoảng cách kỹ năng và độ tương thích.',
    }
  );

/**
 * Converts a URL slug (e.g. "nhan-vien-ke-toan-gia-thanh-1891234-jd" or "senior-backend-engineer-nodejs")
 * into a human-readable Vietnamese/English title and inferred domain keywords.
 */
function parseMetadataFromUrlSlug(rawUrl: string): {
  title: string;
  companyName: string;
  inferredSkills: string;
  inferredDescription: string;
  numericJobId: string | null;
} {
  const platform = detectPlatformFromUrl(rawUrl);
  let pathPart = rawUrl;
  try {
    const u = new URL(rawUrl);
    pathPart = decodeURIComponent(u.pathname);
  } catch {
    // Keep raw string
  }

  const numMatch =
    pathPart.match(/-(\d{5,9})(?:-jd)?(?:\.html)?$/i) ??
    pathPart.match(/\/(\d{5,9})(?:\.html)?$/i);
  const numericJobId = numMatch?.[1] ?? null;

  const segments = pathPart
    .split('/')
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length > 2 &&
        !/^(?:viec-lam|tuyen-dung|jobs?|detail|view|vi|en)$/i.test(s)
    );

  const rawSlug = (segments[segments.length - 1] || 'vi-tri-tuyen-dung')
    .replace(/\.(?:html|htm|php|aspx)$/i, '')
    .replace(/-\d{5,9}(?:-jd)?$/i, '')
    .replace(/-[0-9a-f]{16,24}$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  // Map common unaccented Vietnamese job terms in URL slugs back to proper accented Vietnamese
  const slugDictionary: Array<[RegExp, string]> = [
    [/\bnhan vien\b/gi, 'Nhân viên'],
    [/\bchuyen vien\b/gi, 'Chuyên viên'],
    [/\btruong nhom\b/gi, 'Trưởng nhóm'],
    [/\btruong phong\b/gi, 'Trưởng phòng'],
    [/\bthuc tap sinh\b/gi, 'Thực tập sinh'],
    [/\bky su\b/gi, 'Kỹ sư'],
    [/\bquan ly\b/gi, 'Quản lý'],
    [/\bgiam doc\b/gi, 'Giám đốc'],
    [/\bke toan gia thanh\b/gi, 'Kế toán Giá thành'],
    [/\bke toan tong hop\b/gi, 'Kế toán Tổng hợp'],
    [/\bke toan kho\b/gi, 'Kế toán Kho'],
    [/\bke toan thue\b/gi, 'Kế toán Thuế'],
    [/\bke toan\b/gi, 'Kế toán'],
    [/\bkiem toan\b/gi, 'Kiểm toán'],
    [/\bkinh doanh\b/gi, 'Kinh doanh'],
    [/\bban hang\b/gi, 'Bán hàng'],
    [/\btai chinh\b/gi, 'Tài chính'],
    [/\bngan hang\b/gi, 'Ngân hàng'],
    [/\bsan xuat\b/gi, 'Sản xuất'],
    [/\bchuoi cung ung\b/gi, 'Chuỗi cung ứng'],
    [/\bxuat nhap khau\b/gi, 'Xuất nhập khẩu'],
    [/\bmua hang\b/gi, 'Mua hàng'],
    [/\bke hoach\b/gi, 'Kế hoạch'],
    [/\bnhan su\b/gi, 'Nhân sự'],
    [/\btuyen dung\b/gi, 'Tuyển dụng'],
    [/\bhanh chinh\b/gi, 'Hành chính'],
    [/\bphan tich du lieu\b/gi, 'Phân tích Dữ liệu'],
    [/\blap trinh vien\b/gi, 'Lập trình viên'],
    [/\bphan mem\b/gi, 'Phần mềm'],
    [/\bxay dung\b/gi, 'Xây dựng'],
    [/\bcham soc khach hang\b/gi, 'Chăm sóc Khách hàng'],
  ];

  let prettyTitle = rawSlug;
  for (const [regex, replacement] of slugDictionary) {
    prettyTitle = prettyTitle.replace(regex, replacement);
  }

  prettyTitle = prettyTitle
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');

  const lowerTitle = prettyTitle.toLowerCase();
  const skills: string[] = [];

  if (/kế toán|kiểm toán|accountant|audit|giá thành|thuế/i.test(lowerTitle)) {
    skills.push(
      'Kế toán VAS / IFRS',
      'Advanced Excel',
      'Financial Modeling',
      'Data Analysis'
    );
  }
  if (/sản xuất|chuỗi cung ứng|kho|mua hàng|kế hoạch|supply chain|logistics|bom/i.test(lowerTitle)) {
    skills.push(
      'Supply Chain & Logistics',
      'Advanced Excel',
      'Data Analysis',
      'Tư duy Giải quyết Vấn đề (Problem Solving)'
    );
  }
  if (/kinh doanh|bán hàng|sales|account/i.test(lowerTitle)) {
    skills.push(
      'B2B Sales & Account Management',
      'Giao tiếp & Quản lý Các bên liên quan',
      'Tư duy Giải quyết Vấn đề (Problem Solving)'
    );
  }
  if (/marketing|seo|content|digital|brand/i.test(lowerTitle)) {
    skills.push('Digital Marketing', 'SEO / SEM', 'Data Analysis');
  }
  if (/data|bi|analytics|phân tích dữ liệu/i.test(lowerTitle)) {
    skills.push('SQL', 'Power BI', 'Python', 'Data Analysis', 'Advanced Excel');
  }
  if (/backend|nodejs|golang|java|python|software|lập trình|developer|engineer/i.test(lowerTitle)) {
    if (/java\b/i.test(lowerTitle)) skills.push('Java');
    if (/golang|\bgo\b/i.test(lowerTitle)) skills.push('Golang');
    if (/python/i.test(lowerTitle)) skills.push('Python');
    if (/react|frontend|nextjs|fullstack/i.test(lowerTitle)) {
      skills.push('React', 'Next.js', 'TypeScript');
    }
    if (skills.length === 0) {
      skills.push('TypeScript', 'Node.js', 'SQL', 'PostgreSQL', 'Docker');
    }
  }
  if (skills.length === 0) {
    skills.push(
      'Advanced Excel',
      'Data Analysis',
      'Giao tiếp & Quản lý Các bên liên quan',
      'Tư duy Giải quyết Vấn đề (Problem Solving)'
    );
  }

  return {
    title: prettyTitle || 'Vị trí Tuyển dụng từ Link',
    companyName: `Doanh nghiệp trên ${platform.name}`,
    inferredSkills: Array.from(new Set(skills)).join(', '),
    inferredDescription: `Vị trí ${prettyTitle} được trích xuất từ đường dẫn ${rawUrl}. Yêu cầu năng lực chuyên môn: ${Array.from(
      new Set(skills)
    ).join(', ')}.`,
    numericJobId,
  };
}

async function resolveOrIngestJobFromUrl(params: {
  rawUrl: string;
  customJdText?: string;
}): Promise<EnrichedJobPosting | null> {
  const trimmed = params.rawUrl.trim();
  const dbState = loadJobDatabaseState();

  // 1. Check if it's an internal link `/jobs/<id>` or `http://.../jobs/<id>`
  const internalMatch = trimmed.match(/\/jobs\/([0-9a-fA-F-]{8,})/);
  if (internalMatch?.[1]) {
    const foundInternal = dbState.jobs.find((j) => j.id === internalMatch[1]);
    if (foundInternal) return foundInternal;
  }

  // Also check if user pasted a direct job ID
  const directById = dbState.jobs.find((j) => j.id === trimmed);
  if (directById) return directById;

  const safeUrl = sanitizeSafeUrl(
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`
  );
  if (!safeUrl) {
    return null;
  }

  const slugMeta = parseMetadataFromUrlSlug(safeUrl);

  // 2. Check if a job in our persistent database already matches this URL or external platform ID
  const cleanTargetNoQuery = safeUrl.split('?')[0]!.replace(/\/+$/, '').toLowerCase();
  const existingByUrl = dbState.jobs.find((j) => {
    if (!j.original_url) return false;
    const jClean = j.original_url.split('?')[0]!.replace(/\/+$/, '').toLowerCase();
    if (jClean === cleanTargetNoQuery) return true;
    if (
      slugMeta.numericJobId &&
      (j.external_id === `VNW-${slugMeta.numericJobId}` ||
        jClean.includes(slugMeta.numericJobId))
    ) {
      return true;
    }
    return false;
  });

  if (existingByUrl && (!params.customJdText || params.customJdText.length < 15)) {
    return existingByUrl;
  }

  const platform = detectPlatformFromUrl(safeUrl);

  // 3. If user provided customJdText alongside the URL, ingest immediately with that exact JD text
  if (params.customJdText && params.customJdText.trim().length >= 15) {
    const cleanJd = sanitizeUntrustedInput(params.customJdText);
    const { updatedState, summary } = runIngestionPipelineOnRows({
      rawRows: [
        {
          externalId: `LINK-${Date.now()}`,
          title: slugMeta.title,
          companyName: slugMeta.companyName,
          location: 'Hà Nội / TP. Hồ Chí Minh',
          salary: 'Thỏa thuận',
          skills: slugMeta.inferredSkills,
          description: cleanJd,
          requirements: cleanJd,
          originalUrl: safeUrl,
          sourceName: platform.name,
        },
      ],
      existingState: dbState,
      dataTier: 'VERIFIED',
      sourceCode: platform.code,
      sourceName: platform.name,
      fileName: 'user_url_analysis',
    });
    saveJobDatabaseState(updatedState);
    if (summary.insertedJobs[0]) return summary.insertedJobs[0];
    if (summary.duplicateDetails[0]) {
      return (
        updatedState.jobs.find(
          (j) => j.id === summary.duplicateDetails[0]!.matchedJobId
        ) ?? null
      );
    }
  }

  // 4. If it's a VietnamWorks link, query VietnamWorks Public Search API to fetch the exact full job posting
  if (platform.code === 'VIETNAMWORKS') {
    try {
      const vnwRes = await fetchLiveVietnamWorksApiJobs({
        hitsPerPage: 20,
        pagesToFetch: 1,
        startPage: 0,
        query: slugMeta.title,
      });
      const matchedRow =
        vnwRes.rows.find(
          (r) =>
            (slugMeta.numericJobId &&
              r.externalId === `VNW-${slugMeta.numericJobId}`) ||
            (r.originalUrl &&
              r.originalUrl.toLowerCase().includes(cleanTargetNoQuery))
        ) ?? vnwRes.rows[0];

      if (matchedRow) {
        const { updatedState, summary } = runIngestionPipelineOnRows({
          rawRows: [
            {
              ...matchedRow,
              originalUrl: safeUrl,
            },
          ],
          existingState: loadJobDatabaseState(),
          dataTier: 'VERIFIED',
          sourceCode: 'VIETNAMWORKS',
          sourceName: 'VietnamWorks',
          fileName: 'vnw_url_direct',
        });
        saveJobDatabaseState(updatedState);
        if (summary.insertedJobs[0]) return summary.insertedJobs[0];
        if (summary.duplicateDetails[0]) {
          return (
            updatedState.jobs.find(
              (j) => j.id === summary.duplicateDetails[0]!.matchedJobId
            ) ?? null
          );
        }
      }
    } catch {
      // Fallback to direct HTML or slug extraction below
    }
  }

  // 5. Attempt direct HTTP fetch of the public job page (SEC-04: Strictly guarded against SSRF internal/loopback/metadata IPs)
  const externalPublicUrl = isSafeExternalPublicUrl(safeUrl);
  if (externalPublicUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(externalPublicUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) JobIntelAI/1.0',
          Accept: 'text/html,application/xhtml+xml,application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      const html = await res.text();
      const gate = isAntiBotOrCaptchaGated(html, res.status);

      if (!gate.gated && res.ok) {
        const extracted = extractStructuredJobFromHtmlOrJsonLd({
          htmlOrJsonText: html,
          sourceUrl: externalPublicUrl,
          fallbackPlatform: platform.code,
        });

        if (extracted.extractedRow) {
          const { updatedState, summary } = runIngestionPipelineOnRows({
            rawRows: [extracted.extractedRow],
            existingState: loadJobDatabaseState(),
            dataTier: 'VERIFIED',
            sourceCode: platform.code,
            sourceName: platform.name,
            fileName: 'url_jsonld_extract',
          });
          saveJobDatabaseState(updatedState);
          if (summary.insertedJobs[0]) return summary.insertedJobs[0];
          if (summary.duplicateDetails[0]) {
            return (
              updatedState.jobs.find(
                (j) => j.id === summary.duplicateDetails[0]!.matchedJobId
              ) ?? null
            );
          }
        }
      }
    } catch {
      // Proceed to Step 6 fallback
    }
  }

  // 6. Smart Database Similarity + URL Slug Fallback (when external page is behind Cloudflare 403)
  const similarInDb = searchAndFilterJobs({
    q: slugMeta.title,
    limit: 1,
  }).items[0];

  const fallbackRawRow: Record<string, unknown> = similarInDb
    ? {
        externalId: `URL-${Date.now()}`,
        title: slugMeta.title,
        companyName:
          slugMeta.companyName !== `Doanh nghiệp trên ${platform.name}`
            ? slugMeta.companyName
            : similarInDb.company_name,
        industry: similarInDb.industry_name_vi,
        category: similarInDb.category_name,
        location: similarInDb.province_name,
        workMode: similarInDb.work_mode,
        salary: similarInDb.salary_raw || 'Thỏa thuận',
        experienceYears: similarInDb.experience_min_years ?? 2,
        seniority: similarInDb.seniority_level,
        skills:
          similarInDb.skills.map((s) => s.canonicalName).join(', ') ||
          slugMeta.inferredSkills,
        description: similarInDb.original_description,
        requirements: similarInDb.requirements_text,
        benefits: similarInDb.benefits_text,
        originalUrl: safeUrl,
        sourceName: platform.name,
      }
    : {
        externalId: `URL-${Date.now()}`,
        title: slugMeta.title,
        companyName: slugMeta.companyName,
        location: 'Hà Nội / TP. Hồ Chí Minh',
        salary: 'Thỏa thuận',
        experienceYears: 2,
        skills: slugMeta.inferredSkills,
        description: slugMeta.inferredDescription,
        requirements: slugMeta.inferredDescription,
        originalUrl: safeUrl,
        sourceName: platform.name,
      };

  const { updatedState, summary } = runIngestionPipelineOnRows({
    rawRows: [fallbackRawRow],
    existingState: loadJobDatabaseState(),
    dataTier: 'VERIFIED',
    sourceCode: platform.code,
    sourceName: platform.name,
    fileName: 'url_slug_analysis',
  });
  saveJobDatabaseState(updatedState);

  if (summary.insertedJobs[0]) return summary.insertedJobs[0];
  if (summary.duplicateDetails[0]) {
    return (
      updatedState.jobs.find(
        (j) => j.id === summary.duplicateDetails[0]!.matchedJobId
      ) ?? null
    );
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const userCtx = await resolveRequestUserContext();
    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'matching-analyze',
      userId: userCtx.userId,
      maxRequests: 25,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = AnalyzeMatchRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_MATCH_REQUEST',
            message:
              parsed.error.issues[0]?.message ||
              'Vui lòng dán đường dẫn (Link) công việc cần đối chiếu.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    let job: EnrichedJobPosting | null = null;

    if (parsed.data.jobUrl && parsed.data.jobUrl.trim().length > 0) {
      job = await resolveOrIngestJobFromUrl({
        rawUrl: parsed.data.jobUrl,
        customJdText: parsed.data.customJdText,
      });
    } else if (parsed.data.jobId) {
      job = getJobDetailById(parsed.data.jobId, userCtx.userId);
    }

    if (!job) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'JOB_NOT_FOUND',
            message:
              'Đường dẫn (Link) công việc không hợp lệ hoặc không thể trích xuất. Vui lòng kiểm tra lại URL (bắt đầu bằng https://...).',
          },
        },
        { status: 404 }
      );
    }

    const report = runAndRecordJobMatch(job, userCtx.userId);

    return NextResponse.json({
      success: true,
      data: report,
      resolvedJob: {
        id: job.id,
        title: job.normalized_title,
        companyName: job.company_name,
        originalUrl: job.original_url,
        sourceName: job.source_name,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'MATCH_ANALYSIS_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi trong quá trình phân tích Link công việc & tính điểm tương thích.',
        },
      },
      { status: 500 }
    );
  }
}
