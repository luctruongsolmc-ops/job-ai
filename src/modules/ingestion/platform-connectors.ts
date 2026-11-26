// ============================================================================
// MULTI-PLATFORM JOB SOURCE CONNECTOR HUB — JOBINTEL AI
// Supports Vietnam's major recruitment platforms:
// - TopCV (topcv.vn)
// - VietnamWorks (vietnamworks.com)
// - YBOX.vn (ybox.vn)
// - JobsGO (jobsgo.vn)
// - Upzi (upzi.vn)
// - ITviec / TopDev / Public Career Pages
//
// STRICT COMPLIANCE & ANTI-ABUSE GUARDRAILS (Section VIII & Guidelines):
// 1. NEVER bypasses CAPTCHAs, Cloudflare Turnstile, or authentication walls.
// 2. NEVER spoofs identity or scrapes restricted endpoints in violation of ToS.
// 3. Supports three compliant ingestion channels per platform:
//    a) Public Open RSS / Atom / JSON-LD (`schema.org/JobPosting`) when publicly accessible
//    b) Authorized Partner API / Webhook payload ingestion
//    c) User-Assisted URL / HTML / JSON-LD Paste & Extraction (when a platform gates
//       automated server requests behind Cloudflare/CAPTCHA).
// ============================================================================

import { z } from 'zod';
import {
  loadJobDatabaseState,
  runIngestionPipelineOnRows,
  saveJobDatabaseState,
  type IngestionBatchSummary,
} from '@/modules/ingestion/pipeline';
import { sanitizeUntrustedInput } from '@/lib/security/rate-limiter';

export type SupportedPlatformCode =
  | 'TOPCV'
  | 'VIETNAMWORKS'
  | 'YBOX'
  | 'JOBSGO'
  | 'UPZI'
  | 'CAREER_PAGE';

export interface PlatformConnectorDefinition {
  code: SupportedPlatformCode;
  name: string;
  domain: string;
  baseUrl: string;
  badgeColor: 'emerald' | 'blue' | 'amber' | 'navy';
  supportedModes: Array<'JSON_LD_URL' | 'PARTNER_WEBHOOK' | 'USER_PASTE_JD' | 'CSV_EXPORT'>;
  complianceNote: string;
  fieldMappingHints: {
    externalIdPrefix: string;
    typicalFocus: string;
  };
}

export const VIETNAM_JOB_CONNECTORS: PlatformConnectorDefinition[] = [
  {
    code: 'TOPCV',
    name: 'TopCV Vietnam',
    domain: 'topcv.vn',
    baseUrl: 'https://www.topcv.vn',
    badgeColor: 'emerald',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD', 'PARTNER_WEBHOOK', 'CSV_EXPORT'],
    complianceNote:
      'Hỗ trợ trích xuất chuẩn Schema.org JobPosting, Partner Webhook và User-Submitted JD. Tự động dừng nếu gặp cổng CAPTCHA/Cloudflare.',
    fieldMappingHints: {
      externalIdPrefix: 'TOPCV-',
      typicalFocus: 'Đa ngành nghề, IT, Marketing, Tài chính, Sales tại Việt Nam',
    },
  },
  {
    code: 'VIETNAMWORKS',
    name: 'VietnamWorks',
    domain: 'vietnamworks.com',
    baseUrl: 'https://www.vietnamworks.com',
    badgeColor: 'blue',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD', 'PARTNER_WEBHOOK', 'CSV_EXPORT'],
    complianceNote:
      'Hỗ trợ đồng bộ từ Authorized API/Webhook, JSON-LD JobPosting hoặc dán trực tiếp nội dung JD từ ứng viên.',
    fieldMappingHints: {
      externalIdPrefix: 'VNW-',
      typicalFocus: 'Vị trí Middle, Senior, Manager & Tập đoàn đa quốc gia (MNC)',
    },
  },
  {
    code: 'YBOX',
    name: 'YBOX.vn',
    domain: 'ybox.vn',
    baseUrl: 'https://ybox.vn',
    badgeColor: 'amber',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD', 'CSV_EXPORT'],
    complianceNote:
      'Chuyên biệt cho Sinh viên mới tốt nghiệp (Fresh Graduates), Management Trainee và Internship.',
    fieldMappingHints: {
      externalIdPrefix: 'YBOX-',
      typicalFocus: 'Internship, Fresher, Management Trainee, Học bổng & Sự nghiệp trẻ',
    },
  },
  {
    code: 'JOBSGO',
    name: 'JobsGO',
    domain: 'jobsgo.vn',
    baseUrl: 'https://jobsgo.vn',
    badgeColor: 'blue',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD', 'PARTNER_WEBHOOK', 'CSV_EXPORT'],
    complianceNote:
      'Tự động bóc tách JSON-LD `schema.org/JobPosting` từ trang công khai hoặc nhận dữ liệu qua Webhook/CSV.',
    fieldMappingHints: {
      externalIdPrefix: 'JOBSGO-',
      typicalFocus: 'Tuyển dụng doanh nghiệp vừa và lớn trên 63 tỉnh thành',
    },
  },
  {
    code: 'UPZI',
    name: 'Upzi',
    domain: 'upzi.vn',
    baseUrl: 'https://upzi.vn',
    badgeColor: 'navy',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD', 'PARTNER_WEBHOOK', 'CSV_EXPORT'],
    complianceNote:
      'Kết nối qua Open Job Feed / JSON-LD hoặc nhập trực tiếp JD để chuẩn hóa kỹ năng và mức lương.',
    fieldMappingHints: {
      externalIdPrefix: 'UPZI-',
      typicalFocus: 'Việc làm định hướng phát triển sự nghiệp & đánh giá năng lực',
    },
  },
];

