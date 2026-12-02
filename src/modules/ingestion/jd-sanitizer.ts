// ============================================================================
// ZERO-HALLUCINATION JD SANITIZER & STRICT EXTRACTION HELPERS — JOBINTEL AI
// Strips synthetic scraper boilerplate, detects whether a posting has a real
// original JD body, and performs strict Unicode word-boundary extraction for
// skills, education, work mode, employment type, and experience years.
// ============================================================================

import type {
  EducationLevel,
  EmploymentType,
  WorkMode,
} from '@/types/database';
import {
  CANONICAL_SKILLS_DICTIONARY,
  type CanonicalSkillDefinition,
} from '@/modules/skills/skill-normalizer';

const BOILERPLATE_LINE_PATTERNS: RegExp[] = [
  /tin\s+tuyển\s+dụng\s+thực\s+tế\s+được\s+thu\s+thập\s+từ\s+cổng/i,
  /thu\s+thập\s+(?:tự\s+động|trực\s+tiếp)\s+(?:từ|qua)\s+.*firecrawl/i,
  /nguồn:\s*(?:topcv|ybox|jobsgo|upzi|vietnamworks)[^\n]*firecrawl/i,
  /cơ\s+hội\s+nghề\s+nghiệp\s+trực\s+tiếp\s+từ\s+cổng\s+tuyển\s+dụng\s+ybox/i,
  /dành\s+cho\s+sinh\s+viên\s+năm\s+cuối,\s+sinh\s+viên\s+mới\s+tốt\s+nghiệp\s*\(fresh\s+graduates\)\s*hoặc\s+ứng\s+viên\s+trẻ\s+theo\s+tiêu\s+chuẩn\s+tuyển\s+dụng\s+trên\s+ybox/i,
  /^\s*vn\s+qua\s+firecrawl\.?\s*$/i,
  /^\s*firecrawl\s+auto-?sync\.?\s*$/i,
];

const SYNTHETIC_SUMMARY_PATTERN =
  /^.{4,240}\s+tại\s+.{2,180}(?:\.\s*Địa\s+điểm:\s*[^.\n]+\.\s*Mức\s+lương:\s*[^.\n]+|\s*\([^)]+\)\.\s*Thu\s+thập\s+trực\s+tiếp)/i;

/**
 * Checks whether a single sentence/line is synthetic scraper metadata rather than original JD prose.
 */
export function isScraperBoilerplateText(text: string | null | undefined): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (SYNTHETIC_SUMMARY_PATTERN.test(trimmed)) return true;
  return BOILERPLATE_LINE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Strips synthetic scraper metadata lines from a JD/requirements field while preserving 100% of real JD text.
 */
export function stripScraperBoilerplate(
  text: string | null | undefined,
  jobTitle?: string | null
): string {
  if (!text) return '';
  let cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';

  // Remove inline boilerplate phrases that may be appended to the same line
  cleaned = cleaned
    .replace(
      /\s*Tin\s+tuyển\s+dụng\s+thực\s+tế\s+được\s+thu\s+thập\s+từ\s+cổng\s+[^.\n]*(?:\.vn)?\s*(?:qua\s+Firecrawl)?\.?/gi,
      ''
    )
    .replace(
      /\s*Thu\s+thập\s+(?:tự\s+động|trực\s+tiếp)\s+(?:từ|qua)\s+[^.\n]*(?:\.vn)?\s*(?:qua\s+Firecrawl|từ\s+[^.\n]*)?\.?/gi,
      ''
    )
    .replace(
      /\s*Nguồn:\s*(?:TopCV|YBOX|JobsGO|Upzi|VietnamWorks)[^.\n]*(?:\(Firecrawl[^)]*\))?\.?/gi,
      ''
    )
    .replace(
      /\s*—?\s*Cơ\s+hội\s+nghề\s+nghiệp\s+trực\s+tiếp\s+từ\s+cổng\s+tuyển\s+dụng\s+YBOX\.vn\.?/gi,
      ''
    )
    .replace(
      /Dành\s+cho\s+sinh\s+viên\s+năm\s+cuối,\s+sinh\s+viên\s+mới\s+tốt\s+nghiệp\s*\(Fresh\s+Graduates\)\s*hoặc\s+ứng\s+viên\s+trẻ\s+theo\s+tiêu\s+chuẩn\s+tuyển\s+dụng\s+trên\s+YBOX\.vn\.?/gi,
      ''
    )
    .trim();

  if (!cleaned || SYNTHETIC_SUMMARY_PATTERN.test(cleaned)) {
    return '';
  }

  const lines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !isScraperBoilerplateText(line));

  const joined = lines.join('\n').trim();
  if (!joined) return '';

  // If the entire remaining text is just the YBOX/listing title repeated verbatim (e.g. "[HN] Company Tuyển Dụng Role"),
  // it is NOT a real job description body.
  if (jobTitle) {
    const normJoined = joined
      .toLowerCase()
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    const normTitle = jobTitle
      .toLowerCase()
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    if (
      normJoined === normTitle ||
      (normJoined.includes(normTitle) &&
        normJoined.length <= normTitle.length + 75 &&
        /tuyển\s+dụng/i.test(normJoined) &&
        !joined.includes('\n'))
    ) {
      return '';
    }
  }

  return joined;
}

