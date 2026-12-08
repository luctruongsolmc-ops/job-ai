import { NextResponse, type NextRequest } from 'next/server';
import {
  CopilotChatRequestSchema,
  generateCopilotResponse,
} from '@/modules/ai/copilot-service';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limiter';
import { ensureJobStoreHydratedFromCloud } from '@/modules/ingestion/cloud-job-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    await ensureJobStoreHydratedFromCloud();
    const clientIp =
      request.headers.get('x-forwarded-for') ?? 'local-copilot-user';
    const rateCheck = checkSlidingWindowRateLimit({
      key: `copilot:${clientIp}`,
      maxRequests: 30,
      windowMs: 60_000,
    });

    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: `Bạn đã gửi quá nhiều yêu cầu tới AI Career Copilot. Vui lòng thử lại sau ${rateCheck.retryAfterSeconds} giây.`,
          },
        },
        { status: 429 }
      );
    }

    const body: unknown = await request.json();
    const parsed = CopilotChatRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_COPILOT_REQUEST',
            message: 'Nội dung câu hỏi gửi tới AI Career Copilot không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    const response = await generateCopilotResponse(parsed.data);

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'COPILOT_ENGINE_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Đã xảy ra lỗi khi xử lý yêu cầu AI Career Copilot.',
        },
      },
      { status: 500 }
    );
  }
}
