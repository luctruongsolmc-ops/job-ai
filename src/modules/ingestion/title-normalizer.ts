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

  if (
    /(?:^|[^\p{L}\p{N}])(?:director|giám\s*đốc|head\s*of|vp|c-level|cto|cfo|ceo|coo)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'DIRECTOR';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:trưởng\s*phòng|engineering\s*manager|product\s*manager|project\s*manager|hr\s*manager|finance\s*manager|sales\s*manager|marketing\s*manager|operations\s*manager|general\s*manager|branch\s*manager|store\s*manager|manager)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    ) &&
    !/account\s*manager/i.test(lower)
  ) {
    return 'MANAGER';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:tech\s*lead|team\s*lead|team\s*leader|leader|trưởng\s*nhóm|principal|architect|staff\s+(?:engineer|developer|architect|scientist|designer)|supervisor)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'LEAD';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:senior|sr\.?|cao\s*cấp|chuyên\s*gia)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'SENIOR';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:middle|mid-level|mid\s+level|chuyên\s*viên\s*chính)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'MIDDLE';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:junior|jr\.?)(?:$|[^\p{L}\p{N}])/iu.test(lower)) {
    return 'JUNIOR';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:fresher|mới\s*tốt\s*nghiệp|entry[\s-]*level)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'FRESHER';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:intern|internship|thực\s*tập\s*sinh|thực\s*tập|tts)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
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
