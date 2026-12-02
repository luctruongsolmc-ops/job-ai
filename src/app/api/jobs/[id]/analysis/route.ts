import { NextResponse, type NextRequest } from 'next/server';
import { getJobDetailById } from '@/modules/jobs/job-service';
import {
  getCachedJobAnalysis,
  analyzeAndCacheJobPosting,
} from '@/modules/ai/jd-analyzer';
import {
  ensureJobStoreHydratedFromCloud,
  fetchFullJobFromCloudById,
} from '@/modules/ingestion/cloud-job-store';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureJobStoreHydratedFromCloud();
  const { id } = await context.params;
  const localJob = getJobDetailById(id);
  const cloudFull = await fetchFullJobFromCloudById(id);
  const job = cloudFull && localJob ? { ...localJob, ...cloudFull } : localJob;

  if (!job) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Không tìm thấy tin tuyển dụng để lấy kết quả phân tích.',
        },
      },
      { status: 404 }
    );
  }

  let analysis = getCachedJobAnalysis(id);
  if (!analysis || analysis.content_hash !== job.content_hash) {
    analysis = analyzeAndCacheJobPosting(job);
  }

  return NextResponse.json({
    success: true,
    data: analysis,
  });
}
