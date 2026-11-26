import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  loadCareerStore,
  updateConfirmedUserSkills,
} from '@/modules/career/career-service';
import { CANONICAL_SKILLS_DICTIONARY } from '@/modules/skills/skill-normalizer';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const UpdateSkillsRequestSchema = z.object({
  skills: z.array(
    z.object({
      rawOrCanonicalName: z.string().trim().min(1),
      proficiencyLevel: z.number().int().min(1).max(5),
      yearsOfExperience: z.number().min(0).max(40).optional().default(1),
      source: z
        .enum(['MANUAL', 'RESUME_CONFIRMED', 'ASSESSMENT'])
        .optional()
        .default('MANUAL'),
      evidenceText: z.string().nullable().optional(),
    })
  ),
});

export async function GET() {
  const userCtx = await resolveRequestUserContext();
  const store = loadCareerStore(userCtx.userId);
  return NextResponse.json({
    success: true,
    data: {
      userSkills: store.skills,
      canonicalCatalog: CANONICAL_SKILLS_DICTIONARY,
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
      scope: 'career-skills-update',
      userId: userCtx.userId,
      maxRequests: 25,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = UpdateSkillsRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_SKILLS_PAYLOAD',
            message:
              'Dữ liệu kỹ năng không hợp lệ. Mức độ thành thạo phải nằm trong thang 1–5.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    const updatedSkills = updateConfirmedUserSkills(
      parsed.data.skills,
      userCtx.userId
    );

    return NextResponse.json({
      success: true,
      data: updatedSkills,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'SKILLS_UPDATE_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Không thể cập nhật danh sách kỹ năng.',
        },
      },
      { status: 500 }
    );
  }
}
