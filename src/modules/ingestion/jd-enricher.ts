// ============================================================================
// ON-DEMAND ORIGINAL JD EXTRACTOR & ENRICHER — JOBINTEL AI
// Fetches the authentic original job posting page from `original_url` (direct
// HTML / JSON-LD first, then Firecrawl API fallback) when a listing-only job
// lacks its full JD body. Extracts ONLY verified facts present on the page;
// absent fields strictly remain UNSPECIFIED / null / [].
// ============================================================================

import crypto from 'crypto';
import { getServerConfig } from '@/lib/config/env';
import {
  loadJobDatabaseState,
  saveJobDatabaseState,
  type EnrichedJobPosting,
} from '@/modules/ingestion/pipeline';
import { persistJobsToSupabaseCloud } from '@/modules/ingestion/cloud-job-store';
import { detectSeniorityFromText } from '@/modules/ingestion/title-normalizer';
import {
  extractEducationLevelFromText,
  extractEmploymentTypeFromText,
  extractExperienceYearsFromText,
  extractVerifiedCanonicalSkillsFromProse,
  extractWorkModeFromText,
  hasRealJobDescription,
  stripScraperBoilerplate,
} from '@/modules/ingestion/jd-sanitizer';
import type { NormalizedSkillMatch } from '@/modules/skills/skill-normalizer';

export interface OriginalJdEnrichmentResult {
  job: EnrichedJobPosting;
  enriched: boolean;
  sourceMethod: 'DIRECT_HTML' | 'FIRECRAWL' | 'ALREADY_COMPLETE' | 'UNAVAILABLE';
}

function stripHtmlToReadableLines(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '\n')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function extractSectionsFromMarkdownOrText(rawText: string): {
  description: string;
  requirements: string | null;
  benefits: string | null;
} {
  const cleanedLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) =>
      l
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^#+\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .trim()
    )
    .filter(
      (l) =>
        l.length >= 4 &&
        !/^(?:ứng tuyển ngay|nộp hồ sơ|lưu tin|chia sẻ|báo cáo tin|việc làm tương tự|công ty cùng lĩnh vực|đăng nhập|đăng ký|xem thêm|tìm việc làm)/i.test(
          l
        )
    );

  const descLines: string[] = [];
  const reqLines: string[] = [];
  const benLines: string[] = [];

  let activeSection: 'NONE' | 'DESC' | 'REQ' | 'BEN' = 'NONE';
  let foundExplicitHeading = false;

  for (const line of cleanedLines) {
    if (
      /^(?:\d+\.\s*)?(?:mô tả công việc|nhiệm vụ|trách nhiệm|nội dung công việc|job description|responsibilities|what you will do)/i.test(
        line
      ) &&
      line.length <= 70
    ) {
      activeSection = 'DESC';
      foundExplicitHeading = true;
      continue;
    }
    if (
      /^(?:\d+\.\s*)?(?:yêu cầu|tiêu chí|điều kiện|requirements|qualifications|who you are|your skills)/i.test(
        line
      ) &&
      line.length <= 70
    ) {
      activeSection = 'REQ';
      foundExplicitHeading = true;
      continue;
    }
    if (
      /^(?:\d+\.\s*)?(?:quyền lợi|phúc lợi|đãi ngộ|chế độ|benefits|what we offer|why join us)/i.test(
        line
      ) &&
      line.length <= 70
    ) {
      activeSection = 'BEN';
      foundExplicitHeading = true;
      continue;
    }
    if (
      /^(?:cách thức ứng tuyển|hạn nộp|thông tin liên hệ|việc làm liên quan|bình luận|about company)/i.test(
        line
      ) &&
      line.length <= 60
    ) {
      activeSection = 'NONE';
      continue;
    }

    if (activeSection === 'DESC') descLines.push(line);
    else if (activeSection === 'REQ') reqLines.push(line);
    else if (activeSection === 'BEN') benLines.push(line);
  }

  // If page had no standard Vietnamese/English headings, extract clean body paragraphs
  if (!foundExplicitHeading) {
    const fallbackParagraphs = cleanedLines.filter((l) => l.length >= 25).slice(0, 18);
    return {
      description: fallbackParagraphs.join('\n').slice(0, 4500),
      requirements: null,
      benefits: null,
    };
  }

  return {
    description: descLines.join('\n').slice(0, 4500),
    requirements: reqLines.length > 0 ? reqLines.join('\n').slice(0, 3000) : null,
    benefits: benLines.length > 0 ? benLines.join('\n').slice(0, 2000) : null,
  };
}

