// ============================================================================
// FIRECRAWL LIVE INCREMENTAL CONNECTOR (TOPCV, YBOX, JOBSGO, UPZI)
// Runs on a 3-hour (180-minute) schedule to scrape fresh job listings from
// TopCV, YBOX.vn, JobsGO, and Upzi via Firecrawl API (FIRECRAWL_API_KEY),
// returning normalized RawJobImportRow[] for deterministic deduplication.
// ============================================================================

import { getServerConfig } from '@/lib/config/env';
import type { RawJobImportRow } from '@/modules/ingestion/csv-parser';
import {
  extractEmploymentTypeFromText,
  extractWorkModeFromText,
  extractVerifiedCanonicalSkillsFromProse,
} from '@/modules/ingestion/jd-sanitizer';
import { detectSeniorityFromText } from '@/modules/ingestion/title-normalizer';

export type FirecrawlPortalCode = 'TOPCV' | 'YBOX' | 'JOBSGO' | 'UPZI';

export interface FirecrawlPortalFetchResult {
  platformCode: FirecrawlPortalCode;
  rows: RawJobImportRow[];
  pagesScraped: number;
  usedFirecrawl: boolean;
  errorMessage?: string;
}

async function scrapeMarkdownViaFirecrawl(
  url: string,
  apiKey: string
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);
  try {
    const res = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        url,
        formats: ['markdown'],
        onlyMainContent: true,
        // Force live fresh scrape (bypass Firecrawl's default 48-hour cache!)
        maxAge: 0,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return '';
    const json = (await res.json()) as { data?: { markdown?: string } };
    return json?.data?.markdown ?? '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function parseTopCvRows(md: string): RawJobImportRow[] {
  const rows: RawJobImportRow[] = [];
  const blocks = md.split(/\n(?=###\s+)/);
  for (const block of blocks) {
    const titleMatch = block.match(
      /^###[^\n]*?\[([^\]]{4,220})\]\((https:\/\/www\.topcv\.vn\/viec-lam\/[^)\s]+)\)/
    );
    if (!titleMatch?.[1] || !titleMatch[2]) continue;

    const title = titleMatch[1].replace(/\\([[\]|*])/g, '$1').trim();
    const originalUrl = titleMatch[2].split('?')[0] ?? titleMatch[2];
    const compMatch = block.match(
      /\[([^\]]{2,160})\]\(https:\/\/www\.topcv\.vn\/cong-ty\/[^)\s]+\)/
    );
    const companyName = compMatch?.[1]?.trim() || 'Doanh nghiệp trên TopCV';

    const locMatch = block.match(
      /\[([^\]]{2,80})\]\(https:\/\/www\.topcv\.vn\/tim-viec-lam[^)\s]*/
    );
    const location =
      locMatch?.[1]?.replace(/\(mới\)/gi, '').trim() || null;

    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const salary =
      lines.find((l) =>
        /^(\d[\d.,\s-]*\s*(triệu|usd|tr\b|\$)|tới\s+\d|trên\s+\d|thoả thuận|thỏa thuận)/i.test(
          l
        )
      ) || 'Thỏa thuận';
    const expLine =
      lines.find((l) => /^(không yêu cầu|dưới 1 năm|\d+\s*năm)$/i.test(l)) || '';
    const expYearsMatch = expLine.match(/(\d+)/);

    const verifiedSkills = extractVerifiedCanonicalSkillsFromProse(title)
      .map((s) => s.canonicalName)
      .join(', ');

    rows.push({
      externalId: `TOPCV-${originalUrl.slice(-14).replace(/[^a-zA-Z0-9]/g, '')}`,
      title,
      companyName,
      industry: null,
      category: null,
      location,
      workMode: extractWorkModeFromText(`${title} ${location ?? ''}`),
      salary,
      experienceYears: /không yêu cầu|dưới 1 năm/i.test(expLine)
        ? 0
        : expYearsMatch
        ? Number(expYearsMatch[1])
        : null,
      seniority: detectSeniorityFromText(title),
      educationLevel: 'UNSPECIFIED',
      employmentType: extractEmploymentTypeFromText(title),
      skills: verifiedSkills,
      description: title.length >= 10 ? title : `${title} - ${companyName}`,
      requirements: expLine ? `Kinh nghiệm: ${expLine}` : null,
      benefits: null,
      postedDate: new Date().toISOString(),
      originalUrl,
      sourceName: 'TopCV',
    });
  }
  return rows;
}

