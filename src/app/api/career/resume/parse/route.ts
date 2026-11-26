import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  confirmStagedResumeIntoProfile,
  parseResumeTextToStructuredDraft,
  ResumeParsedDraftSchema,
} from '@/modules/career/career-service';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const ParseOrConfirmResumeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('PARSE_TEXT'),
    rawText: z.string().trim().min(10, 'Văn bản CV quá ngắn.'),
  }),
  z.object({
    action: z.literal('CONFIRM_DRAFT'),
    resumeId: z.string().trim().min(1),
    reviewedDraft: ResumeParsedDraftSchema,
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const userCtx = await resolveRequestUserContext();
    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'career-resume-parse',
      userId: userCtx.userId,
      maxRequests: 20,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = ParseOrConfirmResumeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu trích xuất hoặc xác nhận CV không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'PARSE_TEXT') {
      const draft = parseResumeTextToStructuredDraft(parsed.data.rawText);
      return NextResponse.json({
        success: true,
        data: {
          parseStatus: 'PENDING_REVIEW',
          draft,
        },
      });
    }

    // action === 'CONFIRM_DRAFT'
    const updatedStore = confirmStagedResumeIntoProfile(
      {
        resumeId: parsed.data.resumeId,
        reviewedDraft: parsed.data.reviewedDraft,
      },
      userCtx.userId
    );

    return NextResponse.json({
      success: true,
      data: {
        parseStatus: 'CONFIRMED',
        profile: updatedStore.profile,
        skills: updatedStore.skills,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'RESUME_PARSE_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi trong quá trình xử lý dữ liệu CV.',
        },
      },
      { status: 500 }
    );
  }
}
