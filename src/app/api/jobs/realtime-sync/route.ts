import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { syncRealtimePlatformFeeds } from '@/modules/ingestion/realtime-sync';
import { VIETNAM_JOB_CONNECTORS } from '@/modules/ingestion/platform-connectors';
import {
  ensureJobStoreHydratedFromCloud,
  getCloudSyncScheduleState,
  markCloudTierSynced,
  updateCloudSyncSchedule,
} from '@/modules/ingestion/cloud-job-store';
import {
  verifySameOriginCsrf,
  enforceApiRateLimit,
  resolveRequestUserContext,
} from '@/lib/security/auth-guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type SyncablePlatformCode =
  | 'TOPCV'
  | 'VIETNAMWORKS'
  | 'YBOX'
  | 'JOBSGO'
  | 'UPZI';

const FIRECRAWL_PORTALS: SyncablePlatformCode[] = [
  'TOPCV',
  'YBOX',
  'JOBSGO',
  'UPZI',
];

const RealtimeSyncBodySchema = z.object({
  platforms: z
    .array(z.enum(['TOPCV', 'VIETNAMWORKS', 'YBOX', 'JOBSGO', 'UPZI']))
    .optional(),
  vietnamWorksPages: z.number().int().min(1).max(25).optional().default(2),
  vietnamWorksStartPage: z.number().int().min(0).max(200).optional().default(0),
  vietnamWorksQuery: z.string().trim().optional().default(''),
  /** When true, enforces dual schedule: VietnamWorks every 5 min, TopCV/YBOX/JobsGO/Upzi every 3h */
  onlyIfDue: z.boolean().optional().default(false),
  /** Optional Admin config update for dual auto-refresh intervals & auto-expanding storage */
  updateSchedule: z
    .object({
      refreshIntervalMinutes: z.number().int().min(5).max(1440).optional(),
      vnwIntervalMinutes: z.number().int().min(5).max(1440).optional(),
      firecrawlIntervalMinutes: z.number().int().min(30).max(1440).optional(),
      autoRefreshEnabled: z.boolean().default(true),
      autoExpandStorage: z.boolean().optional().default(true),
    })
    .optional(),
});

type CronTierFilter = 'all' | 'vietnamworks' | 'firecrawl';

async function executeScheduledDualTierSync(
  vietnamWorksPages: number,
  tierFilter: CronTierFilter = 'all'
) {
  const schedule = await getCloudSyncScheduleState();
  const hydrated = await ensureJobStoreHydratedFromCloud();

  const duePlatforms: SyncablePlatformCode[] = [];
  const allowVnw = tierFilter === 'all' || tierFilter === 'vietnamworks';
  const allowFirecrawl = tierFilter === 'all' || tierFilter === 'firecrawl';

  const runVnw =
    allowVnw && (!schedule || schedule.vnwIsDue || hydrated.jobs.length === 0);
  const runFirecrawl =
    allowFirecrawl &&
    (!schedule || schedule.firecrawlIsDue || hydrated.jobs.length === 0);

  if (runVnw) duePlatforms.push('VIETNAMWORKS');
  if (runFirecrawl) duePlatforms.push(...FIRECRAWL_PORTALS);

  if (duePlatforms.length === 0) {
    return {
      skipped: true as const,
      reason: 'SCHEDULE_NOT_DUE',
      schedule,
      totalJobsInDatabase: hydrated.jobs.length,
    };
  }

  const report = await syncRealtimePlatformFeeds({
    platforms: duePlatforms,
    probeNetwork: true,
    vietnamWorksPages,
  });

  if (runVnw && runFirecrawl) {
    await markCloudTierSynced('ALL', {
      newJobsInserted: report.newJobsInserted,
      duplicatesSkipped: report.duplicatesSkipped,
    });
  } else if (runVnw) {
    await markCloudTierSynced('VIETNAMWORKS', {
      newJobsInserted: report.newJobsInserted,
      duplicatesSkipped: report.duplicatesSkipped,
    });
  } else if (runFirecrawl) {
    await markCloudTierSynced('FIRECRAWL_PORTALS', {
      newJobsInserted: report.newJobsInserted,
      duplicatesSkipped: report.duplicatesSkipped,
    });
  }

  const updatedSchedule = await getCloudSyncScheduleState();
  return {
    skipped: false as const,
    report,
    schedule: updatedSchedule,
    ranTiers: {
      vietnamWorks: runVnw,
      firecrawlPortals: runFirecrawl,
    },
  };
}

