import { NextResponse, type NextRequest } from 'next/server';
import { getJobDetailById } from '@/modules/jobs/job-service';
import {
  getCachedJobAnalysis,
  analyzeAndCacheJobPosting,
} from '@/modules/ai/jd-analyzer';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const job = getJobDetailById(id);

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
  if (!analysis) {
    analysis = analyzeAndCacheJobPosting(job);
  }

  return NextResponse.json({
    success: true,
    data: analysis,
  });
}
