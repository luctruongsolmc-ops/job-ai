import { NextResponse, type NextRequest } from 'next/server';
import {
  searchAndFilterJobs,
  JobSearchQuerySchema,
} from '@/modules/jobs/job-service';
import { ensureJobStoreHydratedFromCloud } from '@/modules/ingestion/cloud-job-store';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  await ensureJobStoreHydratedFromCloud();
  const { searchParams } = request.nextUrl;
  const rawParams = Object.fromEntries(searchParams.entries());

  const parsed = JobSearchQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INVALID_QUERY_PARAMS',
          message: 'Tham số tìm kiếm hoặc bộ lọc không hợp lệ.',
          details: parsed.error.issues,
        },
      },
      { status: 400 }
    );
  }

  const result = searchAndFilterJobs(parsed.data);

  return NextResponse.json({
    success: true,
    data: result.items,
    meta: {
      pagination: result.pagination,
      facets: result.facets,
      dataFreshness: result.lastUpdatedAt,
    },
  });
}
