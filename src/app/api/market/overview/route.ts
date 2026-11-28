import { NextResponse, type NextRequest } from 'next/server';
import {
  computeMarketAnalytics,
  MarketFilterSchema,
} from '@/modules/market/market-analytics';
import { ensureJobStoreHydratedFromCloud } from '@/modules/ingestion/cloud-job-store';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  await ensureJobStoreHydratedFromCloud();
  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = MarketFilterSchema.safeParse(rawParams);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INVALID_MARKET_FILTERS',
          message: 'Tham số bộ lọc thống kê thị trường không hợp lệ.',
          details: parsed.error.issues,
        },
      },
      { status: 400 }
    );
  }

  const analytics = computeMarketAnalytics(parsed.data);

  return NextResponse.json({
    success: true,
    data: analytics,
  });
}