function parseYboxRows(md: string): RawJobImportRow[] {
  const rows: RawJobImportRow[] = [];
  const seen = new Set<string>();
  const linkRegex =
    /\[((?:\\.|[^\]\n]){15,450})\]\((https:\/\/ybox\.vn\/tuyen-dung\/[^)\s]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(md)) !== null) {
    let rawTitle = (match[1] ?? '').replace(/\\([[\]|*\\-])/g, '$1').trim();
    const cleanUrl = (match[2] ?? '').split('?')[0] ?? '';
    if (!cleanUrl || seen.has(cleanUrl)) continue;
    if (rawTitle.startsWith('![') || rawTitle.includes('thumb.ybox.vn')) continue;

    const bracketIdx = rawTitle.indexOf('[');
    if (
      bracketIdx > 0 &&
      /đã xem CV|đã ứng tuyển|giờ trước|phút trước/i.test(
        rawTitle.slice(0, bracketIdx)
      )
    ) {
      rawTitle = rawTitle.slice(bracketIdx).trim();
    }
    if (rawTitle.length < 15) continue;
    seen.add(cleanUrl);

    const locM = rawTitle.match(/^\[([^\]]{2,30})\]\s*/);
    const location = locM?.[1]?.trim() || null;
    const tdMatch = rawTitle.match(
      /^(?:\[[^\]]+\]\s*)?(.{3,95}?)\s+Tuyển\s+Dụng\s+(.+)$/i
    );
    const companyName = tdMatch?.[1]?.trim() || 'Doanh nghiệp trên YBOX.vn';
    const title = tdMatch?.[2]?.trim() || rawTitle;

    const salM = rawTitle.match(
      /(?:thu nhập|lương[^)]*?)((?:upto|lên đến|từ)?\s*\d[\d.,\s-]*\s*(?:triệu|vnđ|usd)[^),]*)/i
    );
    const salary = salM?.[1]?.trim() || 'Thỏa thuận';
    const verifiedSkills = extractVerifiedCanonicalSkillsFromProse(title)
      .map((s) => s.canonicalName)
      .join(', ');

    rows.push({
      externalId: `YBOX-${cleanUrl.slice(-16).replace(/[^a-zA-Z0-9]/g, '')}`,
      title,
      companyName,
      industry: null,
      category: null,
      location,
      workMode: extractWorkModeFromText(rawTitle),
      salary,
      experienceYears: /không yêu cầu kinh nghiệm/i.test(rawTitle) ? 0 : null,
      seniority: detectSeniorityFromText(title),
      educationLevel: 'UNSPECIFIED',
      employmentType: extractEmploymentTypeFromText(title),
      skills: verifiedSkills,
      description: title.length >= 10 ? title : rawTitle,
      requirements: null,
      benefits: null,
      postedDate: new Date().toISOString(),
      originalUrl: cleanUrl,
      sourceName: 'YBOX.vn',
    });
  }
  return rows;
}

