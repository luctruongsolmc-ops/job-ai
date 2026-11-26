// ============================================================================
// SERVER AUTHENTICATION, MULTI-TENANT USER ISOLATION & CSRF GUARD — JOBINTEL AI
// Resolves the authenticated user identity from Supabase SSR cookies, enforces
// Same-Origin CSRF protection on state-changing requests, and extracts safe
// client identifiers for rate limiting.
// ============================================================================

import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { checkSlidingWindowRateLimit } from '@/lib/security/rate-limiter';

export const SUPER_ADMIN_EMAIL = 'truongluc10012004@gmail.com';

/**
 * Checks whether the given email belongs to the authorized System Admin (`truongluc10012004@gmail.com`).
 */
export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export interface RequestUserContext {
  userId: string;
  email: string | null;
  fullName: string | null;
  isAdmin: boolean;
  isSupabaseAuthenticated: boolean;
}

/**
 * Resolves the authenticated user's identity from Supabase SSR session cookies.
 * Ensures User A and User B are isolated by their unique `user.id`, and identifies
 * whether the user is the System Administrator (`truongluc10012004@gmail.com`).
 */
export async function resolveRequestUserContext(): Promise<RequestUserContext> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user && user.id) {
      const email = user.email ?? null;
      const fullName =
        (user.user_metadata?.full_name as string | undefined) ||
        email?.split('@')[0] ||
        null;
      return {
        userId: user.id,
        email,
        fullName,
        isAdmin: isSuperAdminEmail(email),
        isSupabaseAuthenticated: true,
      };
    }
  } catch {
    // Fallback below when running in offline local dev or unit test context
  }

  return {
    userId: 'local-user',
    email: null,
    fullName: null,
    isAdmin: false,
    isSupabaseAuthenticated: false,
  };
}

/**
 * Verifies Same-Origin CSRF header on state-changing requests (POST, PUT, DELETE, PATCH).
 * Blocks unauthorized cross-origin requests from external malicious websites.
 */
export function verifySameOriginCsrf(request: NextRequest): {
  valid: boolean;
  errorResponse?: NextResponse;
} {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { valid: true };
  }

  const origin = request.headers.get('origin');
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');

  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      const cleanHost = host.split(',')[0]!.trim().toLowerCase();
      const originHost = originUrl.host.toLowerCase();
      const isLocalDev =
        originUrl.hostname === 'localhost' ||
        originUrl.hostname === '127.0.0.1';

      if (originHost !== cleanHost && !isLocalDev) {
        return {
          valid: false,
          errorResponse: NextResponse.json(
            {
              success: false,
              error: {
                code: 'CSRF_ORIGIN_MISMATCH',
                message:
                  'Yêu cầu bị từ chối do vi phạm chính sách bảo mật Cross-Origin (CSRF Protection).',
              },
            },
            { status: 403 }
          ),
        };
      }
    } catch {
      return {
        valid: false,
        errorResponse: NextResponse.json(
          {
            success: false,
            error: {
              code: 'INVALID_ORIGIN_HEADER',
              message: 'Header Origin không hợp lệ.',
            },
          },
          { status: 403 }
        ),
      };
    }
  }

  return { valid: true };
}

/**
 * Enforces sliding-window rate limiting on an API route, combining userId and client IP.
 */
export function enforceApiRateLimit(params: {
  request: NextRequest;
  scope: string;
  userId?: string;
  maxRequests: number;
  windowMs?: number;
}): NextResponse | null {
  const rawForwarded = params.request.headers.get('x-forwarded-for') ?? '';
  const firstIp =
    rawForwarded
      .split(',')[0]
      ?.trim()
      .replace(/[^0-9a-fA-F.:]/g, '')
      .slice(0, 45) || 'local-ip';
  const identityKey = `${params.scope}:${params.userId || 'anon'}:${firstIp}`;

  const decision = checkSlidingWindowRateLimit({
    key: identityKey,
    maxRequests: params.maxRequests,
    windowMs: params.windowMs ?? 60_000,
  });

  if (!decision.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: `Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${decision.retryAfterSeconds} giây.`,
        },
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(decision.retryAfterSeconds),
        },
      }
    );
  }

  return null;
}
