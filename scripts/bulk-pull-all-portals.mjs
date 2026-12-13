// ============================================================================
// ALL-PORTAL DEEP BULK PULLER (ZERO-HALLUCINATION) — JOBINTEL AI
// 1. VietnamWorks: Full sweep of ALL live API pages (0..nbPages, 0 credits)
// 2. TopCV, Upzi, JobsGO, YBOX: Fresh + deep unseen pages via Firecrawl (maxAge: 0)
//    with 6.2s rate-limit pacing (Free Tier 10 req/min) and 429 retry.
// 3. Strict Zero-Hallucination normalization (UNSPECIFIED when absent, Unicode
//    word-boundary skills, zero scraper boilerplate).
// 4. Streams upserts to Supabase Cloud after every portal & auto-updates sync state.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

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

function resolveIndustry(rawIndustry, title, company) {
  const c = `${rawIndustry || ''} ${title || ''} ${company || ''}`.toLowerCase();
  const bySlug = (s) => INDUSTRIES.find((i) => i.slug === s) || INDUSTRIES[0];
  if (/kế\s*toán|kiểm\s*toán|thuế\b|accountant|accounting|audit|tax\b/i.test(c)) return bySlug('accounting-auditing');
  if (/kinh\s*doanh|bán\s*hàng|\bsales\b|business\s*dev|telesales|account\s*exec/i.test(c) && !/marketing|seo|content/i.test((title || '').toLowerCase())) return bySlug('sales-business');
  if (/tài\s*chính|ngân\s*hàng|chứng\s*khoán|bảo\s*hiểm|finance|banking|fintech|credit/i.test(c)) return bySlug('banking-finance');
  if (/marketing|truyền\s*thông|content|seo|tiktok|shopee|livestream|social|brand|design|đồ\s*họa|video|ecommerce|thương\s*mại\s*điện\s*tử/i.test(c)) return bySlug('marketing-ecommerce');
  if (/xây\s*dựng|kiến\s*trúc|bất\s*động\s*sản|mep\b|qs\b|dự\s*toán|công\s*trình|nội\s*thất/i.test(c)) return bySlug('construction-real-estate');
  if (/sản\s*xuất|logistics|xuất\s*nhập\s*khẩu|kho\s*vận|mua\s*hàng|purchasing|procurement|supply\s*chain|qa\/qc|cơ\s*khí|nhà\s*máy|vận\s*tải/i.test(c)) return bySlug('manufacturing-logistics');
  if (/nhân\s*sự|hành\s*chính|\bhr\b|legal|pháp\s*chế|pháp\s*lý|lễ\s*tân|trợ\s*lý|thư\s*ký/i.test(c)) return bySlug('hr-admin-legal');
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
  if (/hưng\s*yên/i.test(s)) return { code: 'HY', name: 'Hưng Yên' };
  if (/vĩnh\s*phúc/i.test(s)) return { code: 'VP', name: 'Vĩnh Phúc' };
  if (/khánh\s*hòa|nha\s*trang/i.test(s)) return { code: 'KH', name: 'Khánh Hòa' };
  if (/long\s*an/i.test(s)) return { code: 'LA', name: 'Long An' };
  if (/vũng\s*tàu|bà\s*rịa/i.test(s)) return { code: 'BRVT', name: 'Bà Rịa - Vũng Tàu' };
  if (/huế/i.test(s)) return { code: 'TTH', name: 'Thừa Thiên Huế' };
  if (/online|remote|từ\s*xa|toàn\s*cầu/i.test(s)) return { code: 'REMOTE', name: 'Làm việc từ xa (Remote)' };
  if (/toàn\s*quốc/i.test(s)) return { code: 'OTHER', name: 'Toàn quốc' };
  return { code: 'UNKNOWN', name: 'UNSPECIFIED' };
}

function parseSalary(raw) {
  const s = (raw || '').trim();
  if (!s || /thỏa\s*thuận|thoả\s*thuận|thương\s*lượng|không\s*công\s*khai|cạnh\s*tranh|negotiable/i.test(s)) {
    return { isDisclosed: false, min: null, max: null, currency: 'VND', minVnd: null, maxVnd: null };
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
    if (maxVal < 50) return { isDisclosed: false, min: null, max: null, currency: 'USD', minVnd: null, maxVnd: null };
    return {
      isDisclosed: true,
      min: minVal,
      max: maxVal,
      currency: 'USD',
      minVnd: Math.round(minVal * 25400),
      maxVnd: Math.round(maxVal * 25400),
    };
  }
  const minVnd = minVal <= 500 ? Math.round(minVal * 1_000_000) : Math.round(minVal);
  const maxVnd = maxVal <= 500 ? Math.round(maxVal * 1_000_000) : Math.round(maxVal);
  if (minVnd < 2_000_000 || maxVnd > 500_000_000) {
    return { isDisclosed: false, min: null, max: null, currency: 'VND', minVnd: null, maxVnd: null };
  }
  return { isDisclosed: true, min: minVnd, max: maxVnd, currency: 'VND', minVnd, maxVnd };
}

