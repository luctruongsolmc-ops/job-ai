import { NextResponse, type NextRequest } from 'next/server';
import {
  loadCareerStore,
  updateConfirmedCareerProfile,
  CareerProfileUpdateSchema,
} from '@/modules/career/career-service';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

export async function GET() {
  const userCtx = await resolveRequestUserContext();
  const store = loadCareerStore(userCtx.userId);
  return NextResponse.json({
    success: true,
    data: {
      profile: store.profile,
      skills: store.skills,
      resumes: store.resumes,
    },
  });
}

export async function PUT(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const userCtx = await resolveRequestUserContext();
    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'career-profile-update',
      userId: userCtx.userId,
      maxRequests: 25,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = CareerProfileUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Thông tin hồ sơ nghề nghiệp không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    const updated = updateConfirmedCareerProfile(parsed.data, userCtx.userId);

    return NextResponse.json({
      success: true,
      data: updated.profile,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'PROFILE_UPDATE_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi khi cập nhật hồ sơ nghề nghiệp.',
        },
      },
      { status: 500 }
    );
  }
}