function tryExtractFromHtml(html: string): {
  description: string;
  requirements: string | null;
  benefits: string | null;
} | null {
  // 1. Check JSON-LD JobPosting schema (JobsGO, TopCV, career sites)
  const ldMatches = html.match(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  if (ldMatches) {
    for (const block of ldMatches) {
      const inner = block
        .replace(/^<script[^>]*>/i, '')
        .replace(/<\/script>$/i, '')
        .trim();
      try {
        const parsed = JSON.parse(inner);
        const candidates = Array.isArray(parsed) ? parsed : [parsed];
        for (const node of candidates) {
          if (
            node &&
            typeof node === 'object' &&
            (node['@type'] === 'JobPosting' ||
              (Array.isArray(node['@type']) &&
                node['@type'].includes('JobPosting'))) &&
            typeof node.description === 'string' &&
            node.description.length > 80
          ) {
            const plain = stripHtmlToReadableLines(node.description);
            const sections = extractSectionsFromMarkdownOrText(plain);
            if (sections.description.length >= 50) {
              return sections;
            }
          }
        }
      } catch {
        // ignore invalid JSON-LD
      }
    }
  }

  // 2. Check YBOX server-rendered `window.__INITIAL_STATE__` post detail body
  const yboxStateMatch = html.match(
    /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});\s*(?:window\.|<\/script>)/
  );
  if (yboxStateMatch?.[1]) {
    try {
      const state = JSON.parse(yboxStateMatch[1]);
      const postContent: string | undefined =
        state?.post?.data?.content ||
        state?.postDetail?.post?.content ||
        state?.app?.post?.content;
      if (typeof postContent === 'string' && postContent.length > 80) {
        const plain = stripHtmlToReadableLines(postContent);
        const sections = extractSectionsFromMarkdownOrText(plain);
        if (sections.description.length >= 50 || (sections.requirements?.length ?? 0) >= 40) {
          return sections;
        }
      }
    } catch {
      // ignore malformed YBOX state
    }
  }

  // 3. Fallback: extract <article> or <main> HTML text if substantial
  const mainMatch =
    html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch?.[1]) {
    const plain = stripHtmlToReadableLines(mainMatch[1]);
    if (plain.length >= 160) {
      const sections = extractSectionsFromMarkdownOrText(plain);
      if (sections.description.length >= 60 || (sections.requirements?.length ?? 0) >= 40) {
        return sections;
      }
    }
  }

  return null;
}