export async function GET(request: NextRequest) {
  // Support external/GitHub Actions Cron (`GET /api/jobs/realtime-sync?cron=1[&tier=vietnamworks|firecrawl]`)
  // Automatically enforces 5-min VietnamWorks rule & 3-hour Firecrawl (TopCV/YBOX/JobsGO/Upzi) rule
  const isCronTrigger = request.nextUrl.searchParams.get('cron') === '1';
  if (isCronTrigger) {
    const rawTier = (
      request.nextUrl.searchParams.get('tier') || 'all'
    ).toLowerCase();
    const tierFilter: CronTierFilter =
      rawTier === 'vietnamworks'
        ? 'vietnamworks'
        : rawTier === 'firecrawl'
        ? 'firecrawl'
        : 'all';

    const result = await executeScheduledDualTierSync(2, tierFilter);
    if (result.skipped) {
      return NextResponse.json({
        success: true,
        cronTriggered: true,
        tier: tierFilter,
        skipped: true,
        reason: result.reason,
        data: {
          totalJobsInDatabase: result.totalJobsInDatabase,
          schedule: result.schedule,
        },
      });
    }
    return NextResponse.json({
      success: true,
      cronTriggered: true,
      tier: tierFilter,
      ranTiers: result.ranTiers,
      data: {
        ...result.report,
        schedule: result.schedule,
      },
    });
  }

  const state = await ensureJobStoreHydratedFromCloud();
  const schedule = await getCloudSyncScheduleState();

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

  const nowIso = new Date().toISOString();
  return NextResponse.json({
    success: true,
    data: {
      platforms,
      totalJobsInDatabase: state.jobs.length,
      lastUpdatedAt: schedule?.lastSyncedAt || state.lastUpdatedAt,
      schedule: schedule ?? {
        lastSyncedAt: state.lastUpdatedAt,
        refreshIntervalMinutes: 5,
        autoRefreshEnabled: true,
        totalJobsCount: state.jobs.length,
        isDueForRefresh: false,
        nextRefreshAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        vnwIntervalMinutes: 5,
        vnwLastSyncedAt: nowIso,
        vnwIsDue: false,
        vnwNextRefreshAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        firecrawlIntervalMinutes: 180,
        firecrawlLastSyncedAt: nowIso,
        firecrawlIsDue: false,
        firecrawlNextRefreshAt: new Date(
          Date.now() + 180 * 60_000
        ).toISOString(),
        autoExpandStorage: true,
        currentCapacityLimit: 50000,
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
      maxRequests: 20,
    });
    if (rateLimited) return rateLimited;

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const parsed = RealtimeSyncBodySchema.safeParse(body);

    // Handle Admin dual-schedule update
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
    const vietnamWorksPages = parsed.success
      ? parsed.data.vietnamWorksPages
      : 2;

    if (onlyIfDue) {
      const result = await executeScheduledDualTierSync(vietnamWorksPages);
      if (result.skipped) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: result.reason,
          data: {
            syncedAt: result.schedule?.lastSyncedAt ?? new Date().toISOString(),
            totalJobsInDatabase: result.totalJobsInDatabase,
            newJobsInserted: 0,
            duplicatesSkipped: 0,
            platforms: [],
            schedule: result.schedule,
          },
        });
      }

      return NextResponse.json({
        success: true,
        ranTiers: result.ranTiers,
        data: {
          ...result.report,
          schedule: result.schedule,
        },
      });
    }

    // Manual forced sync
    const platforms = parsed.success ? parsed.data.platforms : undefined;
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

    const syncedVnw =
      !platforms || platforms.includes('VIETNAMWORKS');
    const syncedFc =
      !platforms ||
      platforms.some((p) => FIRECRAWL_PORTALS.includes(p));
    if (syncedVnw && syncedFc) {
      await markCloudTierSynced('ALL');
    } else if (syncedVnw) {
      await markCloudTierSynced('VIETNAMWORKS');
    } else if (syncedFc) {
      await markCloudTierSynced('FIRECRAWL_PORTALS');
    }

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
