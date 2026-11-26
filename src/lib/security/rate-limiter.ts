// ============================================================================
// SECURITY RATE LIMITER, XSS INPUT SANITIZER, SSRF & CSRF GUARD — JOBINTEL AI
// Protects all forms, comments/notes, CV uploads, clipper inputs, and AI endpoints
// from Stored/Reflected/DOM XSS, SSRF, CSRF, Memory Exhaustion DoS, and token abuse.
// ============================================================================

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

interface BucketRecord {
  count: number;
  windowStartMs: number;
}

const MEMORY_BUCKETS = new Map<string, BucketRecord>();
const MAX_BUCKET_ENTRIES = 5000;

function evictExpiredOrOverflowBuckets(nowMs: number, windowMs: number): void {
  if (MEMORY_BUCKETS.size < MAX_BUCKET_ENTRIES) return;
  for (const [k, rec] of MEMORY_BUCKETS.entries()) {
    if (nowMs - rec.windowStartMs >= windowMs) {
      MEMORY_BUCKETS.delete(k);
    }
  }
  // If still full after expiring old entries, evict oldest inserted keys (FIFO)
  while (MEMORY_BUCKETS.size >= MAX_BUCKET_ENTRIES) {
    const oldestKey = MEMORY_BUCKETS.keys().next().value;
    if (!oldestKey) break;
    MEMORY_BUCKETS.delete(oldestKey);
  }
}

