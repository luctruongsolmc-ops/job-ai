// ============================================================================
// SALARY NORMALIZER — JOBINTEL AI (Vietnam Labor Market)
// Rules:
// - Never fabricates salary when text says "Thỏa thuận" / "Cạnh tranh" / "Negotiable"
// - Distinguishes GROSS vs NET, VND vs USD, MONTHLY vs ANNUAL
// - Computes comparable salary_min_vnd_monthly / salary_max_vnd_monthly safely
// ============================================================================

import type {
  CurrencyCode,
  SalaryPeriod,
  SalaryType,
  CompensationType,
} from '@/types/database';

export interface NormalizedSalaryResult {
  salaryRaw: string | null;
  isSalaryDisclosed: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: CurrencyCode;
  salaryPeriod: SalaryPeriod;
  salaryType: SalaryType;
  compensationType: CompensationType;
  salaryMinVndMonthly: number | null;
  salaryMaxVndMonthly: number | null;
}

const DEFAULT_USD_TO_VND_RATE = 25_400;
const MIN_VALID_MONTHLY_VND = 1_000_000;
const MAX_VALID_MONTHLY_VND = 500_000_000;

const UNDISCLOSED_PATTERNS = [
  /th[oỏ]a\s*thu[aậ]n/i,
  /thương\s*lượng/i,
  /c[aạ]nh\s*tranh/i,
  /negotiable/i,
  /competitive/i,
  /attractive/i,
  /h[aấ]p\s*d[aẫ]n/i,
];

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Case: 1,500 or 2,000 (thousand separator in USD or million VND)
  if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(val) ? val : null;
  }

  // Case: 15.000.000 (Vietnamese thousand separator)
  if (/^\d{1,3}(\.\d{3}){2,}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, ''));
    return Number.isFinite(val) ? val : null;
  }

  // Case: decimal like 15.5 or 15,5
  const normalizedDecimal = cleaned.replace(',', '.');
  const val = Number(normalizedDecimal);
  return Number.isFinite(val) ? val : null;
}

