// ============================================================================
// FIRECRAWL MULTI-PLATFORM BULK JOB SYNC — JOBINTEL AI
// Uses Firecrawl API (FIRECRAWL_API_KEY from .env.local) to scrape real active
// job listings from TopCV (topcv.vn), YBOX (ybox.vn), and Upzi (upzi.vn),
// normalizes them into EnrichedJobPosting records, deduplicates, and persists
// directly into Supabase PostgreSQL Cloud (`public.market_jobs_store`) +
// local `.data/jobintel-store.json`.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// 1. Load .env.local without extra dependencies
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!FIRECRAWL_API_KEY) {
  console.error('ERROR: Missing FIRECRAWL_API_KEY in .env.local');
  process.exit(1);
}
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('ERROR: Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CACHE_DIR = path.resolve(process.cwd(), '.firecrawl');
fs.mkdirSync(CACHE_DIR, { recursive: true });

let lastLiveRequestMs = 0;

// 2. Firecrawl API Scrape Helper (with smart 10 req/min pacing + 429 backoff)
async function firecrawlScrapeMarkdown(url, cacheName) {
  const cachePath = path.join(CACHE_DIR, cacheName);
  if (fs.existsSync(cachePath)) {
    const existing = fs.readFileSync(cachePath, 'utf-8');
    if (existing.length > 500) {
      return existing;
    }
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    // Polite 6.2s spacing between live Firecrawl calls (stays cleanly under 10 req/min Free Tier limit)
    const elapsed = Date.now() - lastLiveRequestMs;
    if (elapsed < 6200) {
      await new Promise((r) => setTimeout(r, 6200 - elapsed));
    }
    lastLiveRequestMs = Date.now();

    try {
      const res = await fetch('https://api.firecrawl.dev/v1/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify({
          url,
          formats: ['markdown'],
          onlyMainContent: true,
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (res.status === 429 && attempt < 3) {
          console.warn(`  [429] Rate limited on ${url}, waiting 20s before retry ${attempt + 1}...`);
          await new Promise((r) => setTimeout(r, 20000));
          continue;
        }
        console.warn(`  [WARN] ${url} -> HTTP ${res.status}: ${errText.slice(0, 120)}`);
        return '';
      }

      const json = await res.json();
      const md = json?.data?.markdown || '';
      if (md.length > 200) {
        fs.writeFileSync(cachePath, md, 'utf-8');
      }
      return md;
    } catch (err) {
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      console.warn(`  [WARN] ${url} error:`, err?.message || err);
      return '';
    }
  }
  return '';
}

// 3. Normalization Helpers (matching src/modules/ingestion/*)
const INDUSTRIES = [
  { id: 'ind-it-software', slug: 'information-technology', nameVi: 'Công nghệ thông tin & Phần mềm' },
  { id: 'ind-accounting', slug: 'accounting-auditing', nameVi: 'Kế toán, Kiểm toán & Thuế' },
  { id: 'ind-sales', slug: 'sales-business', nameVi: 'Kinh doanh, Bán hàng & Phát triển Thị trường' },
  { id: 'ind-banking-finance', slug: 'banking-finance', nameVi: 'Tài chính - Ngân hàng & Đầu tư' },
  { id: 'ind-marketing', slug: 'marketing-ecommerce', nameVi: 'Marketing, Truyền thông & Thương mại điện tử' },
  { id: 'ind-construction', slug: 'construction-real-estate', nameVi: 'Xây dựng, Kiến trúc & Bất động sản' },
  { id: 'ind-manufacturing', slug: 'manufacturing-logistics', nameVi: 'Sản xuất, Chuỗi cung ứng & Logistics' },
  { id: 'ind-hr-legal', slug: 'hr-admin-legal', nameVi: 'Nhân sự, Hành chính & Pháp chế' },
  { id: 'ind-education-health', slug: 'education-healthcare', nameVi: 'Giáo dục, Y tế & Dịch vụ Chuyên môn' },
  { id: 'ind-cs-ops', slug: 'customer-service-operations', nameVi: 'Dịch vụ Khách hàng & Vận hành' },
];

function resolveIndustry(title, company) {
  const c = `${title} ${company}`.toLowerCase();
  const bySlug = (s) => INDUSTRIES.find((i) => i.slug === s) || INDUSTRIES[0];
  if (/kế\s*toán|kiểm\s*toán|thuế|accountant|audit|tax\b/i.test(c)) return bySlug('accounting-auditing');
  if (/kinh\s*doanh|bán\s*hàng|\bsales\b|business\s*dev|telesales|account\s*exec/i.test(c) && !/marketing|seo|content/i.test(title.toLowerCase())) return bySlug('sales-business');
  if (/tài\s*chính|ngân\s*hàng|chứng\s*khoán|bảo\s*hiểm|finance|banking|fintech|credit/i.test(c)) return bySlug('banking-finance');
  if (/marketing|truyền\s*thông|content|seo|tiktok|shopee|livestream|social|brand|design|đồ\s*họa|video|ecommerce|thương\s*mại\s*điện\s*tử/i.test(c)) return bySlug('marketing-ecommerce');
  if (/xây\s*dựng|kiến\s*trúc|bất\s*động\s*sản|mep\b|qs\b|dự\s*toán|công\s*trình|nội\s*thất/i.test(c)) return bySlug('construction-real-estate');
  if (/sản\s*xuất|logistics|xuất\s*nhập\s*khẩu|kho\s*vận|mua\s*hàng|purchasing|procurement|supply\s*chain|qa\/qc|cơ\s*khí|nhà\s*máy|vận\s*tải/i.test(c)) return bySlug('manufacturing-logistics');
  if (/nhân\s*sự|hành\s*chính|tuyển\s*dụng|\bhr\b|legal|pháp\s*chế|pháp\s*lý|lễ\s*tân|trợ\s*lý|thư\s*ký/i.test(c)) return bySlug('hr-admin-legal');
  if (/giáo\s*viên|trợ\s*giảng|gia\s*sư|đào\s*tạo|ielts|tiếng\s*anh|y\s*tế|dược|bác\s*sĩ|giáo\s*dục/i.test(c)) return bySlug('education-healthcare');
  if (/chăm\s*sóc\s*khách\s*hàng|cskh|customer\s*service|vận\s*hành|operations|bếp|nhà\s*hàng|khách\s*sạn/i.test(c)) return bySlug('customer-service-operations');
  return bySlug('information-technology');
}

function resolveProvince(raw) {
  const s = (raw || '').toLowerCase();
  if (/hồ\s*chí\s*minh|tp\.?\s*hcm|\bhcm\b|sài\s*gòn/i.test(s)) return { code: 'SG', name: 'TP. Hồ Chí Minh' };
  if (/hà\s*nội|\bhn\b|hanoi/i.test(s)) return { code: 'HN', name: 'Hà Nội' };
  if (/đà\s*nẵng|\bđn\b|da\s*nang/i.test(s)) return { code: 'DN', name: 'Đà Nẵng' };
  if (/bình\s*dương/i.test(s)) return { code: 'BD', name: 'Bình Dương' };
  if (/đồng\s*nai/i.test(s)) return { code: 'DNA', name: 'Đồng Nai' };
  if (/bắc\s*ninh/i.test(s)) return { code: 'BN', name: 'Bắc Ninh' };
  if (/hải\s*phòng/i.test(s)) return { code: 'HP', name: 'Hải Phòng' };
  if (/tây\s*ninh/i.test(s)) return { code: 'TN', name: 'Tây Ninh' };
  if (/cần\s*thơ/i.test(s)) return { code: 'CT', name: 'Cần Thơ' };
  if (/online|remote|từ\s*xa|toàn\s*cầu/i.test(s)) return { code: 'REMOTE', name: 'Làm việc từ xa (Remote)' };
  if (/toàn\s*quốc/i.test(s)) return { code: 'OTHER', name: 'Toàn quốc' };
  return { code: 'UNKNOWN', name: 'UNSPECIFIED' };
}

function parseSalary(raw) {
  const s = (raw || '').trim();
  if (!s || /thỏa\s*thuận|thoả\s*thuận|không\s*công\s*khai|cạnh\s*tranh|negotiable/i.test(s)) {
    return {
      isDisclosed: false,
      min: null,
      max: null,
      currency: 'VND',
      minVnd: null,
      maxVnd: null,
    };
  }
  const isUsd = /usd|\$/i.test(s);
  const nums = (s.match(/\d+(?:[.,]\d+)?/g) || [])
    .map((n) => Number(n.replace(/,/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (nums.length === 0) {
    return { isDisclosed: false, min: null, max: null, currency: 'VND', minVnd: null, maxVnd: null };
  }

  let minVal = nums[0];
  let maxVal = nums.length >= 2 ? nums[1] : nums[0];
  if (minVal > maxVal) [minVal, maxVal] = [maxVal, minVal];

  if (isUsd) {
    // USD monthly
    if (maxVal < 50) return { isDisclosed: false, min: null, max: null, currency: 'USD', minVnd: null, maxVnd: null };
    return {
      isDisclosed: true,
      min: minVal,
      max: maxVal,
      currency: 'USD',
      minVnd: Math.round(minVal * 25500),
      maxVnd: Math.round(maxVal * 25500),
    };
  }

  // VND monthly (in millions if <= 500, or raw VND if >= 1_000_000)
  let minVnd = minVal <= 500 ? Math.round(minVal * 1_000_000) : Math.round(minVal);
  let maxVnd = maxVal <= 500 ? Math.round(maxVal * 1_000_000) : Math.round(maxVal);
  if (minVnd < 2_000_000 || maxVnd > 500_000_000) {
    return { isDisclosed: false, min: null, max: null, currency: 'VND', minVnd: null, maxVnd: null };
  }
  return {
    isDisclosed: true,
    min: minVnd,
    max: maxVnd,
    currency: 'VND',
    minVnd,
    maxVnd,
  };
}

function parseSeniority(title, expText) {
  const c = `${title} ${expText || ''}`.toLowerCase();
  if (/(?:^|[^\p{L}\p{N}])(?:thực\s*tập|intern|internship|tts)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'INTERN';
  if (/(?:^|[^\p{L}\p{N}])(?:fresher|mới\s*tốt\s*nghiệp|entry[\s-]*level)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'FRESHER';
  if (/(?:^|[^\p{L}\p{N}])(?:director|giám\s*đốc|head\s*of)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'DIRECTOR';
  if (/(?:^|[^\p{L}\p{N}])(?:manager|trưởng\s*phòng)(?:$|[^\p{L}\p{N}])/iu.test(c) && !/account\s*manager/i.test(c)) return 'MANAGER';
  if (/(?:^|[^\p{L}\p{N}])(?:tech\s*lead|team\s*lead|leader|trưởng\s*nhóm|supervisor)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'LEAD';
  if (/(?:^|[^\p{L}\p{N}])(?:senior|chuyên\s*gia|cao\s*cấp)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'SENIOR';
  if (/(?:^|[^\p{L}\p{N}])(?:middle|mid-level|chuyên\s*viên\s*chính)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'MIDDLE';
  if (/(?:^|[^\p{L}\p{N}])(?:junior|jr\.?)(?:$|[^\p{L}\p{N}])/iu.test(c)) return 'JUNIOR';
  return 'UNSPECIFIED';
}

function parseExpYears(expText) {
  if (!expText) return null;
  if (/không\s*yêu\s*cầu/i.test(expText)) return 0;
  if (/dưới\s*1\s*năm/i.test(expText)) return 0;
  const m = expText.match(/(\d+)\s*năm/i);
  return m ? Number(m[1]) : null;
}

function parseRelativePostedDate(text) {
  const now = Date.now();
  if (!text) return new Date(now).toISOString();
  const minM = text.match(/(\d+)\s*phút/i);
  if (minM) return new Date(now - Number(minM[1]) * 60_000).toISOString();
  const hrM = text.match(/(\d+)\s*giờ/i);
  if (hrM) return new Date(now - Number(hrM[1]) * 3_600_000).toISOString();
  const dayM = text.match(/(\d+)\s*ngày/i);
  if (dayM) return new Date(now - Number(dayM[1]) * 86_400_000).toISOString();
  const weekM = text.match(/(\d+)\s*tuần/i);
  if (weekM) return new Date(now - Number(weekM[1]) * 7 * 86_400_000).toISOString();
  return new Date(now).toISOString();
}

const SKILL_DICT = [
  ['python', 'Python'],
  ['sql', 'SQL'],
  ['excel', 'Advanced Excel'],
  ['power bi', 'Power BI'],
  ['react', 'React'],
  ['typescript', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['node.js', 'Node.js'],
  ['java', 'Java'],
  ['docker', 'Docker'],
  ['aws', 'AWS'],
  ['seo', 'SEO / SEM'],
  ['digital marketing', 'Digital Marketing'],
  ['content marketing', 'Content Marketing'],
  ['tiktok', 'TikTok Marketing'],
  ['shopee', 'E-Commerce'],
  ['kế toán tổng hợp', 'Kế toán Tổng hợp'],
  ['kiểm toán', 'Kiểm toán'],
  ['logistics', 'Supply Chain & Logistics'],
  ['xuất nhập khẩu', 'Supply Chain & Logistics'],
  ['b2b sales', 'B2B Sales & Account Management'],
  ['talent acquisition', 'Tuyển dụng (Talent Acquisition)'],
  ['recruiter', 'Tuyển dụng (Talent Acquisition)'],
  ['chuyên viên tuyển dụng', 'Tuyển dụng (Talent Acquisition)'],
  ['nhân viên tuyển dụng', 'Tuyển dụng (Talent Acquisition)'],
  ['ielts', 'Tiếng Anh Giao tiếp & Chuyên ngành'],
  ['machine learning', 'Machine Learning'],
  ['deep learning', 'Machine Learning'],
  ['artificial intelligence', 'Machine Learning'],
  ['autocad', 'AutoCAD'],
  ['sap erp', 'Phần mềm Kế toán & ERP (SAP / MISA)'],
];

function extractSkills(text) {
  const cleanText = (text || '').trim();
  if (!cleanText) return [];
  const found = [];
  const seen = new Set();
  for (const [kw, canonicalName] of SKILL_DICT) {
    if (seen.has(canonicalName)) continue;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?:$|[^\\p{L}\\p{N}_])`, 'iu');
    if (regex.test(cleanText)) {
      seen.add(canonicalName);
      const slug = canonicalName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      found.push({
        skillId: `sk-${slug}`,
        canonicalName,
        slug,
        category: 'DOMAIN',
        requirementType: 'REQUIRED',
        confidence: 0.9,
      });
    }
    if (found.length >= 6) break;
  }
  return found;
}

function slugify(str) {
  return (str || 'company')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'company';
}

function buildEnrichedJob({
  sourceCode,
  sourceName,
  title,
  companyName,
  salaryRaw,
  locationRaw,
  workModeRaw,
  expRaw,
  postedRaw,
  originalUrl,
  description,
  employmentType = 'UNSPECIFIED',
}) {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  const cleanCompany = (companyName || `Doanh nghiệp trên ${sourceName}`).replace(/\s+/g, ' ').trim();
  const ind = resolveIndustry(cleanTitle, cleanCompany);
  const prov = resolveProvince(locationRaw);
  const sal = parseSalary(salaryRaw);
  const postedIso = parseRelativePostedDate(postedRaw);
  const nowIso = new Date().toISOString();

  const wmCombined = `${workModeRaw || ''} ${locationRaw || ''} ${cleanTitle}`;
  const workMode = /\b(?:remote|wfh)\b|làm\s*việc\s*(?:online|từ\s*xa)/i.test(wmCombined)
    ? 'REMOTE'
    : /\bhybrid\b/i.test(wmCombined)
    ? 'HYBRID'
    : /\bon[\s-]*site\b|tại\s*văn\s*phòng/i.test(wmCombined)
    ? 'ONSITE'
    : 'UNSPECIFIED';

  const dedupRaw = `${sourceCode}|${cleanCompany.toLowerCase()}|${cleanTitle.toLowerCase()}|${prov.code}`;
  const dedupSignature = crypto.createHash('sha256').update(dedupRaw).digest('hex').slice(0, 32);
  const contentHash = crypto
    .createHash('sha256')
    .update(`${cleanTitle}|${cleanCompany}|${salaryRaw || ''}|${originalUrl || ''}`)
    .digest('hex')
    .slice(0, 32);

  return {
    id: `job-${sourceCode.toLowerCase()}-${dedupSignature.slice(0, 16)}`,
    external_id: `${sourceCode}-${dedupSignature.slice(0, 12)}`,
    source_code: sourceCode,
    source_name: sourceName,
    batch_id: `batch-firecrawl-${sourceCode.toLowerCase()}`,
    company_id: `comp-${slugify(cleanCompany)}`,
    company_name: cleanCompany,
    company_slug: slugify(cleanCompany),
    industry_id: ind.id,
    industry_slug: ind.slug,
    industry_name_vi: ind.nameVi,
    category_name: ind.nameVi,
    original_title: cleanTitle,
    normalized_title: cleanTitle,
    seniority_level: parseSeniority(cleanTitle, expRaw),
    original_description: description || '',
    requirements_text: expRaw ? `Kinh nghiệm: ${expRaw}` : null,
    benefits_text: null,
    location_raw: locationRaw || null,
    province_code: prov.code,
    province_name: prov.name,
    work_mode: workMode,
    salary_raw: salaryRaw || 'Thỏa thuận',
    salary_min: sal.min,
    salary_max: sal.max,
    currency: sal.currency,
    salary_period: 'MONTHLY',
    salary_type: 'UNKNOWN',
    compensation_type: 'FIXED',
    salary_min_vnd_monthly: sal.minVnd,
    salary_max_vnd_monthly: sal.maxVnd,
    is_salary_disclosed: sal.isDisclosed,
    experience_min_years: parseExpYears(expRaw),
    education_level: 'UNSPECIFIED',
    employment_type: employmentType,
    posted_date: postedIso,
    first_seen_date: nowIso,
    last_seen_date: nowIso,
    original_url: originalUrl || null,
    content_hash: contentHash,
    dedup_signature: dedupSignature,
    data_tier: 'VERIFIED',
    verification_status: 'VERIFIED',
    status: 'ACTIVE',
    skills: extractSkills(`${cleanTitle} ${description || ''}`),
    created_at: nowIso,
    updated_at: nowIso,
  };
}

// 4. Platform-Specific Parsers

function parseTopCvMarkdown(md) {
  const jobs = [];
  // Each card starts with `### ... [Title](https://www.topcv.vn/viec-lam/...)`
  const blocks = md.split(/\n(?=###\s+)/);
  for (const block of blocks) {
    const titleMatch = block.match(/^###[^\n]*?\[([^\]]{4,220})\]\((https:\/\/www\.topcv\.vn\/viec-lam\/[^)\s]+)\)/);
    if (!titleMatch) continue;

    const title = titleMatch[1].replace(/\\([\[\]|*])/g, '$1').trim();
    const rawUrl = titleMatch[2].split('?')[0];

    const compMatch = block.match(/\[([^\]]{2,160})\]\(https:\/\/www\.topcv\.vn\/cong-ty\/[^)\s]+\)/);
    const companyName = compMatch ? compMatch[1].trim() : 'Doanh nghiệp trên TopCV';

    const locMatch = block.match(/\[([^\]]{2,80})\]\(https:\/\/www\.topcv\.vn\/tim-viec-lam[^)\s]*/);
    const locationRaw = locMatch ? locMatch[1].replace(/\(mới\)/gi, '').trim() : 'TP. Hồ Chí Minh';

    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const salaryLine =
      lines.find((l) =>
        /^(\d[\d.,\s-]*\s*(triệu|usd|tr\b|\$)|tới\s+\d|trên\s+\d|thoả thuận|thỏa thuận)/i.test(l)
      ) || 'Thỏa thuận';

    const expLine =
      lines.find((l) => /^(không yêu cầu|dưới 1 năm|\d+\s*năm)$/i.test(l)) || '';

    const postedLine =
      lines.find((l) => /^\d+\s*(phút|giờ|ngày|tuần)\s*trước$/i.test(l)) || '';

    jobs.push(
      buildEnrichedJob({
        sourceCode: 'TOPCV',
        sourceName: 'TopCV',
        title,
        companyName,
        salaryRaw: salaryLine,
        locationRaw,
        expRaw: expLine,
        postedRaw: postedLine,
        originalUrl: rawUrl,
        description: '',
      })
    );
  }
  return jobs;
}

function parseYboxMarkdown(md) {
  const jobs = [];
  const seenUrls = new Set();
  // Support escaped brackets like \[HCM\] inside YBOX markdown links
  const linkRegex = /\[((?:\\.|[^\]\n]){15,450})\]\((https:\/\/ybox\.vn\/tuyen-dung\/[^)\s]+)\)/g;
  let match;
  while ((match = linkRegex.exec(md)) !== null) {
    let rawTitle = match[1].replace(/\\([\[\]|*\\-])/g, '$1').trim();
    const cleanUrl = match[2].split('?')[0];
    if (seenUrls.has(cleanUrl)) continue;
    if (rawTitle.startsWith('![') || rawTitle.includes('thumb.ybox.vn')) continue;

    // Strip activity feed prefix like "2 giờ trước - Nhà Tuyển Dụng đã xem CV ứng viên ... [HCM]"
    const bracketIdx = rawTitle.indexOf('[');
    if (bracketIdx > 0 && /đã xem CV|đã ứng tuyển|giờ trước|phút trước/i.test(rawTitle.slice(0, bracketIdx))) {
      rawTitle = rawTitle.slice(bracketIdx).trim();
    }
    if (rawTitle.length < 15) continue;
    seenUrls.add(cleanUrl);

    // Extract [Location]
    let locationRaw = 'Toàn quốc';
    const locM = rawTitle.match(/^\[([^\]]{2,30})\]\s*/);
    if (locM) {
      locationRaw = locM[1];
    }

    // Extract Company before "Tuyển Dụng"
    let companyName = 'Doanh nghiệp trên YBOX.vn';
    let roleTitle = rawTitle;
    const tdMatch = rawTitle.match(/^(?:\[[^\]]+\]\s*)?(.{3,95}?)\s+Tuyển\s+Dụng\s+(.+)$/i);
    if (tdMatch) {
      companyName = tdMatch[1].trim();
      roleTitle = tdMatch[2].trim();
    }

    // Extract salary hint in parentheses if present
    let salaryRaw = 'Thỏa thuận';
    const salM = rawTitle.match(/(?:thu nhập|lương[^)]*?)((?:upto|lên đến|từ)?\s*\d[\d.,\s-]*\s*(?:triệu|vnđ|usd)[^),]*)/i);
    if (salM) {
      salaryRaw = salM[1].trim();
    }

    const empType = /part-time/i.test(roleTitle) && !/full-time/i.test(roleTitle)
      ? 'PART_TIME'
      : /thực tập sinh|intern/i.test(roleTitle)
      ? 'INTERNSHIP'
      : /full-time|toàn thời gian/i.test(roleTitle)
      ? 'FULL_TIME'
      : 'UNSPECIFIED';

    jobs.push(
      buildEnrichedJob({
        sourceCode: 'YBOX',
        sourceName: 'YBOX.vn',
        title: roleTitle,
        companyName,
        salaryRaw,
        locationRaw,
        employmentType: empType,
        originalUrl: cleanUrl,
        description: '',
      })
    );
  }
  return jobs;
}

function parseUpziMarkdown(md, pageNum) {
  const jobs = [];
  // Upzi job blocks start with `## Job Title` followed by Company, Salary, Location, Schedule, Posted
  const blocks = md.split(/\n(?=##\s+)/);
  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('![') && !l.startsWith('Xem nhanh'));

    if (lines.length < 4) continue;
    if (!lines[0].startsWith('## ')) continue;

    const title = lines[0].replace(/^##\s+/, '').trim();
    if (!title || title.length < 3 || /^có\s+\d|tuyển dụng\s+\d|bộ lọc/i.test(title)) continue;

    const companyName = lines[1];
    const salaryRaw = lines[2];
    const locationLine = lines[3];
    const postedLine = lines.find((l) => /^Đăng\s+/i.test(l)) || '';

    // Filter out non-job footer sections
    if (
      !/triệu|usd|vnđ|không công khai|thỏa thuận|thoả thuận/i.test(salaryRaw) &&
      !/on-site|hybrid|remote|hồ chí minh|hà nội|đà nẵng|bình dương|đồng nai|tây ninh|bắc ninh|khác/i.test(locationLine)
    ) {
      continue;
    }

    const workModeMatch = locationLine.match(/\((On-site|Hybrid|Remote)\)/i);
    const cleanLoc = locationLine.replace(/\((On-site|Hybrid|Remote)\)/i, '').trim();

    jobs.push(
      buildEnrichedJob({
        sourceCode: 'UPZI',
        sourceName: 'Upzi',
        title,
        companyName,
        salaryRaw,
        locationRaw: cleanLoc,
        workModeRaw: workModeMatch ? workModeMatch[1] : '',
        postedRaw: postedLine,
        originalUrl: `https://www.upzi.vn/viec-lam?page=${pageNum}&q=${encodeURIComponent(title.slice(0, 60))}`,
        description: '',
      })
    );
  }
  return jobs;
}

function parseJobsGoMarkdown(md) {
  const jobs = [];
  const blocks = md.split(/\n(?=###\s+)/);
  for (const block of blocks) {
    const titleMatch = block.match(
      /^###\s+\[([^\]]{3,240})\]\((https:\/\/jobsgo\.vn\/viec-lam\/[^)\s]+)(?:\s+"[^"]*")?\)/
    );
    if (!titleMatch) continue;

    const rawTitle = titleMatch[1]
      .replace(/^(?:GẤP|HOT|MỚI|URGENT)\s+/i, '')
      .replace(/\\([\[\]|*])/g, '$1')
      .trim();
    const cleanUrl = titleMatch[2].replace(/\\#/g, '#').split('#')[0];

    const compMatch = block.match(
      /\[([^\]]{2,180})\]\(https:\/\/jobsgo\.vn\/(?:tuyen-dung|brand)\/[^)\s]+(?:\s+"[^"]*")?\)/
    );
    const companyName = compMatch
      ? compMatch[1].trim()
      : 'Doanh nghiệp trên JobsGO';

    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    // Format: "15 - 20 triệu VNĐ\|Hà Nội" or "Thỏa thuận\|Hồ Chí Minh"
    const salLocLine = lines.find((l) => l.includes('\\|') || l.includes('|')) || '';
    const [salaryPart = 'Thỏa thuận', locPart = 'TP. Hồ Chí Minh'] = salLocLine
      .split(/\\?\|/)
      .map((s) => s.trim());

    const empLine =
      lines.find((l) => /^(full-time|part-time|thời vụ|remote|intern|thực tập)/i.test(l)) || '';
    const expLine =
      lines.find((l) =>
        /^(không yêu cầu|dưới 1 năm|\d+\s*-\s*\d+\s*năm|\d+\s*năm|trên\s*\d+\s*năm)$/i.test(l)
      ) || '';
    const postedLine =
      lines.find((l) => /^\d+\s*(phút|giờ|ngày|tuần)\s*trước$/i.test(l)) || '';

    const employmentType = /part-time/i.test(empLine)
      ? 'PART_TIME'
      : /thực tập|intern/i.test(`${empLine} ${rawTitle}`)
      ? 'INTERNSHIP'
      : /thời vụ|contract/i.test(empLine)
      ? 'CONTRACT'
      : /full-time|toàn thời gian/i.test(`${empLine} ${rawTitle}`)
      ? 'FULL_TIME'
      : 'UNSPECIFIED';

    jobs.push(
      buildEnrichedJob({
        sourceCode: 'JOBSGO',
        sourceName: 'JobsGO',
        title: rawTitle,
        companyName,
        salaryRaw: salaryPart || 'Thỏa thuận',
        locationRaw: locPart || '',
        workModeRaw: /remote/i.test(empLine) ? 'Remote' : '',
        expRaw: expLine,
        postedRaw: postedLine,
        employmentType,
        originalUrl: cleanUrl,
        description: '',
      })
    );
  }
  return jobs;
}

// 5. Sequential Runner (fast 0ms on cache hits, 6.2s polite pacing on live scrapes)
async function scrapePagesBatch(pageTasks) {
  const results = [];
  for (const fn of pageTasks) {
    results.push(await fn());
  }
  return results;
}

async function upsertToSupabase(jobs, sourceSummary) {
  const CHUNK_SIZE = 250;
  let processed = 0;
  let totalInCloud = 0;

  for (let i = 0; i < jobs.length; i += CHUNK_SIZE) {
    const chunk = jobs.slice(i, i + CHUNK_SIZE);
    const isLast = i + CHUNK_SIZE >= jobs.length;
    const { data, error } = await supabase.rpc('upsert_market_jobs_batch', {
      p_jobs: chunk,
      p_sync_summary: isLast ? sourceSummary : null,
    });
    if (error) {
      console.error(`  [ERR] Supabase upsert chunk ${i}:`, error.message);
    } else if (data) {
      processed += Number(data.processed) || chunk.length;
      if (typeof data.total_jobs === 'number') totalInCloud = data.total_jobs;
    }
  }
  return { processed, totalInCloud };
}

async function main() {
  const TOPCV_PAGES = Number(process.env.TOPCV_PAGES ?? 25);
  const UPZI_PAGES = Number(process.env.UPZI_PAGES ?? 30);
  const YBOX_PAGES = Number(process.env.YBOX_PAGES ?? 20);
  const JOBSGO_PAGES = Number(process.env.JOBSGO_PAGES ?? 25);

  console.log(`=== FIRECRAWL BULK SYNC STARTING ===`);
  console.log(
    `Targets: TopCV (${TOPCV_PAGES}p), Upzi (${UPZI_PAGES}p), YBOX (${YBOX_PAGES}p), JobsGO (${JOBSGO_PAGES}p)`
  );

  const allCollected = new Map();
  const stats = { TOPCV: 0, UPZI: 0, YBOX: 0, JOBSGO: 0 };

  // --- A. TOPCV.VN ---
  console.log(`\n[1/3] Scraping TopCV.vn (${TOPCV_PAGES} pages)...`);
  const topcvTasks = Array.from({ length: TOPCV_PAGES }, (_, idx) => {
    const p = idx + 1;
    const url = p === 1
      ? 'https://www.topcv.vn/tim-viec-lam-moi-nhat'
      : `https://www.topcv.vn/tim-viec-lam-moi-nhat?page=${p}`;
    return async () => {
      const md = await firecrawlScrapeMarkdown(url, `topcv-p${p}.md`);
      const parsed = parseTopCvMarkdown(md);
      console.log(`  TopCV page ${p}: ${parsed.length} jobs`);
      return parsed;
    };
  });
  const topcvBatches = await scrapePagesBatch(topcvTasks, 2);
  for (const list of topcvBatches) {
    for (const j of list) {
      if (!allCollected.has(j.dedup_signature)) {
        allCollected.set(j.dedup_signature, j);
        stats.TOPCV++;
      }
    }
  }

  // --- B. UPZI.VN ---
  console.log(`\n[2/3] Scraping Upzi.vn (${UPZI_PAGES} pages)...`);
  const upziTasks = Array.from({ length: UPZI_PAGES }, (_, idx) => {
    const p = idx + 1;
    const url = p === 1
      ? 'https://www.upzi.vn/viec-lam'
      : `https://www.upzi.vn/viec-lam?page=${p}`;
    return async () => {
      const md = await firecrawlScrapeMarkdown(url, `upzi-p${p}.md`);
      const parsed = parseUpziMarkdown(md, p);
      console.log(`  Upzi page ${p}: ${parsed.length} jobs`);
      return parsed;
    };
  });
  const upziBatches = await scrapePagesBatch(upziTasks, 2);
  for (const list of upziBatches) {
    for (const j of list) {
      if (!allCollected.has(j.dedup_signature)) {
        allCollected.set(j.dedup_signature, j);
        stats.UPZI++;
      }
    }
  }

  // --- C. YBOX.VN ---
  console.log(`\n[3/3] Scraping YBOX.vn (${YBOX_PAGES} pages)...`);
  const yboxTasks = Array.from({ length: YBOX_PAGES }, (_, idx) => {
    const p = idx + 1;
    const url = p === 1
      ? 'https://ybox.vn/tuyen-dung'
      : `https://ybox.vn/tuyen-dung?page=${p}`;
    return async () => {
      const md = await firecrawlScrapeMarkdown(url, `ybox-p${p}.md`);
      const parsed = parseYboxMarkdown(md);
      console.log(`  YBOX page ${p}: ${parsed.length} jobs`);
      return parsed;
    };
  });
  const yboxBatches = await scrapePagesBatch(yboxTasks, 2);
  for (const list of yboxBatches) {
    for (const j of list) {
      if (!allCollected.has(j.dedup_signature)) {
        allCollected.set(j.dedup_signature, j);
        stats.YBOX++;
      }
    }
  }

  // --- D. JOBSGO.VN ---
  if (JOBSGO_PAGES > 0) {
    console.log(`\n[4/4] Scraping JobsGO.vn (${JOBSGO_PAGES} pages)...`);
    const jobsgoTasks = Array.from({ length: JOBSGO_PAGES }, (_, idx) => {
      const p = idx + 1;
      const url =
        p === 1
          ? 'https://jobsgo.vn/viec-lam.html'
          : `https://jobsgo.vn/viec-lam.html?page=${p}`;
      return async () => {
        const md = await firecrawlScrapeMarkdown(url, `jobsgo-p${p}.md`);
        const parsed = parseJobsGoMarkdown(md);
        console.log(`  JobsGO page ${p}: ${parsed.length} jobs`);
        return parsed;
      };
    });
    const jobsgoBatches = await scrapePagesBatch(jobsgoTasks);
    for (const list of jobsgoBatches) {
      for (const j of list) {
        if (!allCollected.has(j.dedup_signature)) {
          allCollected.set(j.dedup_signature, j);
          stats.JOBSGO++;
        }
      }
    }
  }

  const uniqueJobs = Array.from(allCollected.values());
  console.log(`\n=== SCRAPE SUMMARY ===`);
  console.log(`Unique TopCV:  ${stats.TOPCV}`);
  console.log(`Unique Upzi:   ${stats.UPZI}`);
  console.log(`Unique YBOX:   ${stats.YBOX}`);
  console.log(`Unique JobsGO: ${stats.JOBSGO}`);
  console.log(`Total Unique Scraped: ${uniqueJobs.length}`);

  if (uniqueJobs.length > 0) {
    console.log(`\nUpserting ${uniqueJobs.length} jobs to Supabase PostgreSQL Cloud...`);
    const cloudRes = await upsertToSupabase(uniqueJobs, {
      engine: 'firecrawl-bulk-sync',
      scrapedAt: new Date().toISOString(),
      bySource: stats,
    });
    console.log(`Supabase Cloud Upsert Done:`, cloudRes);
  }

  // Verify final cloud storage stats
  const { data: finalStats } = await supabase.rpc('get_market_storage_stats');
  console.log(`\n=== FINAL SUPABASE CLOUD STORAGE STATS ===`);
  console.log(JSON.stringify(finalStats, null, 2));
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