export function detectPlatformFromUrl(
  rawUrl: string | null | undefined
): PlatformConnectorDefinition {
  if (!rawUrl) {
    return {
      code: 'CAREER_PAGE',
      name: 'Direct Career Page',
      domain: 'career-page',
      baseUrl: '',
      badgeColor: 'default' as 'navy',
      supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD'],
      complianceNote: 'Trang tuyển dụng trực tiếp của doanh nghiệp.',
      fieldMappingHints: {
        externalIdPrefix: 'DIRECT-',
        typicalFocus: 'Doanh nghiệp tuyển trực tiếp',
      },
    };
  }

  const lower = rawUrl.toLowerCase();
  for (const connector of VIETNAM_JOB_CONNECTORS) {
    if (lower.includes(connector.domain)) {
      return connector;
    }
  }

  return {
    code: 'CAREER_PAGE',
    name: 'Company Career Page',
    domain: 'career-page',
    baseUrl: rawUrl,
    badgeColor: 'navy',
    supportedModes: ['JSON_LD_URL', 'USER_PASTE_JD'],
    complianceNote: 'Trang tuyển dụng công khai của doanh nghiệp.',
    fieldMappingHints: {
      externalIdPrefix: 'CAREER-',
      typicalFocus: 'Tuyển dụng trực tiếp',
    },
  };
}

/**
 * Checks if an HTML response is gated by a CAPTCHA or anti-bot challenge.
 * Per strict engineering & security rules, we NEVER attempt to solve or bypass it.
 */
export function isAntiBotOrCaptchaGated(
  htmlContent: string,
  httpStatus?: number
): { gated: boolean; reason: string | null } {
  if (httpStatus === 403 || httpStatus === 429 || httpStatus === 503) {
    if (
      /cloudflare|cf-browser-verification|turnstile|captcha|verify you are human|attention required/i.test(
        htmlContent
      )
    ) {
      return {
        gated: true,
        reason: `Trang đích bật cổng bảo vệ Anti-Bot / CAPTCHA (HTTP ${httpStatus}). Hệ thống tuân thủ quy tắc an toàn: tuyệt đối không vượt CAPTCHA. Vui lòng sử dụng chế độ "Dán nội dung JD / JSON-LD" hoặc Partner Webhook.`,
      };
    }
  }

  if (
    /<title>\s*(?:Just a moment\.\.\.|Attention Required! \| Cloudflare|Verify you are human)/i.test(
      htmlContent
    ) ||
    /cf-turnstile|g-recaptcha|h-captcha/i.test(htmlContent)
  ) {
    return {
      gated: true,
      reason:
        'Phát hiện cổng xác thực CAPTCHA / Cloudflare Turnstile trên URL đích. Hệ thống dừng thu thập tự động theo nguyên tắc bảo mật và mời bạn dán trực tiếp văn bản JD bên dưới.',
    };
  }

  return { gated: false, reason: null };
}

/**
 * Extracts standard Schema.org `JobPosting` JSON-LD or OpenGraph metadata from public HTML
 */
