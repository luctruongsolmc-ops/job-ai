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
  const parsed = MarketFilterSchema.parse(rawParams);
  const analytics = computeMarketAnalytics(parsed);

  return NextResponse.json({
    success: true,
    data: {
      topRequiredSkills: analytics.charts.topRequiredSkills,
      mostDemandedSkills: analytics.kpis.mostDemandedSkills,
      dataFreshness: analytics.dataFreshness,
    },
  });
}