export function normalizeSalary(
  rawInput: string | null | undefined,
  usdToVndRate: number = DEFAULT_USD_TO_VND_RATE
): NormalizedSalaryResult {
  const baseUndisclosed = (raw: string | null): NormalizedSalaryResult => ({
    salaryRaw: raw,
    isSalaryDisclosed: false,
    salaryMin: null,
    salaryMax: null,
    currency: 'VND',
    salaryPeriod: 'MONTHLY',
    salaryType: 'UNKNOWN',
    compensationType: 'FIXED',
    salaryMinVndMonthly: null,
    salaryMaxVndMonthly: null,
  });

  if (!rawInput || !rawInput.trim()) {
    return baseUndisclosed(null);
  }

  const trimmed = rawInput.trim();
  const hasDigits = /\d/.test(trimmed);
  if (
    !hasDigits &&
    UNDISCLOSED_PATTERNS.some((pattern) => pattern.test(trimmed))
  ) {
    return baseUndisclosed(trimmed);
  }

  // Detect Gross / Net
  let salaryType: SalaryType = 'UNKNOWN';
  if (/\bnet\b/i.test(trimmed)) {
    salaryType = 'NET';
  } else if (/\bgross\b/i.test(trimmed)) {
    salaryType = 'GROSS';
  }

  // Detect Compensation Type
  const compensationType: CompensationType =
    /total\s*comp|thưởng|hoa\s*hồng|commission|package/i.test(trimmed)
      ? 'TOTAL_COMPENSATION'
      : 'FIXED';

  // Detect Period
  let salaryPeriod: SalaryPeriod = 'MONTHLY';
  if (/\/\s*năm|per\s*year|annual|yearly|\/year/i.test(trimmed)) {
    salaryPeriod = 'ANNUAL';
  } else if (/\/\s*giờ|per\s*hour|hourly|\/h\b/i.test(trimmed)) {
    salaryPeriod = 'HOURLY';
  }

  // Detect Currency
  const isUsd = /\$|\busd\b/i.test(trimmed);
  const currency: CurrencyCode = isUsd ? 'USD' : 'VND';

  // Detect multiplier unit ("triệu", "tr", "m", "k")
  const hasMillionUnit = /tri[eệ]u|\btr\b|\bm\b/i.test(trimmed);

  // Extract numeric tokens
  const numberMatches =
    trimmed.match(/\d{1,3}(?:[.,]\d{3}){2,}|\d{1,3}(?:,\d{3})+|\d+(?:[.,]\d+)?/g) ??
    [];

  if (numberMatches.length === 0) {
    return baseUndisclosed(trimmed);
  }

  const parsedNumbers = numberMatches
    .map(parseNumericToken)
    .filter((n): n is number => n !== null && n > 0);

  if (parsedNumbers.length === 0) {
    return baseUndisclosed(trimmed);
  }

  const scaleValue = (val: number): number => {
    if (currency === 'USD') {
      return val;
    }
    // VND logic: if user wrote "15 - 25 triệu" or "15 - 25M", multiply by 1,000,000
    if (hasMillionUnit && val < 1000) {
      return Math.round(val * 1_000_000);
    }
    // If number is already >= 1,000,000 keep as is
    if (val >= 1_000_000) {
      return Math.round(val);
    }
    // If value is between 1 and 500 without explicit unit in a VND context (e.g. "15 - 25")
    if (val >= 1 && val <= 500) {
      return Math.round(val * 1_000_000);
    }
    return Math.round(val);
  };

  let salaryMin: number | null = null;
  let salaryMax: number | null = null;

  const isUpperBoundOnly =
    /^(?:up\s*to|t[oớ]i|đ[eế]n|dư[oớ]i|max|tối\s*đa)\b/i.test(trimmed);
  const isLowerBoundOnly =
    /^(?:from|t[uừ]|trên|min|tối\s*thiểu)\b/i.test(trimmed) &&
    parsedNumbers.length === 1;

  if (parsedNumbers.length >= 2) {
    const first = scaleValue(parsedNumbers[0]!);
    const second = scaleValue(parsedNumbers[1]!);
    salaryMin = Math.min(first, second);
    salaryMax = Math.max(first, second);
  } else if (parsedNumbers.length === 1) {
    const single = scaleValue(parsedNumbers[0]!);
    if (isUpperBoundOnly) {
      salaryMin = null;
      salaryMax = single;
    } else if (isLowerBoundOnly) {
      salaryMin = single;
      salaryMax = null;
    } else {
      salaryMin = single;
      salaryMax = single;
    }
  }

  // Convert to monthly VND for standardized statistical comparison
  const toMonthlyVnd = (val: number | null): number | null => {
    if (val === null) return null;
    let vnd = currency === 'USD' ? val * usdToVndRate : val;
    if (salaryPeriod === 'ANNUAL') {
      vnd = vnd / 12;
    } else if (salaryPeriod === 'HOURLY') {
      vnd = vnd * 160;
    }
    const rounded = Math.round(vnd);
    if (rounded < MIN_VALID_MONTHLY_VND || rounded > MAX_VALID_MONTHLY_VND) {
      return null;
    }
    return rounded;
  };

  const salaryMinVndMonthly = toMonthlyVnd(salaryMin);
  const salaryMaxVndMonthly = toMonthlyVnd(salaryMax);
  const isSalaryDisclosed =
    salaryMinVndMonthly !== null || salaryMaxVndMonthly !== null;

  if (!isSalaryDisclosed) {
    return baseUndisclosed(trimmed);
  }

  return {
    salaryRaw: trimmed,
    isSalaryDisclosed: true,
    salaryMin,
    salaryMax,
    currency,
    salaryPeriod,
    salaryType,
    compensationType,
    salaryMinVndMonthly,
    salaryMaxVndMonthly,
  };
}
