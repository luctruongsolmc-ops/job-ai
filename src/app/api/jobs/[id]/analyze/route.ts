import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getJobDetailById } from '@/modules/jobs/job-service';
import { analyzeAndCacheJobPosting } from '@/modules/ai/jd-analyzer';

const AnalyzeBodySchema = z.object({
  forceRefresh: z.boolean().optional().default(false),
});

export async function POST(
  request: NextRequest,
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
          message: 'Không tìm thấy tin tuyển dụng để phân tích AI.',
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

  const parsed = AnalyzeBodySchema.safeParse(body);
  const forceRefresh = parsed.success ? parsed.data.forceRefresh : false;

  const analysis = analyzeAndCacheJobPosting(job, forceRefresh);

  return NextResponse.json({
    success: true,
    data: analysis,
  });
}