/**
 * Returns true only when the posting contains genuine job description text (not empty or scraper boilerplate).
 */
export function hasRealJobDescription(job: {
  original_title?: string | null;
  original_description?: string | null;
  requirements_text?: string | null;
}): boolean {
  const cleanDesc = stripScraperBoilerplate(
    job.original_description,
    job.original_title
  );
  const cleanReq = stripScraperBoilerplate(
    job.requirements_text,
    job.original_title
  );
  return cleanDesc.length >= 40 || cleanReq.length >= 35;
}

// Short/ambiguous 2-letter aliases that cause false positives in free-form Vietnamese/English prose
const PROSE_UNSAFE_SHORT_ALIASES = new Set([
  'ts',
  'js',
  'py',
  'go',
  'pg',
  'ml',
  'ai',
  'pr',
  'hr',
  'ba',
  'bi',
  'qa',
  'qc',
  'ui',
  'ux',
  'it',
]);

/**
 * Strictly matches a skill term inside prose using Unicode letter/number boundaries
 * so "ai" NEVER matches "Taiwan"/"tại", "go" NEVER matches "JobsGO", and
 * "tuyển dụng" in "[Company] Tuyển Dụng [Role]" NEVER triggers Talent Acquisition.
 */
export function matchSkillTermInProse(text: string, term: string): boolean {
  const normalizedTerm = term.trim().toLowerCase();
  if (!normalizedTerm) return false;
  if (PROSE_UNSAFE_SHORT_ALIASES.has(normalizedTerm)) return false;

  // Guard against matching generic "tuyển dụng" in announcement headers
  if (normalizedTerm === 'tuyển dụng') return false;

  const escaped = normalizedTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `(?:^|[^\\p{L}\\p{N}_])${escaped}(?:$|[^\\p{L}\\p{N}_])`,
    'iu'
  );
  return pattern.test(text);
}

/**
 * Checks whether a canonical skill definition genuinely appears in the provided text.
 */
export function matchCanonicalSkillInProse(
  text: string,
  skill: CanonicalSkillDefinition
): boolean {
  const candidates = [skill.canonicalName, ...skill.aliases];
  return candidates.some((term) => matchSkillTermInProse(text, term));
}

/**
 * Known polluted/false-positive skill slugs created by legacy substring matching
 * (e.g. "ai" matching "Taiwan", "tuyển dụng" matching "[Company] Tuyển Dụng [Role]").
 */
