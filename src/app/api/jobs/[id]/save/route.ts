import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  getJobDetailById,
  upsertSavedJob,
  removeSavedJob,
  listSavedJobsWithDetails,
} from '@/modules/jobs/job-service';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const SaveJobBodySchema = z.object({
  applicationStatus: z
    .enum(['SAVED', 'APPLIED', 'INTERVIEW', 'REJECTED', 'OFFER', 'ACCEPTED'])
    .optional()
    .default('SAVED'),
  notes: z.string().max(2000).optional(),
});

export async function GET() {
  const userCtx = await resolveRequestUserContext();
  const list = listSavedJobsWithDetails(userCtx.userId);
  return NextResponse.json({
    success: true,
    data: list,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifySameOriginCsrf(request);
  if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

  const userCtx = await resolveRequestUserContext();
  const rateLimited = enforceApiRateLimit({
    request,
    scope: 'saved-jobs-mutate',
    userId: userCtx.userId,
    maxRequests: 40,
  });
  if (rateLimited) return rateLimited;

  const { id } = await context.params;
  const job = getJobDetailById(id, userCtx.userId);

  if (!job) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Không tìm thấy tin tuyển dụng để lưu.',
        },
      },
      { status: 404 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = SaveJobBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Trạng thái ứng tuyển hoặc ghi chú không hợp lệ.',
          details: parsed.error.issues,
        },
      },
      { status: 400 }
    );
  }

  const savedEntry = upsertSavedJob({
    userId: userCtx.userId,
    jobId: id,
    applicationStatus: parsed.data.applicationStatus,
    notes: parsed.data.notes,
  });

  return NextResponse.json({
    success: true,
    data: savedEntry,
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifySameOriginCsrf(request);
  if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

  const userCtx = await resolveRequestUserContext();
  const { id } = await context.params;
  const removed = removeSavedJob({
    userId: userCtx.userId,
    jobId: id,
  });

  return NextResponse.json({
    success: true,
    data: {
      removed,
      jobId: id,
    },
  });
}
