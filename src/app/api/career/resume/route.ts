import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  stageResumeForUserReview,
  loadCareerStore,
  redactPersonalIdentifiers,
} from '@/modules/career/career-service';
import { extractTextFromResumeBuffer } from '@/modules/career/resume-file-extractor';
import {
  resolveRequestUserContext,
  verifySameOriginCsrf,
  enforceApiRateLimit,
} from '@/lib/security/auth-guard';

const UploadResumePayloadSchema = z.object({
  fileName: z.string().trim().min(1),
  mimeType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().positive(),
  extractedText: z
    .string()
    .trim()
    .min(10, 'Nội dung văn bản CV phải có ít nhất 10 ký tự để phân tích.'),
});

export async function GET() {
  const userCtx = await resolveRequestUserContext();
  const store = loadCareerStore(userCtx.userId);
  return NextResponse.json({
    success: true,
    data: store.resumes,
  });
}

export async function POST(request: NextRequest) {
  try {
    const csrf = verifySameOriginCsrf(request);
    if (!csrf.valid && csrf.errorResponse) return csrf.errorResponse;

    const userCtx = await resolveRequestUserContext();
    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'career-resume-upload',
      userId: userCtx.userId,
      maxRequests: 15,
    });
    if (rateLimited) return rateLimited;

    const contentType = request.headers.get('content-type') || '';

    // 1. Handle direct binary file upload (multipart/form-data)
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const uploadedFile = formData.get('file');
      const manualText =
        typeof formData.get('extractedText') === 'string'
          ? String(formData.get('extractedText')).trim()
          : '';

      if (!uploadedFile || typeof uploadedFile === 'string') {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'MISSING_FILE',
              message: 'Vui lòng chọn tệp CV (.pdf hoặc .docx) để tải lên.',
            },
          },
          { status: 400 }
        );
      }

      const fileObj = uploadedFile as File;
      const fileName = fileObj.name || 'uploaded_cv.pdf';
      const lowerName = fileName.toLowerCase();
      const mimeType =
        fileObj.type ||
        (lowerName.endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf');
      const arrayBuf = await fileObj.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      const extractedFromBuffer = extractTextFromResumeBuffer({
        buffer,
        fileName,
        mimeType,
      });

      const finalExtractedText =
        extractedFromBuffer.trim().length >= 15
          ? extractedFromBuffer.trim()
          : manualText;

      if (finalExtractedText.length < 10) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'UNREADABLE_CV_TEXT',
              message:
                'Không thể đọc được lớp văn bản từ tệp CV này (có thể là ảnh scan thuần). Vui lòng tải lên tệp PDF/DOCX xuất từ văn bản hoặc dán nội dung CV.',
            },
          },
          { status: 422 }
        );
      }

      const { validation, resume } = stageResumeForUserReview(
        {
          fileName,
          mimeType,
          fileSizeBytes: buffer.length,
          extractedText: finalExtractedText,
          headerBytes: buffer.subarray(0, 8),
        },
        userCtx.userId
      );

      if (!validation.valid || !resume) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'FILE_VALIDATION_REJECTED',
              message:
                validation.error || 'Tệp CV không vượt qua kiểm tra bảo mật.',
            },
          },
          { status: 422 }
        );
      }

      return NextResponse.json({
        success: true,
        data: resume,
        extractedText: redactPersonalIdentifiers(finalExtractedText),
      });
    }

    // 2. Handle JSON payload (text + metadata)
    const body: unknown = await request.json();
    const parsed = UploadResumePayloadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_RESUME_UPLOAD',
            message: 'Dữ liệu tải lên CV không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400 }
      );
    }

    const { validation, resume } = stageResumeForUserReview(
      {
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType,
        fileSizeBytes: parsed.data.fileSizeBytes,
        extractedText: parsed.data.extractedText,
      },
      userCtx.userId
    );

    if (!validation.valid || !resume) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'FILE_VALIDATION_REJECTED',
            message:
              validation.error || 'Tệp CV không vượt qua kiểm tra bảo mật.',
          },
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      data: resume,
      extractedText: redactPersonalIdentifiers(parsed.data.extractedText),
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'RESUME_UPLOAD_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Đã xảy ra lỗi khi tải lên và bóc tách CV.',
        },
      },
      { status: 500 }
    );
  }
}
