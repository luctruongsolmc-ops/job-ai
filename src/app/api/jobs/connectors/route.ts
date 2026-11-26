import { NextResponse, type NextRequest } from 'next/server';
import {
  VIETNAM_JOB_CONNECTORS,
  ConnectorSyncRequestSchema,
  isAntiBotOrCaptchaGated,
  extractStructuredJobFromHtmlOrJsonLd,
  ingestJobFromPlatformConnector,
} from '@/modules/ingestion/platform-connectors';
import { loadJobDatabaseState } from '@/modules/ingestion/pipeline';
import { isSafeExternalPublicUrl } from '@/lib/security/rate-limiter';
import {
  verifySameOriginCsrf,
  enforceApiRateLimit,
  resolveRequestUserContext,
} from '@/lib/security/auth-guard';

export async function GET() {
  const state = loadJobDatabaseState();

  const sourceBreakdown = VIETNAM_JOB_CONNECTORS.map((connector) => {
    const count = state.jobs.filter(
      (j) =>
        j.source_code === connector.code ||
        j.source_name.toLowerCase().includes(connector.name.toLowerCase()) ||
        (j.original_url ?? '').toLowerCase().includes(connector.domain)
    ).length;

    return {
      ...connector,
      ingestedJobCount: count,
    };
  });

  return NextResponse.json({
    success: true,
    data: {
      connectors: sourceBreakdown,
      totalJobsInStore: state.jobs.length,
      lastUpdatedAt: state.lastUpdatedAt,
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const userCtx = await resolveRequestUserContext();
    if (userCtx.isSupabaseAuthenticated && !userCtx.isAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'FORBIDDEN_ADMIN_ONLY',
            message:
              'Chỉ Quản trị viên hệ thống (truongluc10012004@gmail.com) mới có quyền đồng bộ nguồn dữ liệu hệ thống.',
          },
        },
        { status: 403 }
      );
    }

    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'jobs-connectors-sync',
      maxRequests: 20,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = ConnectorSyncRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu kết nối nguồn tuyển dụng không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // MODE 1: PUBLIC_URL_EXTRACT (Fetches public URL, strictly blocks SSRF private/loopback/metadata IPs)
    if (payload.mode === 'PUBLIC_URL_EXTRACT') {
      const safeTargetUrl = isSafeExternalPublicUrl(payload.targetUrl);
      if (!safeTargetUrl) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'SSRF_BLOCKED_OR_INVALID_URL',
              message:
                'Đường dẫn URL bị từ chối: Chỉ cho phép kết nối tới các tên miền công khai hợp lệ (chặn localhost, IP nội bộ và metadata).',
            },
          },
          { status: 422 }
        );
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);

      let htmlText = '';
      let httpStatus = 200;

      try {
        const response = await fetch(safeTargetUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/html,application/xhtml+xml,application/json',
            'User-Agent':
              'JobIntelAI-LaborMarketResearch/1.0 (+https://jobintel.vn; compliant-public-reader)',
          },
          signal: controller.signal,
        });
        httpStatus = response.status;
        htmlText = await response.text();
      } catch (fetchErr) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'URL_UNREACHABLE',
              message: `Không thể kết nối trực tiếp tới URL (${
                fetchErr instanceof Error ? fetchErr.message : 'Timeout/Network'
              }). Bạn có thể chuyển sang tab "Nhập nhanh JD / JSON-LD từ ${
                payload.platformCode
              }" ngay bên cạnh để nạp tin tuyển dụng này.`,
            },
          },
          { status: 422 }
        );
      } finally {
        clearTimeout(timeout);
      }

      // Check CAPTCHA / Cloudflare Turnstile guardrails
      const gateCheck = isAntiBotOrCaptchaGated(htmlText, httpStatus);
      if (gateCheck.gated) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'CAPTCHA_OR_ANTIBOT_GATED',
              message: gateCheck.reason,
            },
          },
          { status: 422 }
        );
      }

      const extracted = extractStructuredJobFromHtmlOrJsonLd({
        htmlOrJsonText: htmlText,
        sourceUrl: payload.targetUrl,
        fallbackPlatform: payload.platformCode,
      });

      if (!extracted.extractedRow) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'NO_STRUCTURED_JOB_FOUND',
              message:
                'URL không nhúng thẻ Schema.org JobPosting (JSON-LD) công khai hoặc yêu cầu JavaScript client-side. Vui lòng sử dụng chế độ "Dán nhanh JD từ nền tảng" để nạp tin.',
            },
          },
          { status: 422 }
        );
      }

      const summary = ingestJobFromPlatformConnector({
        platformCode: payload.platformCode,
        rawRow: extracted.extractedRow,
      });

      return NextResponse.json({
        success: true,
        data: {
          extractionMethod: extracted.extractionMethod,
          summary,
        },
      });
    }

    // MODE 2: JSON_LD_PAYLOAD (Partner Webhook or pasted JSON-LD / HTML source)
    if (payload.mode === 'JSON_LD_PAYLOAD') {
      const gateCheck = isAntiBotOrCaptchaGated(payload.jsonLdOrHtml);
      if (gateCheck.gated) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'CAPTCHA_CONTENT_DETECTED',
              message: gateCheck.reason,
            },
          },
          { status: 422 }
        );
      }

      const extracted = extractStructuredJobFromHtmlOrJsonLd({
        htmlOrJsonText: payload.jsonLdOrHtml,
        sourceUrl: payload.sourceUrl,
        fallbackPlatform: payload.platformCode,
      });

      if (!extracted.extractedRow) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'INVALID_JSON_LD_JOB_POSTING',
              message:
                'Không tìm thấy cấu trúc Schema.org JobPosting hợp lệ trong đoạn JSON-LD / HTML được cung cấp.',
            },
          },
          { status: 422 }
        );
      }

      const summary = ingestJobFromPlatformConnector({
        platformCode: payload.platformCode,
        rawRow: extracted.extractedRow,
      });

      return NextResponse.json({
        success: true,
        data: {
          extractionMethod: extracted.extractionMethod,
          summary,
        },
      });
    }

    // MODE 3: USER_ASSISTED_IMPORT (Direct structured import from TopCV, VietnamWorks, YBOX, JobsGO, Upzi)
    const summary = ingestJobFromPlatformConnector({
      platformCode: payload.platformCode,
      rawRow: {
        externalId: payload.externalId || null,
        title: payload.title,
        companyName: payload.companyName,
        industry: payload.industry || null,
        location: payload.location || null,
        workMode: payload.workMode,
        salary: payload.salary || null,
        experienceYears: payload.experienceYears ?? null,
        seniority: payload.seniority || null,
        skills: payload.skills || null,
        description: payload.description,
        requirements: payload.requirements || null,
        benefits: payload.benefits || null,
        originalUrl: payload.originalUrl || null,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        extractionMethod: 'USER_ASSISTED_DIRECT',
        summary,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'CONNECTOR_SYNC_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi trong quá trình đồng bộ từ cổng tuyển dụng.',
        },
      },
      { status: 500 }
    );
  }
}
