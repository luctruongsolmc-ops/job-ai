// ============================================================================
// TITLE & SENIORITY NORMALIZER — JOBINTEL AI
// Strips promotional noise from job titles and extracts seniority & category
// ============================================================================

import type { SeniorityLevel } from '@/types/database';

export interface NormalizedTitleResult {
  originalTitle: string;
  normalizedTitle: string;
  seniorityLevel: SeniorityLevel;
}

const NOISE_BRACKET_PATTERNS = [
  /^\s*\[[^\]]*(?:urgent|hot|gấp|đi làm ngay|lương cao|tuyển gấp|hcm|hn|đn)[^\]]*\]\s*/gi,
  /\s*\[[^\]]*(?:urgent|hot|gấp|lương tới|up to)[^\]]*\]\s*$/gi,
  /\s*[-–—]\s*(?:(?:lương|thu\s*nhập)\s*(?:tới|đến|up\s*to)?\s*|up\s*to\s*|tới\s*)[\d.,]+\s*(?:triệu|tr|m|usd|\$).*$/gi,
];

export function detectSeniorityFromText(text: string): SeniorityLevel {
  const lower = text.toLowerCase();

  if (/\b(?:director|giám\s*đốc|head\s*of|vp|c-level|cto|cfo)\b/i.test(lower)) {
    return 'DIRECTOR';
  }
  if (
    /\b(?:manager|trưởng\s*phòng|quản\s*lý|engineering\s*manager|product\s*manager\s*lead)\b/i.test(
      lower
    ) &&
    !/account\s*manager/i.test(lower)
  ) {
    return 'MANAGER';
  }
  if (
    /\b(?:tech\s*lead|team\s*lead|leader|trưởng\s*nhóm|principal|architect|staff)\b/i.test(
      lower
    )
  ) {
    return 'LEAD';
  }
  if (/\b(?:senior|sr\.?|cao\s*cấp|chuyên\s*gia)\b/i.test(lower)) {
    return 'SENIOR';
  }
  if (/\b(?:middle|mid-level|mid\b|chuyên\s*viên\s*chính)\b/i.test(lower)) {
    return 'MIDDLE';
  }
  if (/\b(?:junior|jr\.?)\b/i.test(lower)) {
    return 'JUNIOR';
  }
  if (/\b(?:fresher|mới\s*tốt\s*nghiệp|entry[\s-]*level)\b/i.test(lower)) {
    return 'FRESHER';
  }
  if (/\b(?:intern|internship|thực\s*tập\s*sinh|tts)\b/i.test(lower)) {
    return 'INTERN';
  }

  return 'UNSPECIFIED';
}

export function normalizeJobTitle(
  rawTitle: string,
  explicitSeniority?: string | null
): NormalizedTitleResult {
  const originalTitle = rawTitle.trim();
  let cleaned = originalTitle;

  for (const pattern of NOISE_BRACKET_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }

  // Collapse multiple spaces
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    cleaned = originalTitle;
  }

  let seniorityLevel: SeniorityLevel = 'UNSPECIFIED';
  if (explicitSeniority) {
    const upper = explicitSeniority.trim().toUpperCase();
    const validLevels: SeniorityLevel[] = [
      'INTERN',
      'FRESHER',
      'JUNIOR',
      'MIDDLE',
      'SENIOR',
      'LEAD',
      'MANAGER',
      'DIRECTOR',
      'UNSPECIFIED',
    ];
    if (validLevels.includes(upper as SeniorityLevel)) {
      seniorityLevel = upper as SeniorityLevel;
    } else {
      seniorityLevel = detectSeniorityFromText(explicitSeniority);
    }
  }

  if (seniorityLevel === 'UNSPECIFIED') {
    seniorityLevel = detectSeniorityFromText(originalTitle);
  }

  return {
    originalTitle,
    normalizedTitle: cleaned,
    seniorityLevel,
  };
}
