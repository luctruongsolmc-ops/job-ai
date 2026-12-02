// ============================================================================
// LOCATION NORMALIZER — JOBINTEL AI (Vietnam Provinces & Work Mode)
// Maps Vietnamese address strings to canonical province codes and work modes
// ============================================================================

import type { WorkMode } from '@/types/database';

export interface NormalizedLocationResult {
  locationRaw: string | null;
  provinceCode: string;
  provinceName: string;
  workMode: WorkMode;
}

interface ProvinceDefinition {
  code: string;
  name: string;
  patterns: RegExp[];
}

export const VIETNAM_PROVINCES: ProvinceDefinition[] = [
  {
    code: 'SG',
    name: 'TP. Hồ Chí Minh',
    patterns: [
      /h[oồ]\s*ch[ií]\s*minh/i,
      /\btp\.?\s*hcm\b/i,
      /\bhcm\b/i,
      /\bhcmc\b/i,
      /s[aà]i\s*g[oò]n/i,
      /th[uủ]\s*đ[uứ]c/i,
      /t[aâ]n\s*b[iì]nh/i,
      /b[iì]nh\s*th[aạ]nh/i,
      /ph[uú]\s*nhu[aậ]n/i,
    ],
  },
  {
    code: 'HN',
    name: 'Hà Nội',
    patterns: [
      /h[aà]\s*n[oộ]i/i,
      /\bhn\b/i,
      /c[aầ]u\s*gi[aấ]y/i,
      /nam\s*t[uừ]\s*li[eê]m/i,
      /đ[oố]ng\s*đa/i,
      /ba\s*đ[iì]nh/i,
      /thanh\s*xu[aâ]n/i,
      /ho[aà]ng\s*mai/i,
    ],
  },
  {
    code: 'DN',
    name: 'Đà Nẵng',
    patterns: [/đ[aà]\s*n[aẵ]ng/i, /da\s*nang/i, /\bdn\b/i, /h[aả]i\s*ch[aâ]u/i],
  },
  {
    code: 'BD',
    name: 'Bình Dương',
    patterns: [/b[iì]nh\s*dương/i, /binh\s*duong/i, /th[uủ]\s*d[aầ]u\s*m[oộ]t/i, /d[iĩ]\s*an/i, /thu[aậ]n\s*an/i],
  },
  {
    code: 'DNA',
    name: 'Đồng Nai',
    patterns: [/đ[oồ]ng\s*nai/i, /dong\s*nai/i, /bi[eê]n\s*h[oò]a/i],
  },
  {
    code: 'HP',
    name: 'Hải Phòng',
    patterns: [/h[aả]i\s*ph[oò]ng/i, /hai\s*phong/i],
  },
  {
    code: 'CT',
    name: 'Cần Thơ',
    patterns: [/c[aầ]n\s*thơ/i, /can\s*tho/i],
  },
  {
    code: 'BN',
    name: 'Bắc Ninh',
    patterns: [/b[aắ]c\s*ninh/i, /bac\s*ninh/i],
  },
  {
    code: 'HY',
    name: 'Hưng Yên',
    patterns: [/hưng\s*y[eê]n/i, /hung\s*yen/i],
  },
  {
    code: 'VP',
    name: 'Vĩnh Phúc',
    patterns: [/v[iĩ]nh\s*ph[uú]c/i, /vinh\s*phuc/i],
  },
  {
    code: 'KH',
    name: 'Khánh Hòa',
    patterns: [/kh[aá]nh\s*h[oò]a/i, /nha\s*trang/i],
  },
  {
    code: 'TTH',
    name: 'Thừa Thiên Huế',
    patterns: [/th[uừ]a\s*thi[eê]n\s*hu[eế]/i, /\bhu[eế]\b/i],
  },
  {
    code: 'BRVT',
    name: 'Bà Rịa - Vũng Tàu',
    patterns: [/v[uũ]ng\s*t[aà]u/i, /b[aà]\s*r[iị]a/i],
  },
  {
    code: 'LA',
    name: 'Long An',
    patterns: [/long\s*an/i],
  },
  {
    code: 'TN',
    name: 'Tây Ninh',
    patterns: [/t[aâ]y\s*ninh/i, /tay\s*ninh/i],
  },
];

export function normalizeLocation(
  rawInput: string | null | undefined,
  explicitWorkMode?: string | null
): NormalizedLocationResult {
  const combined = `${rawInput ?? ''} ${explicitWorkMode ?? ''}`.trim();
  const explicitUpper = (explicitWorkMode ?? '').trim().toUpperCase();

  let workMode: WorkMode = 'UNSPECIFIED';
  if (
    explicitUpper === 'HYBRID' ||
    /\bhybrid\b|linh\s*ho[aạ]t\s*(?:tại\s*nhà|văn\s*phòng|hybrid)/i.test(combined)
  ) {
    workMode = 'HYBRID';
  } else if (
    explicitUpper === 'REMOTE' ||
    /\bremote\b|t[uừ]\s*xa|work\s*from\s*home|\bwfh\b/i.test(combined)
  ) {
    workMode = 'REMOTE';
  } else if (
    explicitUpper === 'ONSITE' ||
    /\bon[\s-]*site\b|t[aạ]i\s*văn\s*phòng|t[aạ]i\s*công\s*ty|\boffline\b/i.test(
      combined
    )
  ) {
    workMode = 'ONSITE';
  }

  if (
    !rawInput ||
    !rawInput.trim() ||
    /^unspecified$|^chưa\s*xác\s*định$/i.test(rawInput.trim())
  ) {
    if (workMode === 'REMOTE') {
      return {
        locationRaw: rawInput ?? 'Remote',
        provinceCode: 'REMOTE',
        provinceName: 'Làm việc từ xa (Remote)',
        workMode: 'REMOTE',
      };
    }
    return {
      locationRaw: null,
      provinceCode: 'UNKNOWN',
      provinceName: 'UNSPECIFIED',
      workMode,
    };
  }

  const trimmed = rawInput.trim();

  for (const province of VIETNAM_PROVINCES) {
    if (province.patterns.some((p) => p.test(trimmed))) {
      return {
        locationRaw: trimmed,
        provinceCode: province.code,
        provinceName: province.name,
        workMode,
      };
    }
  }

  if (workMode === 'REMOTE') {
    return {
      locationRaw: trimmed,
      provinceCode: 'REMOTE',
      provinceName: 'Làm việc từ xa (Remote)',
      workMode: 'REMOTE',
    };
  }

  return {
    locationRaw: trimmed,
    provinceCode: 'OTHER',
    provinceName: trimmed,
    workMode,
  };
}
