import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { syncRealtimePlatformFeeds } from '@/modules/ingestion/realtime-sync';
import { VIETNAM_JOB_CONNECTORS } from '@/modules/ingestion/platform-connectors';
import { loadJobDatabaseState } from '@/modules/ingestion/pipeline';
import {
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const RealtimeSyncBodySchema = z.object({
  platforms: z
    .array(z.enum(['TOPCV', 'VIETNAMWORKS', 'YBOX', 'JOBSGO', 'UPZI']))
    .optional(),
  vietnamWorksPages: z.number().int().min(1).max(25).optional().default(8),
  vietnamWorksStartPage: z.number().int().min(0).max(200).optional().default(0),
  vietnamWorksQuery: z.string().trim().optional().default(''),
});

export async function GET() {
  const state = loadJobDatabaseState();
  const platforms = VIETNAM_JOB_CONNECTORS.map((c) => {
    const count = state.jobs.filter(
      (j) =>
        j.source_code === c.code ||
        j.source_name.toLowerCase().includes(c.name.toLowerCase()) ||
        (j.original_url ?? '').toLowerCase().includes(c.domain)
    ).length;

    return {
      code: c.code,
      name: c.name,
      domain: c.domain,
      badgeColor: c.badgeColor,
      activeJobCount: count,
    };
  });

  return NextResponse.json({
    success: true,
    data: {
      platforms,
      totalJobsInDatabase: state.jobs.length,
      lastUpdatedAt: state.lastUpdatedAt,
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'jobs-realtime-sync',
      maxRequests: 15,
    });
    if (rateLimited) return rateLimited;

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const parsed = RealtimeSyncBodySchema.safeParse(body);
    const platforms = parsed.success ? parsed.data.platforms : undefined;
    const vietnamWorksPages = parsed.success
      ? parsed.data.vietnamWorksPages
      : 8;
    const vietnamWorksStartPage = parsed.success
      ? parsed.data.vietnamWorksStartPage
      : 0;
    const vietnamWorksQuery = parsed.success
      ? parsed.data.vietnamWorksQuery
      : '';

    const report = await syncRealtimePlatformFeeds({
      platforms,
      probeNetwork: true,
      vietnamWorksPages,
      vietnamWorksStartPage,
      vietnamWorksQuery,
    });

    return NextResponse.json({
      success: true,
      data: report,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'REALTIME_SYNC_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi khi đồng bộ thời gian thực từ các nền tảng tuyển dụng.',
        },
      },
      { status: 500 }
    );
  }
}
