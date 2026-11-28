import { NextResponse, type NextRequest } from 'next/server';
import { getJobDetailById } from '@/modules/jobs/job-service';
import { ensureJobStoreHydratedFromCloud } from '@/modules/ingestion/cloud-job-store';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureJobStoreHydratedFromCloud();
  const { id } = await context.params;
  const job = getJobDetailById(id);

  if (!job) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Không tìm thấy tin tuyển dụng yêu cầu.',
        },
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    data: job,
  });
}