function parseJobsGoRows(md: string): RawJobImportRow[] {
  const rows: RawJobImportRow[] = [];
  const blocks = md.split(/\n(?=###\s+)/);
  for (const block of blocks) {
    const titleMatch = block.match(
      /^###\s+\[([^\]]{3,240})\]\((https:\/\/jobsgo\.vn\/viec-lam\/[^)\s]+)(?:\s+"[^"]*")?\)/
    );
    if (!titleMatch?.[1] || !titleMatch[2]) continue;

    const title = titleMatch[1]
      .replace(/^(?:GẤP|HOT|MỚI|URGENT)\s+/i, '')
      .replace(/\\([[\]|*])/g, '$1')
      .trim();
    const originalUrl =
      titleMatch[2].replace(/\\#/g, '#').split('#')[0] ?? titleMatch[2];
    const compMatch = block.match(
      /\[([^\]]{2,180})\]\(https:\/\/jobsgo\.vn\/(?:tuyen-dung|brand)\/[^)\s]+(?:\s+"[^"]*")?\)/
    );
    const companyName = compMatch?.[1]?.trim() || 'Doanh nghiệp trên JobsGO';

    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const salLocLine =
      lines.find((l) => l.includes('\\|') || l.includes('|')) || '';
    const [salary = 'Thỏa thuận', location = ''] = salLocLine
      .split(/\\?\|/)
      .map((s) => s.trim());

    const verifiedSkills = extractVerifiedCanonicalSkillsFromProse(title)
      .map((s) => s.canonicalName)
      .join(', ');

    rows.push({
      externalId: `JGO-${originalUrl.slice(-14).replace(/[^a-zA-Z0-9]/g, '')}`,
      title,
      companyName,
      industry: null,
      category: null,
      location: location || null,
      workMode: extractWorkModeFromText(`${title} ${block}`),
      salary: salary || 'Thỏa thuận',
      experienceYears: null,
      seniority: detectSeniorityFromText(title),
      educationLevel: 'UNSPECIFIED',
      employmentType: extractEmploymentTypeFromText(title),
      skills: verifiedSkills,
      description: title.length >= 10 ? title : `${title} - ${companyName}`,
      requirements: null,
      benefits: null,
      postedDate: new Date().toISOString(),
      originalUrl,
      sourceName: 'JobsGO',
    });
  }
  return rows;
}

function parseUpziRows(md: string): RawJobImportRow[] {
  const rows: RawJobImportRow[] = [];
  const blocks = md.split(/\n(?=##\s+)/);
  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('![') && !l.startsWith('Xem nhanh'));
    if (lines.length < 4 || !lines[0]?.startsWith('## ')) continue;

    const title = lines[0].replace(/^##\s+/, '').trim();
    if (!title || /^có\s+\d|tuyển dụng\s+\d|bộ lọc/i.test(title)) continue;

    const companyName = lines[1] || 'Doanh nghiệp trên Upzi';
    const salary = lines[2] || 'Thỏa thuận';
    const locationLine = lines[3] || 'TP. Hồ Chí Minh';
    if (
      !/triệu|usd|vnđ|không công khai|thỏa thuận|thoả thuận/i.test(salary) &&
      !/on-site|hybrid|remote|hồ chí minh|hà nội|đà nẵng|bình dương|đồng nai|tây ninh|bắc ninh|khác/i.test(
        locationLine
      )
    ) {
      continue;
    }

    const location = locationLine
      .replace(/\((On-site|Hybrid|Remote)\)/gi, '')
      .trim();
    const verifiedSkills = extractVerifiedCanonicalSkillsFromProse(title)
      .map((s) => s.canonicalName)
      .join(', ');

    rows.push({
      externalId: `UPZI-${title.slice(0, 12).replace(/[^a-zA-Z0-9]/g, '')}-${companyName.slice(0, 8).replace(/[^a-zA-Z0-9]/g, '')}`,
      title,
      companyName,
      industry: null,
      category: null,
      location: location || null,
      workMode: extractWorkModeFromText(locationLine),
      salary,
      experienceYears: null,
      seniority: detectSeniorityFromText(title),
      educationLevel: 'UNSPECIFIED',
      employmentType: extractEmploymentTypeFromText(title),
      skills: verifiedSkills,
      description: title.length >= 10 ? title : `${title} - ${companyName}`,
      requirements: null,
      benefits: null,
      postedDate: new Date().toISOString(),
      originalUrl: `https://www.upzi.vn/viec-lam?q=${encodeURIComponent(title.slice(0, 60))}`,
      sourceName: 'Upzi',
    });
  }
  return rows;
}

/**
 * Scrapes fresh listings (page 1 by default for credit efficiency on 3-hour cron)
 * from TopCV, YBOX, JobsGO, and Upzi via Firecrawl API.
 */
export async function fetchLiveFirecrawlPortal(
  platformCode: FirecrawlPortalCode
): Promise<FirecrawlPortalFetchResult> {
  const { firecrawlApiKey } = getServerConfig();
  if (!firecrawlApiKey || process.env.VITEST || process.env.NODE_ENV === 'test') {
    return {
      platformCode,
      rows: [],
      pagesScraped: 0,
      usedFirecrawl: false,
    };
  }

  const targetUrlMap: Record<FirecrawlPortalCode, string> = {
    TOPCV: 'https://www.topcv.vn/tim-viec-lam-moi-nhat',
    YBOX: 'https://ybox.vn/tuyen-dung',
    JOBSGO: 'https://jobsgo.vn/viec-lam.html',
    UPZI: 'https://www.upzi.vn/viec-lam',
  };

  const md = await scrapeMarkdownViaFirecrawl(
    targetUrlMap[platformCode],
    firecrawlApiKey
  );
  if (!md) {
    return {
      platformCode,
      rows: [],
      pagesScraped: 0,
      usedFirecrawl: true,
      errorMessage: `Firecrawl trả về nội dung rỗng cho ${platformCode}`,
    };
  }

  let rows: RawJobImportRow[] = [];
  if (platformCode === 'TOPCV') rows = parseTopCvRows(md);
  else if (platformCode === 'YBOX') rows = parseYboxRows(md);
  else if (platformCode === 'JOBSGO') rows = parseJobsGoRows(md);
  else if (platformCode === 'UPZI') rows = parseUpziRows(md);

  return {
    platformCode,
    rows,
    pagesScraped: 1,
    usedFirecrawl: true,
  };
}