async function fetchDirectHtmlSections(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const html = await res.text();
    if (
      html.length < 300 ||
      /just a moment|cloudflare|cf-turnstile|verify you are human/i.test(
        html.slice(0, 3000)
      )
    ) {
      return null;
    }
    return tryExtractFromHtml(html);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFirecrawlMarkdownSections(url: string, apiKey: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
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
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { markdown?: string } };
    const md = json?.data?.markdown ?? '';
    if (md.length < 100) return null;
    const sections = extractSectionsFromMarkdownOrText(md);
    if (
      sections.description.length >= 50 ||
      (sections.requirements?.length ?? 0) >= 40
    ) {
      return sections;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function enrichJobFromOriginalUrl(
  job: EnrichedJobPosting
): Promise<OriginalJdEnrichmentResult> {
  if (hasRealJobDescription(job)) {
    return { job, enriched: false, sourceMethod: 'ALREADY_COMPLETE' };
  }

  const url = job.original_url?.trim();
  if (
    !url ||
    !/^https?:\/\//i.test(url) ||
    url.includes('upzi.vn/viec-lam?q=') ||
    url.includes('upzi.vn/viec-lam?page=') ||
    process.env.VITEST ||
    process.env.NODE_ENV === 'test'
  ) {
    return { job, enriched: false, sourceMethod: 'UNAVAILABLE' };
  }

  let sections = await fetchDirectHtmlSections(url);
  let sourceMethod: 'DIRECT_HTML' | 'FIRECRAWL' = 'DIRECT_HTML';

  if (!sections) {
    const { firecrawlApiKey } = getServerConfig();
    if (firecrawlApiKey) {
      sections = await fetchFirecrawlMarkdownSections(url, firecrawlApiKey);
      sourceMethod = 'FIRECRAWL';
    }
  }

  if (!sections) {
    return { job, enriched: false, sourceMethod: 'UNAVAILABLE' };
  }

  const cleanDesc = stripScraperBoilerplate(
    sections.description,
    job.original_title
  );
  const cleanReq = sections.requirements
    ? stripScraperBoilerplate(sections.requirements, job.original_title)
    : null;
  const cleanBen = sections.benefits
    ? stripScraperBoilerplate(sections.benefits, job.original_title)
    : null;

  const fullRealText = `${job.original_title}\n${cleanDesc}\n${cleanReq ?? ''}\n${cleanBen ?? ''}`;
  const expExtracted = extractExperienceYearsFromText(fullRealText);
  const eduExtracted = extractEducationLevelFromText(fullRealText);
  const workModeExtracted = extractWorkModeFromText(fullRealText);
  const empTypeExtracted = extractEmploymentTypeFromText(fullRealText);
  const titleSeniority = detectSeniorityFromText(job.original_title);
  const reqSeniority = detectSeniorityFromText(cleanReq ?? '');
  const resolvedSeniority =
    titleSeniority !== 'UNSPECIFIED'
      ? titleSeniority
      : reqSeniority !== 'UNSPECIFIED'
      ? reqSeniority
      : 'UNSPECIFIED';

  const verifiedSkills: NormalizedSkillMatch[] =
    extractVerifiedCanonicalSkillsFromProse(fullRealText).map((sk) => ({
      skillId: sk.id,
      canonicalName: sk.canonicalName,
      slug: sk.slug,
      category: sk.category,
      rawInput: sk.canonicalName,
      isCanonicalMatch: true,
    }));

  const nowIso = new Date().toISOString();
  const updatedHash = crypto
    .createHash('sha256')
    .update(`${job.original_title}|${cleanDesc}|${cleanReq ?? ''}`)
    .digest('hex');

  const enrichedJob: EnrichedJobPosting = {
    ...job,
    original_description: cleanDesc || job.original_description,
    requirements_text: cleanReq || null,
    benefits_text: cleanBen || null,
    seniority_level: resolvedSeniority,
    experience_min_years:
      expExtracted.minYears !== null
        ? expExtracted.minYears
        : job.experience_min_years,
    education_level:
      eduExtracted !== 'UNSPECIFIED' ? eduExtracted : 'UNSPECIFIED',
    work_mode:
      workModeExtracted !== 'UNSPECIFIED'
        ? workModeExtracted
        : job.work_mode || 'UNSPECIFIED',
    employment_type:
      empTypeExtracted !== 'UNSPECIFIED'
        ? empTypeExtracted
        : job.employment_type || 'UNSPECIFIED',
    skills: verifiedSkills,
    content_hash: updatedHash,
    updated_at: nowIso,
  };

  // Persist into in-memory/local store and Supabase Cloud
  const state = loadJobDatabaseState();
  const idx = state.jobs.findIndex((j) => j.id === enrichedJob.id);
  if (idx >= 0) {
    state.jobs[idx] = enrichedJob;
    saveJobDatabaseState({ ...state, lastUpdatedAt: nowIso });
  }
  await persistJobsToSupabaseCloud([enrichedJob], undefined, {
    forceUpdatePayload: true,
  }).catch(() => {
    // Non-fatal if Supabase is temporarily unreachable
  });

  return { job: enrichedJob, enriched: true, sourceMethod };
}
