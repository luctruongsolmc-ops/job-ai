import { NextResponse, type NextRequest } from 'next/server';
import { loadMatchHistoryStore } from '@/modules/matching/matching-engine';
import { resolveRequestUserContext } from '@/lib/security/auth-guard';

export async function GET(request: NextRequest) {
  const userCtx = await resolveRequestUserContext();
  const jobId = request.nextUrl.searchParams.get('jobId');
  const allForUser = loadMatchHistoryStore(userCtx.userId);

  const filtered = jobId
    ? allForUser.filter((m) => m.job_id === jobId)
    : allForUser;

  return NextResponse.json({
    success: true,
    data: filtered,
  });
}