export function isKnownFalsePositiveSkillForText(
  skillNameOrSlug: string,
  cleanCorpus: string,
  jobTitle: string
): boolean {
  const key = skillNameOrSlug.toLowerCase();
  const fullText = `${jobTitle}\n${cleanCorpus}`;

  // AI / Machine Learning requires explicit AI/ML terms, never bare "ai" substring
  if (
    key.includes('ai-machine-learning') ||
    key.includes('ai / machine learning') ||
    key === 'machine-learning' ||
    key === 'sk-machine-learning'
  ) {
    return !/(?:^|[^\p{L}\p{N}])(?:machine\s+learning|deep\s+learning|artificial\s+intelligence|trí\s+tuệ\s+nhân\s+tạo|ai\/ml|ml\/ai|generative\s+ai|ai\s+engineer|kỹ\s+sư\s+ai|computer\s+vision|nlp|llm)(?:$|[^\p{L}\p{N}])/iu.test(
      fullText
    );
  }

  // Talent Acquisition requires HR/Recruiter context, NOT generic "[Company] Tuyển Dụng [Role]"
  if (
    key.includes('talent-acquisition') ||
    key.includes('tuyển dụng (talent acquisition)') ||
    key === 'sk-talent-acquisition'
  ) {
    return !/(?:nhân\s+viên\s+tuyển\s+dụng|chuyên\s+viên\s+tuyển\s+dụng|trưởng\s+nhóm\s+tuyển\s+dụng|talent\s+acquisition|recruiter|headhunter|sourcing\s+ứng\s+viên|sàng\s+lọc\s+cv|tuyển\s+dụng\s+nhân\s+sự|hr\s+recruiter)/iu.test(
      fullText
    );
  }

  // Kế toán VAS / IFRS must not be claimed unless VAS or IFRS is actually mentioned
  if (
    key.includes('vas / ifrs') ||
    key.includes('accounting-vas-ifrs') ||
    key.includes('ke-toan-vas')
  ) {
    return !/(?:^|[^\p{L}\p{N}])(?:vas|ifrs|chuẩn\s+mực\s+kế\s+toán)(?:$|[^\p{L}\p{N}])/iu.test(
      fullText
    );
  }

  return false;
}

/**
 * Strictly extracts EducationLevel from real JD / requirements text.
 * Returns 'UNSPECIFIED' when not explicitly mentioned.
 */
export function extractEducationLevelFromText(text: string): EducationLevel {
  if (!text.trim()) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:tiến\s*sĩ|ph\.?d)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'PHD';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:thạc\s*sĩ|master'?s?\s+degree|mba)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'MASTER';
  }
  if (
    /(?:tốt\s*nghiệp\s*(?:đại\s*học|cử\s*nhân|kỹ\s*sư)|trình\s*độ\s*(?:đại\s*học|cử\s*nhân)|bằng\s*(?:đại\s*học|cử\s*nhân)|bachelor'?s?\s*(?:degree)?|university\s+degree|đại\s*học\s+trở\s+lên)/iu.test(
      text
    )
  ) {
    return 'BACHELOR';
  }
  if (
    /(?:tốt\s*nghiệp\s*cao\s*đẳng|trình\s*độ\s*cao\s*đẳng|cao\s*đẳng\s+trở\s+lên|college\s+degree)/iu.test(
      text
    )
  ) {
    return 'COLLEGE';
  }
  if (
    /(?:tốt\s*nghiệp\s*(?:thpt|trung\s*học\s*phổ\s*thông|cấp\s*3)|high\s*school)/iu.test(
      text
    )
  ) {
    return 'HIGH_SCHOOL';
  }
  if (/không\s*yêu\s*cầu\s*bằng\s*cấp/iu.test(text)) {
    return 'NONE';
  }
  return 'UNSPECIFIED';
}

/**
 * Strictly extracts WorkMode from real JD / location text.
 * Returns 'UNSPECIFIED' when not explicitly stated.
 */
export function extractWorkModeFromText(text: string): WorkMode {
  if (!text.trim()) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:hybrid|làm\s*việc\s*linh\s*hoạt\s*tại\s*nhà)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'HYBRID';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:remote|work\s*from\s*home|wfh|làm\s*việc\s*từ\s*xa|làm\s*việc\s*online)(?:$|[^\p{L}\p{N}])/iu.test(
      text
    )
  ) {
    return 'REMOTE';
  }
  if (
    /(?:^|[^\p{L}\p{N}])(?:on[\s-]*site|tại\s*văn\s*phòng|làm\s*việc\s*trực\s*tiếp\s*tại|offline)(?:$|[^\p{L}\p{N}])/iu.test(
      text
    )
  ) {
    return 'ONSITE';
  }
  return 'UNSPECIFIED';
}