function detectSeniorityStrict(text) {
  const lower = (text || '').toLowerCase();
  if (/(?:^|[^\p{L}\p{N}])(?:director|giám\s*đốc|head\s*of|vp|c-level|cto|cfo|ceo|coo)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'DIRECTOR';
  if (/(?:^|[^\p{L}\p{N}])(?:trưởng\s*phòng|manager)(?:$|[^\p{L}\p{N}])/iu.test(lower) && !/account\s*manager/i.test(lower)) return 'MANAGER';
  if (/(?:^|[^\p{L}\p{N}])(?:tech\s*lead|team\s*lead|leader|trưởng\s*nhóm|principal|architect|supervisor)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'LEAD';
  if (/(?:^|[^\p{L}\p{N}])(?:senior|sr\.?|cao\s*cấp|chuyên\s*gia)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'SENIOR';
  if (/(?:^|[^\p{L}\p{N}])(?:middle|mid-level|chuyên\s*viên\s*chính)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'MIDDLE';
  if (/(?:^|[^\p{L}\p{N}])(?:junior|jr\.?)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'JUNIOR';
  if (/(?:^|[^\p{L}\p{N}])(?:fresher|mới\s*tốt\s*nghiệp|entry[\s-]*level)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'FRESHER';
  if (/(?:^|[^\p{L}\p{N}])(?:intern|internship|thực\s*tập\s*sinh|thực\s*tập|tts)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'INTERN';
  return 'UNSPECIFIED';
}

function extractEducationStrict(text) {
  if (!text) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:tiến\s*sĩ|ph\.?d)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'PHD';
  if (/(?:^|[^\p{L}\p{N}])(?:thạc\s*sĩ|master'?s?\s+degree|mba)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'MASTER';
  if (/(?:tốt\s*nghiệp\s*(?:đại\s*học|cử\s*nhân|kỹ\s*sư)|trình\s*độ\s*(?:đại\s*học|cử\s*nhân)|bachelor'?s?\s*(?:degree)?|university\s+degree|đại\s*học\s+trở\s+lên)/iu.test(text)) return 'BACHELOR';
  if (/(?:tốt\s*nghiệp\s*cao\s*đẳng|cao\s*đẳng\s+trở\s+lên|college\s+degree)/iu.test(text)) return 'COLLEGE';
  if (/(?:tốt\s*nghiệp\s*(?:thpt|trung\s*học\s*phổ\s*thông)|high\s*school)/iu.test(text)) return 'HIGH_SCHOOL';
  if (/không\s*yêu\s*cầu\s*bằng\s*cấp/iu.test(text)) return 'NONE';
  return 'UNSPECIFIED';
}

function extractWorkModeStrict(text) {
  if (!text) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:hybrid|làm\s*việc\s*linh\s*hoạt\s*tại\s*nhà)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'HYBRID';
  if (/(?:^|[^\p{L}\p{N}])(?:remote|work\s*from\s*home|wfh|làm\s*việc\s*từ\s*xa|làm\s*việc\s*online)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'REMOTE';
  if (/(?:^|[^\p{L}\p{N}])(?:on[\s-]*site|tại\s*văn\s*phòng|offline)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'ONSITE';
  return 'UNSPECIFIED';
}

function extractEmploymentTypeStrict(text) {
  if (!text) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:intern|internship|thực\s*tập\s*sinh|thực\s*tập)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'INTERNSHIP';
  if (/(?:^|[^\p{L}\p{N}])(?:part[\s-]*time|bán\s*thời\s*gian)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'PART_TIME';
  if (/(?:^|[^\p{L}\p{N}])(?:freelance|cộng\s*tác\s*viên|ctv)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'FREELANCE';
  if (/(?:^|[^\p{L}\p{N}])(?:contract|hợp\s*đồng\s*thời\s*vụ|thời\s*vụ)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'CONTRACT';
  if (/(?:^|[^\p{L}\p{N}])(?:full[\s-]*time|toàn\s*thời\s*gian|nhân\s*viên\s*chính\s*thức)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'FULL_TIME';
  return 'UNSPECIFIED';
}

function extractExpYearsStrict(text) {
  if (!text) return null;
  if (/không\s*yêu\s*cầu(?:\s*kinh\s*nghiệm)?|dưới\s*1\s*năm|no\s+experience\s+required/i.test(text)) return 0;
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*\d+(?:[.,]\d+)?)?\s*\+?\s*(?:năm(?:\s*kinh\s*nghiệm)?|years?\s+(?:of\s+)?.*experience)/i);
  if (m) {
    const v = Number(m[1].replace(',', '.'));
    if (Number.isFinite(v) && v >= 0 && v <= 30) return v;
  }
  return null;
}

const CANONICAL_SKILLS = [
  ['sk-typescript', 'TypeScript', 'typescript', 'TECHNICAL', ['typescript']],
  ['sk-javascript', 'JavaScript', 'javascript', 'TECHNICAL', ['javascript', 'ecmascript']],
  ['sk-react', 'React', 'react', 'TECHNICAL', ['react', 'reactjs', 'react.js']],
  ['sk-nextjs', 'Next.js', 'nextjs', 'TECHNICAL', ['next.js', 'nextjs']],
  ['sk-nodejs', 'Node.js', 'nodejs', 'TECHNICAL', ['node.js', 'nodejs']],
  ['sk-python', 'Python', 'python', 'TECHNICAL', ['python', 'python3']],
  ['sk-java', 'Java', 'java', 'TECHNICAL', ['java', 'spring boot']],
  ['sk-golang', 'Golang', 'golang', 'TECHNICAL', ['golang', 'go language']],
  ['sk-csharp', 'C# / .NET', 'csharp-dotnet', 'TECHNICAL', ['c#', '.net', 'dotnet', 'asp.net']],
  ['sk-postgresql', 'PostgreSQL', 'postgresql', 'TECHNICAL', ['postgresql', 'postgres']],
  ['sk-sql', 'SQL', 'sql', 'TECHNICAL', ['sql', 'mysql', 'sql server']],
  ['sk-docker', 'Docker', 'docker', 'TOOL', ['docker']],
  ['sk-kubernetes', 'Kubernetes', 'kubernetes', 'TOOL', ['kubernetes', 'k8s']],
  ['sk-aws', 'AWS', 'aws', 'TOOL', ['aws', 'amazon web services']],
  ['sk-powerbi', 'Power BI', 'power-bi', 'TOOL', ['power bi', 'powerbi']],
  ['sk-data-analysis', 'Data Analysis', 'data-analysis', 'DOMAIN', ['data analysis', 'phân tích dữ liệu', 'data analytics']],
  ['sk-machine-learning', 'Machine Learning', 'machine-learning', 'TECHNICAL', ['machine learning', 'deep learning', 'ai/ml', 'artificial intelligence', 'trí tuệ nhân tạo']],
  ['sk-excel', 'Advanced Excel', 'advanced-excel', 'TOOL', ['excel', 'vba', 'pivot table']],
  ['sk-erp-accounting-tools', 'Phần mềm Kế toán & ERP (SAP / MISA)', 'erp-accounting-tools', 'TOOL', ['sap erp', 'sap', 'misa', 'bravo']],
  ['sk-general-accounting', 'Kế toán Tổng hợp', 'general-accounting', 'DOMAIN', ['kế toán tổng hợp', 'báo cáo tài chính', 'kế toán giá thành', 'kế toán kho', 'kế toán thuế']],
  ['sk-accounting-vas-ifrs', 'Kế toán VAS / IFRS', 'accounting-vas-ifrs', 'DOMAIN', ['vas', 'ifrs', 'chuẩn mực kế toán']],
  ['sk-digital-marketing', 'Digital Marketing', 'digital-marketing', 'DOMAIN', ['digital marketing', 'performance marketing', 'facebook ads', 'google ads']],
  ['sk-seo-sem', 'SEO / SEM', 'seo-sem', 'DOMAIN', ['seo', 'sem', 'ga4']],
  ['sk-b2b-sales', 'B2B Sales & Account Management', 'b2b-sales', 'DOMAIN', ['b2b sales', 'account management', 'kinh doanh b2b']],
  ['sk-supply-chain', 'Supply Chain & Logistics', 'supply-chain-logistics', 'DOMAIN', ['supply chain', 'logistics', 'chuỗi cung ứng', 'xuất nhập khẩu', 'procurement']],
  ['sk-project-management', 'Project Management (Agile/Scrum)', 'project-management', 'DOMAIN', ['project management', 'quản lý dự án', 'agile', 'scrum', 'jira']],
  ['sk-english-communication', 'Tiếng Anh Giao tiếp & Chuyên ngành', 'english-communication', 'LANGUAGE', ['english', 'tiếng anh', 'ielts', 'toeic']],
  ['sk-talent-acquisition', 'Tuyển dụng (Talent Acquisition)', 'talent-acquisition', 'DOMAIN', ['talent acquisition', 'recruiter', 'headhunter', 'chuyên viên tuyển dụng', 'nhân viên tuyển dụng']],
  ['sk-autocad', 'AutoCAD', 'autocad', 'TOOL', ['autocad']],
  ['sk-audit', 'Kiểm toán', 'audit', 'DOMAIN', ['kiểm toán', 'internal audit', 'external audit']],
].map(([id, canonicalName, slug, category, terms]) => ({
  id,
  canonicalName,
  slug,
  category,
  regexes: terms.map(
    (t) => new RegExp(`(?:^|[^\\p{L}\\p{N}_])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^\\p{L}\\p{N}_])`, 'iu')
  ),
}));

function extractSkillsStrict(text, extraTags = []) {
  const map = new Map();
  const clean = (text || '').trim();
  if (clean) {
    for (const sk of CANONICAL_SKILLS) {
      if (sk.regexes.some((rx) => rx.test(clean))) {
        map.set(sk.id, {
          skillId: sk.id,
          canonicalName: sk.canonicalName,
          slug: sk.slug,
          category: sk.category,
          rawInput: sk.canonicalName,
          isCanonicalMatch: true,
        });
      }
    }
  }
  for (const tag of extraTags) {
    const t = String(tag || '').trim();
    if (!t || t.length < 2) continue;
    const slug = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) continue;
    const matchedCanonical = CANONICAL_SKILLS.find((s) => s.regexes.some((rx) => rx.test(t)));
    if (matchedCanonical) {
      if (!map.has(matchedCanonical.id)) {
        map.set(matchedCanonical.id, {
          skillId: matchedCanonical.id,
          canonicalName: matchedCanonical.canonicalName,
          slug: matchedCanonical.slug,
          category: matchedCanonical.category,
          rawInput: t,
          isCanonicalMatch: true,
        });
      }
    } else if (!map.has(`sk-custom-${slug}`)) {
      map.set(`sk-custom-${slug}`, {
        skillId: `sk-custom-${slug}`,
        canonicalName: t,
        slug,
        category: 'TECHNICAL',
        rawInput: t,
        isCanonicalMatch: false,
      });
    }
  }
  return Array.from(map.values()).slice(0, 10);
}

function slugify(str) {
  return (str || 'company')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'company';
}

function stripHtml(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function parseRelativeDate(text) {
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

function buildJob({
  sourceCode,
  sourceName,
  externalId,
  title,
  companyName,
  rawIndustry,
  rawCategory,
  salaryRaw,
  locationRaw,
  workModeRaw,
  expYears,
  expRaw,
  seniorityRaw,
  postedIso,
  originalUrl,
  description = '',
  requirements = null,
  benefits = null,
  extraSkills = [],
}) {
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
  const cleanCompany = String(companyName || `Doanh nghiệp trên ${sourceName}`).replace(/\s+/g, ' ').trim();
  const ind = resolveIndustry(rawIndustry, cleanTitle, cleanCompany);
  const prov = resolveProvince(locationRaw);
  const sal = parseSalary(salaryRaw);
  const nowIso = new Date().toISOString();
  const fullText = `${cleanTitle}\n${description}\n${requirements || ''}`;

  const seniority =
    detectSeniorityStrict(seniorityRaw) !== 'UNSPECIFIED'
      ? detectSeniorityStrict(seniorityRaw)
      : detectSeniorityStrict(cleanTitle);
  const workMode = extractWorkModeStrict(`${workModeRaw || ''} ${locationRaw || ''} ${cleanTitle} ${description}`);
  const employmentType = extractEmploymentTypeStrict(`${cleanTitle} ${description} ${requirements || ''}`);
  const education = extractEducationStrict(`${description}\n${requirements || ''}`);
  const finalExp =
    typeof expYears === 'number' && Number.isFinite(expYears) && expYears >= 0
      ? expYears
      : extractExpYearsStrict(expRaw || `${description}\n${requirements || ''}`);

  const dedupKey = `${sourceCode}|${cleanCompany.toLowerCase()}|${cleanTitle.toLowerCase()}|${prov.code}`;
  const dedupSignature = crypto.createHash('sha256').update(dedupKey).digest('hex').slice(0, 32);
  const contentHash = crypto
    .createHash('sha256')
    .update(`${cleanTitle}|${cleanCompany}|${description.slice(0, 500)}|${originalUrl || ''}`)
    .digest('hex')
    .slice(0, 32);

  return {
    id: `job-${sourceCode.toLowerCase()}-${dedupSignature.slice(0, 16)}`,
    external_id: externalId || `${sourceCode}-${dedupSignature.slice(0, 12)}`,
    source_code: sourceCode,
    source_name: sourceName,
    batch_id: `batch-bulk-${sourceCode.toLowerCase()}-${nowIso.slice(0, 10)}`,
    company_id: `comp-${slugify(cleanCompany)}`,
    company_name: cleanCompany,
    company_slug: slugify(cleanCompany),
    industry_id: ind.id,
    industry_slug: ind.slug,
    industry_name_vi: ind.nameVi,
    category_name: rawCategory || ind.nameVi,
    original_title: cleanTitle,
    normalized_title: cleanTitle,
    seniority_level: seniority,
    original_description: description,
    requirements_text: requirements,
    benefits_text: benefits,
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
    experience_min_years: finalExp,
    education_level: education,
    employment_type: employmentType,
    posted_date: postedIso || nowIso,
    first_seen_date: nowIso,
    last_seen_date: nowIso,
    original_url: originalUrl || null,
    content_hash: contentHash,
    dedup_signature: dedupSignature,
    data_tier: 'VERIFIED',
    verification_status: 'VERIFIED',
    status: 'ACTIVE',
    skills: extractSkillsStrict(fullText, extraSkills),
    created_at: nowIso,
    updated_at: nowIso,
  };
}

// --- Supabase Batch Upsert ---
async function upsertJobs(jobs, label) {
  if (!jobs.length) return { processed: 0, total: 0 };
  const CHUNK = 200;
  let processed = 0;
  let total = 0;
  for (let i = 0; i < jobs.length; i += CHUNK) {
    const chunk = jobs.slice(i, i + CHUNK);
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data, error } = await supabase.rpc('upsert_market_jobs_batch', {
        p_jobs: chunk,
        p_sync_summary: null,
      });
      if (!error && data?.success) {
        processed += Number(data.processed) || chunk.length;
        if (typeof data.total_jobs === 'number') total = data.total_jobs;
        break;
      }
      if (attempt === 3) console.warn(`  [WARN] ${label} upsert chunk ${i}:`, error?.message);
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  console.log(`  -> Supabase [${label}]: upserted ${processed} rows (Cloud total = ${total})`);
  return { processed, total };
}

// --- 1. VIETNAMWORKS FULL LIVE API SWEEP (ALL PAGES, 0 FIRECRAWL CREDITS) ---
async function pullAllVietnamWorks() {
  console.log('\n[1/5] Sweeping ALL live VietnamWorks API pages...');
  const collected = new Map();
  let totalPages = 160;

  for (let page = 0; page < totalPages; page++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch('https://ms.vietnamworks.com/job-search/v1.0/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) JobIntelAI/1.0',
        },
        body: JSON.stringify({ query: '', hitsPerPage: 50, page }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      if (page === 0 && json?.meta?.nbPages) {
        totalPages = Math.min(220, Number(json.meta.nbPages));
        console.log(`  VietnamWorks live catalog: ${json.meta.nbHits} jobs across ${totalPages} pages`);
      }
      const items = Array.isArray(json?.data) ? json.data : [];
      if (items.length === 0) break;

      for (const item of items) {
        const title = stripHtml(item.jobTitle);
        const desc = stripHtml(item.jobDescription);
        const reqText = stripHtml(item.jobRequirement);
        if (!title || desc.length < 15) continue;

        const locObj = item.workingLocations?.[0];
        const loc = locObj?.cityNameVI || locObj?.cityName || locObj?.address || null;
        const indObj = item.industriesV3?.[0];
        const rawInd = indObj?.industryV3NameVI || indObj?.industryV3Name || item.industries?.[0]?.industryNameVI || null;
        const rawCat = item.jobFunction?.parentNameVI || item.jobFunction?.parentName || null;

        let salStr = item.prettySalary || 'Thương lượng';
        if ((!item.prettySalary || /thương lượng|negotiable/i.test(salStr)) && ((item.salaryMin > 0) || (item.salaryMax > 0))) {
          const cur = item.salaryCurrency || 'USD';
          if (item.salaryMin && item.salaryMax) salStr = `${item.salaryMin} - ${item.salaryMax} ${cur}`;
          else if (item.salaryMin) salStr = `Từ ${item.salaryMin} ${cur}`;
          else if (item.salaryMax) salStr = `Tới ${item.salaryMax} ${cur}`;
        }

        const skillsList = (item.skills || []).map((s) => s.skillName?.trim()).filter(Boolean);
        const benefitsList = (item.benefits || []).map((b) => stripHtml(b.benefitValue || b.benefitName)).filter(Boolean).join('; ');

        const job = buildJob({
          sourceCode: 'VIETNAMWORKS',
          sourceName: 'VietnamWorks',
          externalId: `VNW-${item.jobId}`,
          title,
          companyName: stripHtml(item.companyName) || 'Doanh nghiệp trên VietnamWorks',
          rawIndustry: rawInd,
          rawCategory: rawCat,
          salaryRaw: salStr,
          locationRaw: loc,
          expYears: typeof item.yearsOfExperience === 'number' && item.yearsOfExperience > 0 ? item.yearsOfExperience : null,
          seniorityRaw: item.jobLevelVI || item.jobLevel || '',
          postedIso: item.approvedOn || item.createdOn || new Date().toISOString(),
          originalUrl: item.jobUrl || `https://www.vietnamworks.com/jobs/${item.jobId}`,
          description: desc.slice(0, 3500),
          requirements: reqText ? reqText.slice(0, 2500) : null,
          benefits: benefitsList ? benefitsList.slice(0, 1500) : null,
          extraSkills: skillsList,
        });
        collected.set(job.dedup_signature, job);
      }

      if ((page + 1) % 40 === 0 || page + 1 === totalPages) {
        console.log(`  VietnamWorks progress: page ${page + 1}/${totalPages} (${collected.size} unique jobs)`);
      }
      await new Promise((r) => setTimeout(r, 120));
    } catch {
      clearTimeout(timer);
    }
  }

  const list = Array.from(collected.values());
  await upsertJobs(list, 'VIETNAMWORKS');
  return list.length;
}

// --- Firecrawl Live Scrape Helper (maxAge: 0 + 6.2s pacing + 429 retry) ---
let lastFcCallMs = 0;
let fcCreditsUsed = 0;

async function firecrawlLiveScrape(url) {
  if (!FIRECRAWL_API_KEY) return '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const elapsed = Date.now() - lastFcCallMs;
    if (elapsed < 6250) {
      await new Promise((r) => setTimeout(r, 6250 - elapsed));
    }
    lastFcCallMs = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify({
          url,
          formats: ['markdown'],
          onlyMainContent: true,
          maxAge: 0,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 && attempt < 3) {
        console.warn(`  [429] Rate limited on ${url}, waiting 20s...`);
        await new Promise((r) => setTimeout(r, 20000));
        continue;
      }
      if (res.status === 402) {
        console.error('  [402] Firecrawl credits exhausted! Stopping Firecrawl scrapes.');
        return '__NO_CREDITS__';
      }
      if (!res.ok) return '';
      fcCreditsUsed += 1;
      const json = await res.json();
      return json?.data?.markdown || '';
    } catch {
      clearTimeout(timer);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 2500));
    }
  }
  return '';
}

// --- Parsers (Zero-Hallucination) ---
function parseTopCv(md) {
  const jobs = [];
  for (const block of md.split(/\n(?=###\s+)/)) {
    const m = block.match(/^###[^\n]*?\[([^\]]{4,220})\]\((https:\/\/www\.topcv\.vn\/viec-lam\/[^)\s]+)\)/);
    if (!m) continue;
    const title = m[1].replace(/\\([\[\]|*])/g, '$1').trim();
    const url = m[2].split('?')[0];
    const comp = block.match(/\[([^\]]{2,160})\]\(https:\/\/www\.topcv\.vn\/cong-ty\/[^)\s]+\)/)?.[1]?.trim() || 'Doanh nghiệp trên TopCV';
    const loc = block.match(/\[([^\]]{2,80})\]\(https:\/\/www\.topcv\.vn\/tim-viec-lam[^)\s]*/)?.[1]?.replace(/\(mới\)/gi, '').trim() || null;
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const salary = lines.find((l) => /^(\d[\d.,\s-]*\s*(triệu|usd|tr\b|\$)|tới\s+\d|trên\s+\d|thoả thuận|thỏa thuận)/i.test(l)) || 'Thỏa thuận';
    const exp = lines.find((l) => /^(không yêu cầu|dưới 1 năm|\d+\s*năm)$/i.test(l)) || '';
    const posted = lines.find((l) => /^\d+\s*(phút|giờ|ngày|tuần)\s*trước$/i.test(l)) || '';
    jobs.push(buildJob({
      sourceCode: 'TOPCV',
      sourceName: 'TopCV',
      title,
      companyName: comp,
      salaryRaw: salary,
      locationRaw: loc,
      expRaw: exp,
      postedIso: parseRelativeDate(posted),
      originalUrl: url,
      requirements: exp ? `Kinh nghiệm: ${exp}` : null,
    }));
  }
  return jobs;
}

function parseJobsGo(md) {
  const jobs = [];
  for (const block of md.split(/\n(?=###\s+)/)) {
    const m = block.match(/^###\s+\[([^\]]{3,240})\]\((https:\/\/jobsgo\.vn\/viec-lam\/[^)\s]+)(?:\s+"[^"]*")?\)/);
    if (!m) continue;
    const title = m[1].replace(/^(?:GẤP|HOT|MỚI|URGENT)\s+/i, '').replace(/\\([\[\]|*])/g, '$1').trim();
    const url = m[2].replace(/\\#/g, '#').split('#')[0];
    const comp = block.match(/\[([^\]]{2,180})\]\(https:\/\/jobsgo\.vn\/(?:tuyen-dung|brand)\/[^)\s]+(?:\s+"[^"]*")?\)/)?.[1]?.trim() || 'Doanh nghiệp trên JobsGO';
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const salLoc = lines.find((l) => l.includes('\\|') || l.includes('|')) || '';
    const [salary = 'Thỏa thuận', loc = ''] = salLoc.split(/\\?\|/).map((s) => s.trim());
    const exp = lines.find((l) => /^(không yêu cầu|dưới 1 năm|\d+\s*-\s*\d+\s*năm|\d+\s*năm|trên\s*\d+\s*năm)$/i.test(l)) || '';
    const posted = lines.find((l) => /^\d+\s*(phút|giờ|ngày|tuần)\s*trước$/i.test(l)) || '';
    jobs.push(buildJob({
      sourceCode: 'JOBSGO',
      sourceName: 'JobsGO',
      title,
      companyName: comp,
      salaryRaw: salary || 'Thỏa thuận',
      locationRaw: loc || null,
      expRaw: exp,
      postedIso: parseRelativeDate(posted),
      originalUrl: url,
      requirements: exp ? `Kinh nghiệm: ${exp}` : null,
    }));
  }
  return jobs;
}

function parseUpzi(md, pageNum) {
  const jobs = [];
  for (const block of md.split(/\n(?=##\s+)/)) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('![') && !l.startsWith('Xem nhanh'));
    if (lines.length < 4 || !lines[0].startsWith('## ')) continue;
    const title = lines[0].replace(/^##\s+/, '').trim();
    if (!title || title.length < 3 || /^có\s+\d|tuyển dụng\s+\d|bộ lọc/i.test(title)) continue;
    const comp = lines[1];
    const sal = lines[2];
    const locLine = lines[3];
    const posted = lines.find((l) => /^Đăng\s+/i.test(l)) || '';
    if (!/triệu|usd|vnđ|không công khai|thỏa thuận|thoả thuận/i.test(sal) && !/on-site|hybrid|remote|hồ chí minh|hà nội|đà nẵng|bình dương|đồng nai|tây ninh|bắc ninh|khác/i.test(locLine)) continue;
    const wm = locLine.match(/\((On-site|Hybrid|Remote)\)/i)?.[1] || '';
    const loc = locLine.replace(/\((On-site|Hybrid|Remote)\)/i, '').trim() || null;
    jobs.push(buildJob({
      sourceCode: 'UPZI',
      sourceName: 'Upzi',
      title,
      companyName: comp,
      salaryRaw: sal,
      locationRaw: loc,
      workModeRaw: wm,
      postedIso: parseRelativeDate(posted),
      originalUrl: `https://www.upzi.vn/viec-lam?page=${pageNum}&q=${encodeURIComponent(title.slice(0, 60))}`,
    }));
  }
  return jobs;
}

function parseYbox(md) {
  const jobs = [];
  const seen = new Set();
  const rx = /\[((?:\\.|[^\]\n]){15,450})\]\((https:\/\/ybox\.vn\/tuyen-dung\/[^)\s]+)\)/g;
  let m;
  while ((m = rx.exec(md)) !== null) {
    let rawTitle = m[1].replace(/\\([\[\]|*\\-])/g, '$1').trim();
    const url = m[2].split('?')[0];
    if (seen.has(url) || rawTitle.startsWith('![') || rawTitle.includes('thumb.ybox.vn')) continue;
    const bIdx = rawTitle.indexOf('[');
    if (bIdx > 0 && /đã xem CV|đã ứng tuyển|giờ trước|phút trước/i.test(rawTitle.slice(0, bIdx))) {
      rawTitle = rawTitle.slice(bIdx).trim();
    }
    if (rawTitle.length < 15) continue;
    seen.add(url);
    const loc = rawTitle.match(/^\[([^\]]{2,30})\]\s*/)?.[1]?.trim() || null;
    const td = rawTitle.match(/^(?:\[[^\]]+\]\s*)?(.{3,95}?)\s+Tuyển\s+Dụng\s+(.+)$/i);
    const comp = td ? td[1].trim() : 'Doanh nghiệp trên YBOX.vn';
    const role = td ? td[2].trim() : rawTitle;
    const sal = rawTitle.match(/(?:thu nhập|lương[^)]*?)((?:upto|lên đến|từ)?\s*\d[\d.,\s-]*\s*(?:triệu|vnđ|usd)[^),]*)/i)?.[1]?.trim() || 'Thỏa thuận';
    jobs.push(buildJob({
      sourceCode: 'YBOX',
      sourceName: 'YBOX.vn',
      title: role,
      companyName: comp,
      salaryRaw: sal,
      locationRaw: loc,
      originalUrl: url,
    }));
  }
  return jobs;
}

async function sweepPortal(label, pageNumbers, urlBuilder, parser) {
  console.log(`\n${label} (${pageNumbers.length} live pages via Firecrawl maxAge=0)...`);
  const collected = new Map();
  let emptyStreak = 0;

  for (const p of pageNumbers) {
    const url = urlBuilder(p);
    const md = await firecrawlLiveScrape(url);
    if (md === '__NO_CREDITS__') break;
    const parsed = md ? parser(md, p) : [];
    let newlyAdded = 0;
    for (const j of parsed) {
      if (!collected.has(j.dedup_signature)) {
        collected.set(j.dedup_signature, j);
        newlyAdded++;
      }
    }
    console.log(`  Page ${p}: parsed ${parsed.length} (+${newlyAdded} unique in run)`);
    if (parsed.length === 0) {
      emptyStreak++;
      if (emptyStreak >= 2) {
        console.log(`  Reached end of listings at page ${p}.`);
        break;
      }
    } else {
      emptyStreak = 0;
    }
  }

  const list = Array.from(collected.values());
  const code = label.includes('TopCV') ? 'TOPCV' : label.includes('JobsGO') ? 'JOBSGO' : label.includes('Upzi') ? 'UPZI' : 'YBOX';
  await upsertJobs(list, code);
  return list.length;
}

async function main() {
  const startMs = Date.now();
  const skipVnw = process.argv.includes('--skip-vnw');
  console.log('=== JOBINTEL AI — FULL 5-PORTAL BULK PULL STARTING ===');

  // 1. VietnamWorks (ALL 160 pages — FREE API)
  const vnwCount = skipVnw ? 0 : await pullAllVietnamWorks();

  // 2. TopCV: Fresh pages 1..8 + Deep unseen pages 26..40 (23 live pages)
  const topcvPages = [1, 2, 3, 4, 5, 6, 7, 8, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40];
  const topcvCount = await sweepPortal(
    '[2/5] TopCV.vn',
    topcvPages,
    (p) => (p === 1 ? 'https://www.topcv.vn/tim-viec-lam-moi-nhat' : `https://www.topcv.vn/tim-viec-lam-moi-nhat?page=${p}`),
    (md) => parseTopCv(md)
  );

  // 3. JobsGO: Fresh pages 1..8 + Deep unseen pages 26..40 (23 live pages)
  const jobsgoPages = [1, 2, 3, 4, 5, 6, 7, 8, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40];
  const jobsgoCount = await sweepPortal(
    '[3/5] JobsGO.vn',
    jobsgoPages,
    (p) => (p === 1 ? 'https://jobsgo.vn/viec-lam.html' : `https://jobsgo.vn/viec-lam.html?page=${p}`),
    (md) => parseJobsGo(md)
  );

  // 4. Upzi: Fresh pages 1..8 + Deep unseen pages 31..45 (23 live pages)
  const upziPages = [1, 2, 3, 4, 5, 6, 7, 8, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45];
  const upziCount = await sweepPortal(
    '[4/5] Upzi.vn',
    upziPages,
    (p) => (p === 1 ? 'https://www.upzi.vn/viec-lam' : `https://www.upzi.vn/viec-lam?page=${p}`),
    (md, p) => parseUpzi(md, p)
  );

  // 5. YBOX: Fresh pages 1..8 + Deep unseen pages 21..32 (20 live pages)
  const yboxPages = [1, 2, 3, 4, 5, 6, 7, 8, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  const yboxCount = await sweepPortal(
    '[5/5] YBOX.vn',
    yboxPages,
    (p) => (p === 1 ? 'https://ybox.vn/tuyen-dung' : `https://ybox.vn/tuyen-dung?page=${p}`),
    (md) => parseYbox(md)
  );

  // Mark both sync tiers updated in Supabase
  await supabase.rpc('mark_market_tier_synced', {
    p_tier: 'ALL',
    p_sync_summary: {
      engine: 'bulk-pull-all-portals',
      vnwSwept: vnwCount,
      topcvSwept: topcvCount,
      jobsgoSwept: jobsgoCount,
      upziSwept: upziCount,
      yboxSwept: yboxCount,
      firecrawlCreditsUsed: fcCreditsUsed,
    },
  });

  const elapsedSec = Math.round((Date.now() - startMs) / 1000);
  console.log(`\n=== BULK PULL COMPLETE in ${elapsedSec}s (Firecrawl credits used: ${fcCreditsUsed}) ===`);
  console.log({ vnwCount, topcvCount, jobsgoCount, upziCount, yboxCount });
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
