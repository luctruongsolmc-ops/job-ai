// ============================================================================
// DETERMINISTIC DEDUPLICATION SERVICE — JOBINTEL AI
// Deduplicates based on:
// 1. Source + External ID
// 2. Canonical Original URL (stripped of tracking query params)
// 3. Content Hash & Dedup Signature (Company + Normalized Title + Province + Description Excerpt)
// Rule: NEVER merges records that only have similar titles across different companies or locations.
// ============================================================================

import crypto from 'crypto';

export interface DeduplicationCandidate {
  sourceCode: string;
  externalId?: string | null;
  originalUrl?: string | null;
  companyName: string;
  normalizedTitle: string;
  provinceCode: string;
  originalDescription: string;
}

export interface DeduplicationFingerprints {
  canonicalUrl: string | null;
  contentHash: string;
  dedupSignature: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'source',
]);

export function canonicalizeJobUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.trim();
  }
}

function normalizeForHash(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeJobFingerprints(
  candidate: DeduplicationCandidate
): DeduplicationFingerprints {
  const canonicalUrl = canonicalizeJobUrl(candidate.originalUrl);

  const normalizedCompany = normalizeForHash(candidate.companyName);
  const normalizedTitle = normalizeForHash(candidate.normalizedTitle);
  const normalizedProvince = normalizeForHash(candidate.provinceCode);
  const fullDesc = normalizeForHash(candidate.originalDescription);
  const descExcerpt = fullDesc.slice(0, 350);

  const contentHash = crypto
    .createHash('sha256')
    .update(
      `${normalizedCompany}|${normalizedTitle}|${normalizedProvince}|${fullDesc}`
    )
    .digest('hex');

  const dedupSignature = crypto
    .createHash('sha256')
    .update(
      `${normalizedCompany}|${normalizedTitle}|${normalizedProvince}|${descExcerpt}`
    )
    .digest('hex');

  return {
    canonicalUrl,
    contentHash,
    dedupSignature,
  };
}

export interface ExistingJobIdentity {
  id: string;
  sourceCode: string;
  externalId: string | null;
  originalUrl: string | null;
  contentHash: string;
  dedupSignature: string;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedJobId: string | null;
  matchReason: 'EXTERNAL_ID' | 'CANONICAL_URL' | 'DEDUP_SIGNATURE' | 'CONTENT_HASH' | null;
}

export function checkDuplicateAgainstExisting(
  candidate: DeduplicationCandidate,
  fingerprints: DeduplicationFingerprints,
  existingRecords: ExistingJobIdentity[]
): DuplicateCheckResult {
  const candidateExtId = candidate.externalId?.trim() || null;

  for (const existing of existingRecords) {
    // 1. Exact External ID within same source
    if (
      candidateExtId &&
      existing.externalId &&
      existing.sourceCode === candidate.sourceCode &&
      existing.externalId.trim() === candidateExtId
    ) {
      return {
        isDuplicate: true,
        matchedJobId: existing.id,
        matchReason: 'EXTERNAL_ID',
      };
    }

    // 2. Canonical Original URL
    if (
      fingerprints.canonicalUrl &&
      existing.originalUrl &&
      canonicalizeJobUrl(existing.originalUrl) === fingerprints.canonicalUrl
    ) {
      return {
        isDuplicate: true,
        matchedJobId: existing.id,
        matchReason: 'CANONICAL_URL',
      };
    }

    // 3. Content Hash
    if (existing.contentHash === fingerprints.contentHash) {
      return {
        isDuplicate: true,
        matchedJobId: existing.id,
        matchReason: 'CONTENT_HASH',
      };
    }

    // 4. Dedup Signature (Company + Normalized Title + Province + 350-char Description Excerpt)
    if (existing.dedupSignature === fingerprints.dedupSignature) {
      return {
        isDuplicate: true,
        matchedJobId: existing.id,
        matchReason: 'DEDUP_SIGNATURE',
      };
    }
  }

  return {
    isDuplicate: false,
    matchedJobId: null,
    matchReason: null,
  };
}
