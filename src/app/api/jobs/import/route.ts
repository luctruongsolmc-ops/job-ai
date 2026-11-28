import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  ingestCsvTextIntoStore,
  loadJobDatabaseState,
  runIngestionPipelineOnRows,
  saveJobDatabaseState,
} from '@/modules/ingestion/pipeline';
import {
  ensureJobStoreHydratedFromCloud,
  persistJobsToSupabaseCloud,
} from '@/modules/ingestion/cloud-job-store';
import { VIETNAM_SAMPLE_JOB_SEED } from '@/modules/ingestion/seed-data';
import {
  verifySameOriginCsrf,
  enforceApiRateLimit,
  resolveRequestUserContext,
} from '@/lib/security/auth-guard';

const ImportRequestSchema = z.object({
  mode: z.enum(['CSV', 'RESEED_SAMPLE']).default('CSV'),
  csvText: z.string().optional(),
  fileName: z.string().max(200).optional(),
  sourceName: z.string().max(120).default('CSV Upload'),
  dataTier: z
    .enum(['RAW', 'CLEANED', 'ENRICHED', 'VERIFIED', 'SAMPLE'])
    .default('CLEANED'),
});

export async function GET() {
  const state = await ensureJobStoreHydratedFromCloud();
  const sampleCount = state.jobs.filter((j) => j.data_tier === 'SAMPLE').length;
  const realCount = state.jobs.filter((j) => j.data_tier !== 'SAMPLE').length;
  const disclosedSalaryCount = state.jobs.filter(
    (j) => j.is_salary_disclosed
  ).length;

  return NextResponse.json({
    success: true,
    data: {
      totalJobs: state.jobs.length,
      sampleCount,
      realCount,
      disclosedSalaryCount,
      batches: state.batches.slice(0, 15),
      recentHistory: state.history.slice(-15).reverse(),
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
              'Chỉ Quản trị viên hệ thống (truongluc10012004@gmail.com) mới có quyền quản lý và nạp dữ liệu hệ thống.',
          },
        },
        { status: 403 }
      );
    }

    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'jobs-csv-import',
      maxRequests: 15,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = ImportRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu yêu cầu Import không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    if (parsed.data.mode === 'RESEED_SAMPLE') {
      const currentState = loadJobDatabaseState();
      const { updatedState, summary } = runIngestionPipelineOnRows({
        rawRows: VIETNAM_SAMPLE_JOB_SEED as unknown as Array<
          Record<string, unknown>
        >,
        existingState: currentState,
        dataTier: 'SAMPLE',
        sourceCode: 'SAMPLE_SEED',
        sourceName: 'Vietnam Multi-Industry Sample Seed',
        fileName: 'vietnam_sample_jobs_seed.json',
      });
      saveJobDatabaseState(updatedState);
      return NextResponse.json({
        success: true,
        data: summary,
      });
    }

    if (!parsed.data.csvText || !parsed.data.csvText.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'EMPTY_CSV',
            message: 'Nội dung CSV không được để trống.',
          },
        },
        { status: 400 }
      );
    }

    const summary = ingestCsvTextIntoStore({
      csvText: parsed.data.csvText,
      dataTier: parsed.data.dataTier,
      sourceName: parsed.data.sourceName,
      fileName: parsed.data.fileName,
    });

    if (summary.insertedJobs.length > 0) {
      await persistJobsToSupabaseCloud(summary.insertedJobs, {
        source: parsed.data.sourceName,
        inserted: summary.insertedJobs.length,
      });
    }

    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'IMPORT_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Đã xảy ra lỗi khi xử lý lô dữ liệu.',
        },
      },
      { status: 500 }
    );
  }
}