/**
 * Strictly extracts EmploymentType from title / JD text.
 * Returns 'UNSPECIFIED' when not explicitly stated.
 */
export function extractEmploymentTypeFromText(text: string): EmploymentType {
  if (!text.trim()) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:intern|internship|thực\s*tập\s*sinh|thực\s*tập)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'INTERNSHIP';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:part[\s-]*time|bán\s*thời\s*gian)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'PART_TIME';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:freelance|cộng\s*tác\s*viên|ctv)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'FREELANCE';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:contract|hợp\s*đồng\s*thời\s*vụ|thời\s*vụ)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'CONTRACT';
  }
  if (/(?:^|[^\p{L}\p{N}])(?:full[\s-]*time|toàn\s*thời\s*gian|nhân\s*viên\s*chính\s*thức)(?:$|[^\p{L}\p{N}])/iu.test(text)) {
    return 'FULL_TIME';
  }
  return 'UNSPECIFIED';
}

/**
 * Strictly extracts minimum years of experience from explicit prose.
 * Returns 0 ONLY when "không yêu cầu kinh nghiệm" / "dưới 1 năm" is explicitly stated.
 * Returns null when not mentioned.
 */
export function extractExperienceYearsFromText(text: string): {
  minYears: number | null;
  maxYears: number | null;
  evidence: string | null;
} {
  if (!text.trim()) return { minYears: null, maxYears: null, evidence: null };

  const noExpMatch = text.match(
    /(?:không\s*yêu\s*cầu\s*kinh\s*nghiệm|chưa\s*có\s*kinh\s*nghiệm|dưới\s*1\s*năm(?:\s*kinh\s*nghiệm)?|no\s+experience\s+required)/i
  );
  if (noExpMatch) {
    return { minYears: 0, maxYears: null, evidence: noExpMatch[0] };
  }

  const vnRangeMatch = text.match(
    /(?:tối\s*thiểu|ít\s*nhất|từ|có|trên|kinh\s*nghiệm)?\s*(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?))?\s*\+?\s*năm\s*(?:kinh\s*nghiệm|làm\s*việc)?/i
  );
  if (vnRangeMatch && /kinh\s*nghiệm|năm\s*làm\s*việc/i.test(vnRangeMatch[0])) {
    const minVal = Number(vnRangeMatch[1]!.replace(',', '.'));
    const maxVal = vnRangeMatch[2]
      ? Number(vnRangeMatch[2].replace(',', '.'))
      : null;
    if (Number.isFinite(minVal) && minVal >= 0 && minVal <= 30) {
      return { minYears: minVal, maxYears: maxVal, evidence: vnRangeMatch[0].trim() };
    }
  }

  const enMatch = text.match(
    /(?:at\s+least|minimum\s+of|min\.?)?\s*(\d+(?:\.\d+)?)\s*(?:[-–]\s*(\d+(?:\.\d+)?))?\s*\+?\s*years?\s+(?:of\s+)?(?:relevant\s+|work\s+|working\s+|professional\s+)?experience/i
  );
  if (enMatch) {
    const minVal = Number(enMatch[1]!);
    const maxVal = enMatch[2] ? Number(enMatch[2]) : null;
    if (Number.isFinite(minVal) && minVal >= 0 && minVal <= 30) {
      return { minYears: minVal, maxYears: maxVal, evidence: enMatch[0].trim() };
    }
  }

  return { minYears: null, maxYears: null, evidence: null };
}

/**
 * Extracts verified canonical skills strictly from clean prose using Unicode word boundaries.
 */
export function extractVerifiedCanonicalSkillsFromProse(
  text: string
): CanonicalSkillDefinition[] {
  if (!text.trim()) return [];
  const matched: CanonicalSkillDefinition[] = [];
  for (const canonical of CANONICAL_SKILLS_DICTIONARY) {
    if (matchCanonicalSkillInProse(text, canonical)) {
      matched.push(canonical);
    }
  }
  return matched;
}
