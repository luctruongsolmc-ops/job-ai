import { NextResponse, type NextRequest } from 'next/server';
import { getMatchReportById } from '@/modules/matching/matching-engine';
import { resolveRequestUserContext } from '@/lib/security/auth-guard';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userCtx = await resolveRequestUserContext();
  const { id } = await context.params;
  const report = getMatchReportById(id, userCtx.userId);

  if (!report) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'MATCH_NOT_FOUND',
          message:
            'Không tìm thấy bản ghi kết quả phân tích Matching hoặc bạn không có quyền truy cập.',
        },
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    data: report,
  });
}
