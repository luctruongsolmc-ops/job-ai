import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getJobDetailById } from '@/modules/jobs/job-service';
import { analyzeAndCacheJobPosting } from '@/modules/ai/jd-analyzer';
import {
  ensureJobStoreHydratedFromCloud,
  fetchFullJobFromCloudById,
} from '@/modules/ingestion/cloud-job-store';
import { enrichJobFromOriginalUrl } from '@/modules/ingestion/jd-enricher';
import { hasRealJobDescription } from '@/modules/ingestion/jd-sanitizer';

export const dynamic = 'force-dynamic';

const AnalyzeBodySchema = z.object({
  forceRefresh: z.boolean().optional().default(false),
  fetchOriginalJd: z.boolean().optional().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureJobStoreHydratedFromCloud();
  const { id } = await context.params;
  const localJob = getJobDetailById(id);
  const cloudFull = await fetchFullJobFromCloudById(id);
  let job = cloudFull && localJob ? { ...localJob, ...cloudFull } : localJob;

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
  const fetchOriginalJd = parsed.success ? parsed.data.fetchOriginalJd : false;

  let enrichmentMeta: {
    enriched: boolean;
    sourceMethod: 'DIRECT_HTML' | 'FIRECRAWL' | 'ALREADY_COMPLETE' | 'UNAVAILABLE';
  } | null = null;

  if (fetchOriginalJd || (forceRefresh && !hasRealJobDescription(job))) {
    const res = await enrichJobFromOriginalUrl(job);
    job = { ...job, ...res.job };
    enrichmentMeta = {
      enriched: res.enriched,
      sourceMethod: res.sourceMethod,
    };
  }

  const analysis = analyzeAndCacheJobPosting(
    job,
    forceRefresh || Boolean(enrichmentMeta?.enriched)
  );

  return NextResponse.json({
    success: true,
    data: analysis,
    job,
    enrichment: enrichmentMeta,
  });
}
