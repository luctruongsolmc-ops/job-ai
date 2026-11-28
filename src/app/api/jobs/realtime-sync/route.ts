import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { syncRealtimePlatformFeeds } from '@/modules/ingestion/realtime-sync';
import { VIETNAM_JOB_CONNECTORS } from '@/modules/ingestion/platform-connectors';
import {
  ensureJobStoreHydratedFromCloud,
  getCloudSyncScheduleState,
  updateCloudSyncSchedule,
} from '@/modules/ingestion/cloud-job-store';
import {
  verifySameOriginCsrf,
  enforceApiRateLimit,
  resolveRequestUserContext,
} from '@/lib/security/auth-guard';

export const dynamic = 'force-dynamic';

const RealtimeSyncBodySchema = z.object({
  platforms: z
    .array(z.enum(['TOPCV', 'VIETNAMWORKS', 'YBOX', 'JOBSGO', 'UPZI']))
    .optional(),
  vietnamWorksPages: z.number().int().min(1).max(25).optional().default(4),
  vietnamWorksStartPage: z.number().int().min(0).max(200).optional().default(0),
  vietnamWorksQuery: z.string().trim().optional().default(''),
  /** When true, only runs external crawl if the configured refresh interval has elapsed */
  onlyIfDue: z.boolean().optional().default(false),
  /** Optional Admin config update for auto-refresh interval (in minutes) */
  updateSchedule: z
    .object({
      refreshIntervalMinutes: z.number().int().min(5).max(1440),
      autoRefreshEnabled: z.boolean().default(true),
    })
    .optional(),
});

export async function GET(request: NextRequest) {
  const state = await ensureJobStoreHydratedFromCloud();
  const schedule = await getCloudSyncScheduleState();

  // Support Vercel Cron (`GET /api/jobs/realtime-sync?cron=1`) for automatic scheduled background refresh
  const isCronTrigger = request.nextUrl.searchParams.get('cron') === '1';
  if (isCronTrigger) {
    const report = await syncRealtimePlatformFeeds({
      probeNetwork: true,
      vietnamWorksPages: 4,
    });
    return NextResponse.json({
      success: true,
      cronTriggered: true,
      data: report,
    });
  }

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
      lastUpdatedAt: schedule?.lastSyncedAt || state.lastUpdatedAt,
      schedule: schedule ?? {
        lastSyncedAt: state.lastUpdatedAt,
        refreshIntervalMinutes: 30,
        autoRefreshEnabled: true,
        totalJobsCount: state.jobs.length,
        isDueForRefresh: false,
        nextRefreshAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      },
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

    // Handle Admin schedule update (refreshIntervalMinutes & autoRefreshEnabled)
    if (parsed.success && parsed.data.updateSchedule) {
      const userCtx = await resolveRequestUserContext();
      if (userCtx.isSupabaseAuthenticated && !userCtx.isAdmin) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'FORBIDDEN_ADMIN_ONLY',
              message:
                'Chỉ Quản trị viên (truongluc10012004@gmail.com) mới có quyền thay đổi lịch tự động làm mới dữ liệu.',
            },
          },
          { status: 403 }
        );
      }

      const updatedSchedule = await updateCloudSyncSchedule(
        parsed.data.updateSchedule
      );
      return NextResponse.json({
        success: true,
        data: { schedule: updatedSchedule },
      });
    }

    const onlyIfDue = parsed.success ? parsed.data.onlyIfDue : false;
    if (onlyIfDue) {
      const schedule = await getCloudSyncScheduleState();
      const hydrated = await ensureJobStoreHydratedFromCloud();
      if (
        schedule &&
        hydrated.jobs.length > 0 &&
        !schedule.isDueForRefresh
      ) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'SCHEDULE_NOT_DUE',
          data: {
            syncedAt: schedule.lastSyncedAt,
            totalJobsInDatabase: hydrated.jobs.length,
            newJobsInserted: 0,
            duplicatesSkipped: 0,
            platforms: [],
            schedule,
          },
        });
      }
    }

    const platforms = parsed.success ? parsed.data.platforms : undefined;
    const vietnamWorksPages = parsed.success
      ? parsed.data.vietnamWorksPages
      : 4;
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

    const updatedSchedule = await getCloudSyncScheduleState();

    return NextResponse.json({
      success: true,
      data: {
        ...report,
        schedule: updatedSchedule,
      },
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