export function extractStructuredJobFromHtmlOrJsonLd(params: {
  htmlOrJsonText: string;
  sourceUrl?: string;
  fallbackPlatform?: SupportedPlatformCode;
}): {
  extractedRow: Record<string, unknown> | null;
  extractionMethod: 'SCHEMA_ORG_JSON_LD' | 'META_TAGS' | 'NONE';
} {
  const raw = params.htmlOrJsonText.trim();
  const platform = detectPlatformFromUrl(params.sourceUrl);
  const sourceName =
    VIETNAM_JOB_CONNECTORS.find((c) => c.code === params.fallbackPlatform)
      ?.name ?? platform.name;

  // 1. Try parsing direct JSON or <script type="application/ld+json">
  const jsonBlocks: string[] = [];
  if (raw.startsWith('{') || raw.startsWith('[')) {
    jsonBlocks.push(raw);
  } else {
    const scriptRegex =
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;
    while ((match = scriptRegex.exec(raw)) !== null) {
      if (match[1]) {
        jsonBlocks.push(match[1].trim());
      }
    }
  }

  for (const block of jsonBlocks) {
    try {
      const parsed = JSON.parse(block);
      const candidates = Array.isArray(parsed)
        ? parsed
        : parsed['@graph'] && Array.isArray(parsed['@graph'])
        ? parsed['@graph']
        : [parsed];

      const jobNode = candidates.find(
        (node: Record<string, unknown>) =>
          node &&
          (node['@type'] === 'JobPosting' ||
            (Array.isArray(node['@type']) &&
              node['@type'].includes('JobPosting')))
      );

      if (jobNode) {
        const stripHtml = (s: unknown) =>
          typeof s === 'string'
            ? sanitizeUntrustedInput(s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
            : '';

        const title = stripHtml(jobNode.title);
        const companyName =
          stripHtml(jobNode.hiringOrganization?.name) ||
          stripHtml(jobNode.companyName) ||
          sourceName;
        const description =
          stripHtml(jobNode.description) ||
          stripHtml(jobNode.responsibilities) ||
          '';
        const requirements =
          stripHtml(jobNode.qualifications) ||
          stripHtml(jobNode.experienceRequirements) ||
          stripHtml(jobNode.skills) ||
          '';
        const benefits = stripHtml(jobNode.jobBenefits) || '';

        const addressLocality =
          jobNode.jobLocation?.address?.addressLocality ||
          jobNode.jobLocation?.address?.addressRegion ||
          (Array.isArray(jobNode.jobLocation)
            ? jobNode.jobLocation[0]?.address?.addressRegion
            : '') ||
          '';

        let salaryText = '';
        if (jobNode.baseSalary) {
          const currency = jobNode.baseSalary.currency || 'VND';
          const valObj = jobNode.baseSalary.value;
          if (valObj) {
            const minV = valObj.minValue ?? valObj.value ?? '';
            const maxV = valObj.maxValue ?? '';
            if (minV && maxV) {
              salaryText = `${minV} - ${maxV} ${currency}`;
            } else if (minV) {
              salaryText = `${minV} ${currency}`;
            }
          }
        }

        const skillsRaw = Array.isArray(jobNode.skills)
          ? jobNode.skills.join(', ')
          : typeof jobNode.skills === 'string'
          ? jobNode.skills
          : '';

        if (title && description.length >= 10) {
          return {
            extractionMethod: 'SCHEMA_ORG_JSON_LD',
            extractedRow: {
              externalId:
                typeof jobNode.identifier?.value === 'string'
                  ? jobNode.identifier.value
                  : typeof jobNode.identifier === 'string'
                  ? jobNode.identifier
                  : null,
              title,
              companyName,
              industry: stripHtml(jobNode.industry) || null,
              location: stripHtml(addressLocality) || null,
              salary: salaryText || null,
              employmentType: stripHtml(jobNode.employmentType) || 'FULL_TIME',
              skills: skillsRaw || null,
              description,
              requirements: requirements || null,
              benefits: benefits || null,
              postedDate:
                typeof jobNode.datePosted === 'string'
                  ? jobNode.datePosted
                  : new Date().toISOString(),
              originalUrl: params.sourceUrl || stripHtml(jobNode.url) || null,
              sourceName,
            },
          };
        }
      }
    } catch {
      // Continue trying next JSON-LD block
    }
  }

  // 2. Fallback: Try OpenGraph / HTML <title> & <meta name="description">
  const titleMatch =
    raw.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ??
    raw.match(/<title>([^<]+)<\/title>/i);
  const descMatch =
    raw.match(
      /<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i
    ) ??
    raw.match(
      /<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i
    );

  if (titleMatch?.[1] && descMatch?.[1] && descMatch[1].trim().length >= 15) {
    const rawTitle = sanitizeUntrustedInput(titleMatch[1]);
    // Common Vietnamese job portal title pattern: "Tuyển [Job Title] tại [Company Name] - TopCV.vn"
    const parts = rawTitle.split(/\s+(?:tại|at|-|\|)\s+/i);
    const jobTitle = parts[0]?.replace(/^tuyển\s+dụng\s+|^tuyển\s+/i, '').trim() || rawTitle;
    const companyGuess = parts[1]?.trim() || sourceName;

    return {
      extractionMethod: 'META_TAGS',
      extractedRow: {
        title: jobTitle,
        companyName: companyGuess,
        description: sanitizeUntrustedInput(descMatch[1]),
        originalUrl: params.sourceUrl || null,
        sourceName,
      },
    };
  }

  return {
    extractionMethod: 'NONE',
    extractedRow: null,
  };
}

export const ConnectorSyncRequestSchema = z.discriminatedUnion('mode', [
  // Mode 1: Fetch public URL and extract Schema.org JobPosting JSON-LD (stops safely if CAPTCHA gated)
  z.object({
    mode: z.literal('PUBLIC_URL_EXTRACT'),
    platformCode: z.enum([
      'TOPCV',
      'VIETNAMWORKS',
      'YBOX',
      'JOBSGO',
      'UPZI',
      'CAREER_PAGE',
    ]),
    targetUrl: z.string().trim().url('Đường dẫn URL tin tuyển dụng không hợp lệ.'),
  }),
  // Mode 2: User-Assisted Paste (URL + JD Text or JSON-LD from TopCV, VietnamWorks, YBOX, JobsGO, Upzi)
  z.object({
    mode: z.literal('USER_ASSISTED_IMPORT'),
    platformCode: z.enum([
      'TOPCV',
      'VIETNAMWORKS',
      'YBOX',
      'JOBSGO',
      'UPZI',
      'CAREER_PAGE',
    ]),
    originalUrl: z
      .string()
      .trim()
      .url('URL nguồn không hợp lệ.')
      .optional()
      .or(z.literal('')),
    externalId: z.string().trim().optional(),
    title: z.string().trim().min(2, 'Vui lòng nhập chức danh công việc.'),
    companyName: z.string().trim().min(2, 'Vui lòng nhập tên công ty.'),
    industry: z.string().trim().optional(),
    location: z.string().trim().optional(),
    workMode: z.enum(['ONSITE', 'HYBRID', 'REMOTE']).optional().default('ONSITE'),
    salary: z.string().trim().optional(),
    experienceYears: z.coerce.number().min(0).max(40).optional(),
    seniority: z.string().trim().optional(),
    skills: z.string().trim().optional(),
    description: z
      .string()
      .trim()
      .min(15, 'Nội dung JD phải có ít nhất 15 ký tự.'),
    requirements: z.string().trim().optional(),
    benefits: z.string().trim().optional(),
  }),
  // Mode 3: Partner Webhook / JSON-LD Batch Payload
  z.object({
    mode: z.literal('JSON_LD_PAYLOAD'),
    platformCode: z.enum([
      'TOPCV',
      'VIETNAMWORKS',
      'YBOX',
      'JOBSGO',
      'UPZI',
      'CAREER_PAGE',
    ]),
    sourceUrl: z.string().trim().optional(),
    jsonLdOrHtml: z
      .string()
      .trim()
      .min(10, 'Nội dung JSON-LD hoặc HTML không được để trống.'),
  }),
]);

export type ConnectorSyncRequest = z.infer<typeof ConnectorSyncRequestSchema>;

export function ingestJobFromPlatformConnector(params: {
  platformCode: SupportedPlatformCode;
  rawRow: Record<string, unknown>;
}): IngestionBatchSummary {
  const connector =
    VIETNAM_JOB_CONNECTORS.find((c) => c.code === params.platformCode) ??
    detectPlatformFromUrl(String(params.rawRow.originalUrl ?? ''));

  const currentState = loadJobDatabaseState();
  const { updatedState, summary } = runIngestionPipelineOnRows({
    rawRows: [
      {
        ...params.rawRow,
        sourceName: connector.name,
      },
    ],
    existingState: currentState,
    dataTier: 'VERIFIED',
    sourceCode: connector.code,
    sourceName: connector.name,
    fileName: `${connector.domain}_connector_sync`,
  });

  saveJobDatabaseState(updatedState);
  return summary;
}