export function checkSlidingWindowRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs?: number;
  nowMs?: number;
}): RateLimitDecision {
  const windowMs = params.windowMs ?? 60_000;
  const nowMs = params.nowMs ?? Date.now();
  const safeKey = String(params.key || 'anonymous').slice(0, 128);

  const existing = MEMORY_BUCKETS.get(safeKey);
  if (!existing || nowMs - existing.windowStartMs >= windowMs) {
    evictExpiredOrOverflowBuckets(nowMs, windowMs);
    MEMORY_BUCKETS.set(safeKey, {
      count: 1,
      windowStartMs: nowMs,
    });
    return {
      allowed: true,
      remaining: Math.max(0, params.maxRequests - 1),
      resetAtMs: nowMs + windowMs,
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= params.maxRequests) {
    const resetAtMs = existing.windowStartMs + windowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAtMs - nowMs) / 1000)
    );
    return {
      allowed: false,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  MEMORY_BUCKETS.set(safeKey, existing);

  return {
    allowed: true,
    remaining: Math.max(0, params.maxRequests - existing.count),
    resetAtMs: existing.windowStartMs + windowMs,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimiterBuckets(): void {
  MEMORY_BUCKETS.clear();
}

/**
 * Decodes HTML entities used by attackers to obfuscate `javascript:` or `<script>` payloads
 * (e.g. `&#x6a;avascript:` or `&#106;avascript:`).
 */
function decodeObfuscatedEntities(input: string): string {
  return input
    .replace(/&#x0*([0-9a-fA-F]+);?/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#0*(\d+);?/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

/**
 * Strict XSS & HTML Injection Sanitizer for all user inputs, comments, notes, and forms.
 * Strips executable blocks (<script>, <iframe>, <object>, <embed>, <svg>, <style>),
 * all quoted/unquoted/backtick event handlers (onerror=, onload=, onclick=...),
 * dangerous URI schemes (javascript:, vbscript:, data:text/html), and raw HTML tags.
 */
export function sanitizeUntrustedInput(raw: string): string {
  if (!raw) return '';
  let text = decodeObfuscatedEntities(String(raw)).replace(/\u0000/g, '');

  // 1. Remove paired executable tags and their inner payloads completely
  text = text
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\s*iframe\b[^>]*>[\s\S]*?<\s*\/\s*iframe\s*>/gi, '')
    .replace(/<\s*object\b[^>]*>[\s\S]*?<\s*\/\s*object\s*>/gi, '')
    .replace(/<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, '')
    .replace(/<\s*svg\b[^>]*>[\s\S]*?<\s*\/\s*svg\s*>/gi, '')
    .replace(/<\s*math\b[^>]*>[\s\S]*?<\s*\/\s*math\s*>/gi, '');

  // 2. Remove any self-closing or unclosed dangerous HTML tags
  text = text.replace(
    /<\s*\/?\s*(?:script|iframe|frame|frameset|object|embed|applet|svg|math|img|video|audio|source|body|html|head|style|link|meta|base|form|input|button|textarea|select|option|details|marquee|blink|template|noscript|xss)\b[^>]*>?/gi,
    ''
  );

  // 3. Remove ALL inline event handlers (quoted, single-quoted, backtick-quoted, or unquoted e.g. onerror=alert(1))
  text = text
    .replace(/\bon[a-z]{2,30}\s*=\s*"[^"]*"/gi, '')
    .replace(/\bon[a-z]{2,30}\s*=\s*'[^']*'/gi, '')
    .replace(/\bon[a-z]{2,30}\s*=\s*`[^`]*`/gi, '')
    .replace(/\bon[a-z]{2,30}\s*=\s*[^\s>]+/gi, '');

  // 4. Strip dangerous protocol schemes even when split by tabs/newlines (e.g. j\navascript:, vbscript:, data:text/html)
  text = text
    .replace(
      /j[\s\x00-\x1f]*a[\s\x00-\x1f]*v[\s\x00-\x1f]*a[\s\x00-\x1f]*s[\s\x00-\x1f]*c[\s\x00-\x1f]*r[\s\x00-\x1f]*i[\s\x00-\x1f]*p[\s\x00-\x1f]*t\s*:/gi,
      ''
    )
    .replace(
      /v[\s\x00-\x1f]*b[\s\x00-\x1f]*s[\s\x00-\x1f]*c[\s\x00-\x1f]*r[\s\x00-\x1f]*i[\s\x00-\x1f]*p[\s\x00-\x1f]*t\s*:/gi,
      ''
    )
    .replace(
      /data\s*:\s*(?:text\/html|application\/javascript|text\/javascript|image\/svg\+xml)[^,\s]*,?/gi,
      ''
    );

  // 5. Strip any remaining generic HTML tags `<tag ...>` while preserving mathematical comparisons like `< 5`
  text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^<>]*)?>/g, '');

  return text.trim();
}

/**
 * Validates and sanitizes external URLs (job original_url, project url, certification credentialUrl).
 * Strictly permits ONLY `http://` and `https://` protocols to prevent `javascript:` or `data:` XSS links.
 */
export function sanitizeSafeUrl(
  rawUrl: string | null | undefined
): string | null {
  if (!rawUrl) return null;
  const cleaned = decodeObfuscatedEntities(String(rawUrl))
    .replace(/[\u0000-\u001f\s]+/g, '')
    .trim();
  if (!cleaned) return null;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Anti-SSRF Guard (SEC-04):
 * Validates that a URL is a safe external public HTTP/HTTPS URL and blocks all
 * loopback, localhost, link-local (169.254.169.254 cloud metadata), and RFC1918 private IPs.
 */
export function isSafeExternalPublicUrl(
  rawUrl: string | null | undefined
): string | null {
  const safe = sanitizeSafeUrl(rawUrl);
  if (!safe) return null;

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

    // Block localhost, loopback, unspecified, and internal domain suffixes
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc00:') ||
      host.startsWith('fd00:')
    ) {
      return null;
    }

    // Block decimal/octal/hex single-integer IP representations (e.g. http://2130706433)
    if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
      return null;
    }

    // Check IPv4 private, loopback, and cloud metadata ranges
    const ipv4Match = host.match(
      /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
    );
    if (ipv4Match) {
      const o1 = Number(ipv4Match[1]);
      const o2 = Number(ipv4Match[2]);
      if (
        o1 === 0 ||
        o1 === 10 || // 10.0.0.0/8 private
        o1 === 127 || // 127.0.0.0/8 loopback
        (o1 === 169 && o2 === 254) || // 169.254.0.0/16 link-local & AWS/GCP metadata
        (o1 === 172 && o2 >= 16 && o2 <= 31) || // 172.16.0.0/12 private
        (o1 === 192 && o2 === 168) || // 192.168.0.0/16 private
        (o1 === 100 && o2 >= 64 && o2 <= 127) || // 100.64.0.0/10 CGNAT
        o1 >= 224 // Multicast & reserved
      ) {
        return null;
      }
    }

    // Only permit standard web ports (80, 443, or default empty)
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates internal relative redirect paths (SEC-08: Prevents Open Redirect attacks on /login?redirectTo=...)
 */
export function sanitizeInternalRedirectPath(
  rawPath: string | null | undefined,
  fallback: string = '/dashboard'
): string {
  if (!rawPath || typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    /[\r\n\t]/.test(trimmed) ||
    /^\/[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Recursively sanitizes all string fields inside an arbitrary object or array payload.
 */
export function sanitizeDeepPayload<T>(payload: T): T {
  if (typeof payload === 'string') {
    return sanitizeUntrustedInput(payload) as unknown as T;
  }
  if (Array.isArray(payload)) {
    return payload.map((item) => sanitizeDeepPayload(item)) as unknown as T;
  }
  if (payload !== null && typeof payload === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(
      payload as Record<string, unknown>
    )) {
      if (typeof val === 'string' && /url$/i.test(key)) {
        out[key] = sanitizeSafeUrl(val);
      } else {
        out[key] = sanitizeDeepPayload(val);
      }
    }
    return out as T;
  }
  return payload;
}

/**
 * Mandatory Anti-Clickjacking & Browser Hardening HTTP Security Headers
 */
export const SECURITY_RESPONSE_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy':
    'camera=(), microphone=(), geolocation=(), interest-cohort=()',
};
