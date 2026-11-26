import { NextResponse, type NextRequest } from 'next/server';
import {
  computeMarketAnalytics,
  MarketFilterSchema,
} from '@/modules/market/market-analytics';

export async function GET(request: NextRequest) {
  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = MarketFilterSchema.parse(rawParams);
  const analytics = computeMarketAnalytics(parsed);

  return NextResponse.json({
    success: true,
    data: {
      jobPostingTrend: analytics.charts.jobPostingTrend,
      experienceLevelDistribution: analytics.charts.experienceLevelDistribution,
      dataFreshness: analytics.dataFreshness,
    },
  });
}
