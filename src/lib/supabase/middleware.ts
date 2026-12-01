import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getPublicEnv } from '@/lib/config/env';
import {
  SECURITY_RESPONSE_HEADERS,
  sanitizeInternalRedirectPath,
} from '@/lib/security/rate-limiter';

const PROTECTED_PATH_PREFIXES = [
  '/career',
  '/skills',
  '/saved-jobs',
  '/settings',
];

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_RESPONSE_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

export async function updateSessionAndGuardRoutes(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const pathname = request.nextUrl.pathname;

  // Fast path 1: Skip redundant Supabase Auth network roundtrip on `/api/*` routes
  // (API route handlers enforce their own auth/CSRF/rate-limit guards directly)
  if (pathname.startsWith('/api/')) {
    return applySecurityHeaders(supabaseResponse);
  }

  const isProtectedRoute = PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = pathname === '/login' || pathname === '/register';

  // Fast path 2: On public browsing routes (`/`, `/dashboard`, `/jobs`, `/market/*`),
  // if no Supabase session cookie exists, return immediately in 0ms instead of calling Supabase Auth API
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-'));
  if (!isProtectedRoute && !isAuthPage && !hasSupabaseCookie) {
    return applySecurityHeaders(supabaseResponse);
  }

  const env = getPublicEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    // SEC-03: Fail-Closed in production if auth credentials are missing
    if (isProtectedRoute && process.env.NODE_ENV === 'production') {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set(
        'redirectTo',
        sanitizeInternalRedirectPath(pathname)
      );
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }
    return applySecurityHeaders(supabaseResponse);
  }

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedRoute && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set(
      'redirectTo',
      sanitizeInternalRedirectPath(pathname)
    );
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if ((pathname === '/login' || pathname === '/register') && user) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = '/dashboard';
    return applySecurityHeaders(NextResponse.redirect(dashboardUrl));
  }

  return applySecurityHeaders(supabaseResponse);
}
