// ============================================================================
// 1-CLICK BROWSER BOOKMARKLET / WEB CLIPPER API — JOBINTEL AI
// Receives live DOM-extracted job postings directly from the user's open
// browser tab on TopCV.vn, JobsGO.vn, YBOX.vn, VietnamWorks.com, or Upzi.vn.
// Because the user's own browser has legitimately loaded the page, this
// completely avoids server-side Cloudflare 403 blocks without ever needing
// user passwords or violating anti-bot rules.
// ============================================================================

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  detectPlatformFromUrl,
  extractStructuredJobFromHtmlOrJsonLd,
} from '@/modules/ingestion/platform-connectors';
import {
  loadJobDatabaseState,
  runIngestionPipelineOnRows,
  saveJobDatabaseState,
} from '@/modules/ingestion/pipeline';
import { enforceApiRateLimit } from '@/lib/security/auth-guard';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

const ClipperJobItemSchema = z.object({
  externalId: z.string().trim().optional().nullable(),
  title: z.string().trim().min(2),
  companyName: z.string().trim().min(2),
  location: z.string().trim().optional().nullable(),
  salary: z.string().trim().optional().nullable(),
  skills: z.string().trim().optional().nullable(),
  description: z.string().trim().min(10),
  originalUrl: z.string().trim().optional().nullable(),
});

const ClipperBatchPayloadSchema = z.object({
  pageUrl: z.string().trim().min(1),
  pageTitle: z.string().trim().optional(),
  jsonLdScripts: z.array(z.string()).optional().default([]),
  scrapedCards: z.array(ClipperJobItemSchema).optional().default([]),
});

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceApiRateLimit({
      request,
      scope: 'jobs-clipper-post',
      maxRequests: 25,
    });
    if (rateLimited) return rateLimited;

    const body: unknown = await request.json();
    const parsed = ClipperBatchPayloadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_CLIPPER_PAYLOAD',
            message: 'Dữ liệu gửi từ Browser Clipper không hợp lệ.',
            details: parsed.error.issues,
          },
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const { pageUrl, jsonLdScripts, scrapedCards } = parsed.data;
    const platform = detectPlatformFromUrl(pageUrl);
    const candidateRows: Array<Record<string, unknown>> = [];

    // 1. Parse any Schema.org JobPosting JSON-LD blocks found on the user's open page
    for (const block of jsonLdScripts) {
      const extracted = extractStructuredJobFromHtmlOrJsonLd({
        htmlOrJsonText: block,
        sourceUrl: pageUrl,
        fallbackPlatform: platform.code,
      });
      if (extracted.extractedRow) {
        candidateRows.push(extracted.extractedRow);
      }
    }

    // 2. Include all job cards scraped directly from the visible DOM list (TopCV, JobsGO, YBOX, VietnamWorks)
    for (const card of scrapedCards) {
      candidateRows.push({
        externalId: card.externalId || null,
        title: card.title,
        companyName: card.companyName,
        location: card.location || 'TP. Hồ Chí Minh',
        salary: card.salary || 'Thỏa thuận',
        skills: card.skills || null,
        description: card.description,
        originalUrl: card.originalUrl || pageUrl,
        sourceName: platform.name,
      });
    }

    if (candidateRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'NO_JOBS_DETECTED_ON_PAGE',
            message:
              'Không tìm thấy thẻ việc làm nào trên trang hiện tại. Hãy mở trang danh sách việc làm hoặc trang chi tiết JD của TopCV / JobsGO / YBOX / VietnamWorks rồi bấm lại.',
          },
        },
        { status: 422, headers: CORS_HEADERS }
      );
    }

    const currentState = loadJobDatabaseState();
    const { updatedState, summary } = runIngestionPipelineOnRows({
      rawRows: candidateRows,
      existingState: currentState,
      dataTier: 'VERIFIED',
      sourceCode: platform.code,
      sourceName: platform.name,
      fileName: `browser_clipper_${platform.domain}`,
    });

    saveJobDatabaseState(updatedState);

    return NextResponse.json(
      {
        success: true,
        data: {
          platformName: platform.name,
          platformCode: platform.code,
          detectedCount: candidateRows.length,
          insertedCount: summary.batch.inserted_rows,
          duplicateCount: summary.batch.duplicate_rows,
          totalJobsInDatabase: updatedState.jobs.length,
        },
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'CLIPPER_SERVER_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Lỗi máy chủ khi xử lý dữ liệu từ Browser Clipper.',
        },
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
