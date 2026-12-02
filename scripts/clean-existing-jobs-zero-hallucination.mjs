// ============================================================================
// RETROACTIVE ZERO-HALLUCINATION CLEANER FOR SUPABASE & LOCAL SNAPSHOT
// Audits and cleans 100% of existing jobs in `public.market_jobs_store`:
// - Strips synthetic Firecrawl/YBOX scraper boilerplate
// - Eliminates false-positive skills (e.g. "AI" from "Taiwan", "Talent Acquisition"
//   from "Tuyển Dụng", "VAS/IFRS" when absent, fabricated YBOX skills)
// - Replaces fabricated defaults (MIDDLE, BACHELOR, FULL_TIME, ONSITE, 0.5 yrs)
//   with UNSPECIFIED / null whenever not explicitly stated in original source data
// - Updates Supabase Cloud + regenerates `.data/jobintel-store.json` & `.gz`
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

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

const BOILERPLATE_PATTERNS = [
  /tin\s+tuyển\s+dụng\s+thực\s+tế\s+được\s+thu\s+thập\s+từ\s+cổng/i,
  /thu\s+thập\s+(?:tự\s+động|trực\s+tiếp)\s+(?:từ|qua)\s+.*firecrawl/i,
  /nguồn:\s*(?:topcv|ybox|jobsgo|upzi|vietnamworks)[^\n]*firecrawl/i,
  /cơ\s+hội\s+nghề\s+nghiệp\s+trực\s+tiếp\s+từ\s+cổng\s+tuyển\s+dụng\s+ybox/i,
  /dành\s+cho\s+sinh\s+viên\s+năm\s+cuối,\s+sinh\s+viên\s+mới\s+tốt\s+nghiệp\s*\(fresh\s+graduates\)\s*hoặc\s+ứng\s+viên\s+trẻ\s+theo\s+tiêu\s+chuẩn\s+tuyển\s+dụng\s+trên\s+ybox/i,
  /^\s*vn\s+qua\s+firecrawl\.?\s*$/i,
];

const SYNTHETIC_SUMMARY_PATTERN =
  /^.{4,240}\s+tại\s+.{2,180}(?:\.\s*Địa\s+điểm:\s*[^.\n]+\.\s*Mức\s+lương:\s*[^.\n]+|\s*\([^)]+\)\.\s*Thu\s+thập\s+trực\s+tiếp)/i;

function stripBoilerplate(text, jobTitle) {
  if (!text) return '';
  let cleaned = String(text).replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';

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

  if (!cleaned || SYNTHETIC_SUMMARY_PATTERN.test(cleaned)) return '';

  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !BOILERPLATE_PATTERNS.some((p) => p.test(l)));

  const joined = lines.join('\n').trim();
  if (!joined) return '';

  if (jobTitle) {
    const normJoined = joined
      .toLowerCase()
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    const normTitle = String(jobTitle)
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

function detectSeniorityStrict(text) {
  if (!text) return 'UNSPECIFIED';
  const lower = text.toLowerCase();
  if (/(?:^|[^\p{L}\p{N}])(?:director|giám\s*đốc|head\s*of|vp|c-level|cto|cfo|ceo|coo)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'DIRECTOR';
  if (/(?:^|[^\p{L}\p{N}])(?:trưởng\s*phòng|engineering\s*manager|product\s*manager|project\s*manager|hr\s*manager|finance\s*manager|sales\s*manager|marketing\s*manager|operations\s*manager|general\s*manager|branch\s*manager|store\s*manager|manager)(?:$|[^\p{L}\p{N}])/iu.test(lower) && !/account\s*manager/i.test(lower)) return 'MANAGER';
  if (/(?:^|[^\p{L}\p{N}])(?:tech\s*lead|team\s*lead|team\s*leader|leader|trưởng\s*nhóm|principal|architect|staff\s+(?:engineer|developer|architect|scientist|designer)|supervisor)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'LEAD';
  if (/(?:^|[^\p{L}\p{N}])(?:senior|sr\.?|cao\s*cấp|chuyên\s*gia)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'SENIOR';
  if (/(?:^|[^\p{L}\p{N}])(?:middle|mid-level|mid\s+level|chuyên\s*viên\s*chính)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'MIDDLE';
  if (/(?:^|[^\p{L}\p{N}])(?:junior|jr\.?)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'JUNIOR';
  if (/(?:^|[^\p{L}\p{N}])(?:fresher|mới\s*tốt\s*nghiệp|entry[\s-]*level)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'FRESHER';
  if (/(?:^|[^\p{L}\p{N}])(?:intern|internship|thực\s*tập\s*sinh|thực\s*tập|tts)(?:$|[^\p{L}\p{N}])/iu.test(lower)) return 'INTERN';
  return 'UNSPECIFIED';
}

function extractEducationStrict(text) {
  if (!text) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:tiến\s*sĩ|ph\.?d)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'PHD';
  if (/(?:^|[^\p{L}\p{N}])(?:thạc\s*sĩ|master'?s?\s+degree|mba)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'MASTER';
  if (/(?:tốt\s*nghiệp\s*(?:đại\s*học|cử\s*nhân|kỹ\s*sư)|trình\s*độ\s*(?:đại\s*học|cử\s*nhân)|bằng\s*(?:đại\s*học|cử\s*nhân)|bachelor'?s?\s*(?:degree)?|university\s+degree|đại\s*học\s+trở\s+lên)/iu.test(text)) return 'BACHELOR';
  if (/(?:tốt\s*nghiệp\s*cao\s*đẳng|trình\s*độ\s*cao\s*đẳng|cao\s*đẳng\s+trở\s+lên|college\s+degree)/iu.test(text)) return 'COLLEGE';
  if (/(?:tốt\s*nghiệp\s*(?:thpt|trung\s*học\s*phổ\s*thông|cấp\s*3)|high\s*school)/iu.test(text)) return 'HIGH_SCHOOL';
  if (/không\s*yêu\s*cầu\s*bằng\s*cấp/iu.test(text)) return 'NONE';
  return 'UNSPECIFIED';
}

function extractWorkModeStrict(text) {
  if (!text) return 'UNSPECIFIED';
  if (/(?:^|[^\p{L}\p{N}])(?:hybrid|làm\s*việc\s*linh\s*hoạt\s*tại\s*nhà)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'HYBRID';
  if (/(?:^|[^\p{L}\p{N}])(?:remote|work\s*from\s*home|wfh|làm\s*việc\s*từ\s*xa|làm\s*việc\s*online)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'REMOTE';
  if (/(?:^|[^\p{L}\p{N}])(?:on[\s-]*site|tại\s*văn\s*phòng|làm\s*việc\s*trực\s*tiếp\s*tại|offline)(?:$|[^\p{L}\p{N}])/iu.test(text)) return 'ONSITE';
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
  if (/(?:không\s*yêu\s*cầu\s*kinh\s*nghiệm|chưa\s*có\s*kinh\s*nghiệm|dưới\s*1\s*năm(?:\s*kinh\s*nghiệm)?|no\s+experience\s+required)/i.test(text)) {
    return 0;
  }
  const reqOnlyMatch = text.match(/^Kinh nghiệm:\s*(không yêu cầu|dưới 1 năm|(\d+)\s*năm)/im);
  if (reqOnlyMatch) {
    if (/không yêu cầu|dưới 1 năm/i.test(reqOnlyMatch[1])) return 0;
    if (reqOnlyMatch[2]) return Number(reqOnlyMatch[2]);
  }
  const vnMatch = text.match(/(?:tối\s*thiểu|ít\s*nhất|từ|có|trên|kinh\s*nghiệm)?\s*(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*\d+(?:[.,]\d+)?)?\s*\+?\s*năm\s*(?:kinh\s*nghiệm|làm\s*việc)/i);
  if (vnMatch) {
    const val = Number(vnMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 0 && val <= 30) return val;
  }
  const enMatch = text.match(/(?:at\s+least|minimum\s+of|min\.?)?\s*(\d+(?:\.\d+)?)\s*(?:[-–]\s*\d+(?:\.\d+)?)?\s*\+?\s*years?\s+(?:of\s+)?(?:relevant\s+|work\s+|working\s+|professional\s+)?experience/i);
  if (enMatch) {
    const val = Number(enMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 30) return val;
  }
  return null;
}

const CANONICAL_SKILLS = [
  { id: 'sk-typescript', canonicalName: 'TypeScript', slug: 'typescript', category: 'TECHNICAL', terms: ['typescript', 'typescript.js'] },
  { id: 'sk-javascript', canonicalName: 'JavaScript', slug: 'javascript', category: 'TECHNICAL', terms: ['javascript', 'ecmascript', 'es6'] },
  { id: 'sk-react', canonicalName: 'React', slug: 'react', category: 'TECHNICAL', terms: ['react', 'reactjs', 'react.js', 'react js'] },
  { id: 'sk-nextjs', canonicalName: 'Next.js', slug: 'nextjs', category: 'TECHNICAL', terms: ['next.js', 'nextjs', 'next js'] },
  { id: 'sk-nodejs', canonicalName: 'Node.js', slug: 'nodejs', category: 'TECHNICAL', terms: ['node.js', 'nodejs', 'node js'] },
  { id: 'sk-python', canonicalName: 'Python', slug: 'python', category: 'TECHNICAL', terms: ['python', 'python3'] },
  { id: 'sk-java', canonicalName: 'Java', slug: 'java', category: 'TECHNICAL', terms: ['java', 'spring boot', 'java spring'] },
  { id: 'sk-golang', canonicalName: 'Golang', slug: 'golang', category: 'TECHNICAL', terms: ['golang', 'go language'] },
  { id: 'sk-csharp', canonicalName: 'C# / .NET', slug: 'csharp-dotnet', category: 'TECHNICAL', terms: ['c#', '.net', 'dotnet', '.net core', 'asp.net'] },
  { id: 'sk-postgresql', canonicalName: 'PostgreSQL', slug: 'postgresql', category: 'TECHNICAL', terms: ['postgresql', 'postgres', 'psql'] },
  { id: 'sk-sql', canonicalName: 'SQL', slug: 'sql', category: 'TECHNICAL', terms: ['sql', 'mysql', 'ms sql', 'sql server', 't-sql'] },
  { id: 'sk-docker', canonicalName: 'Docker', slug: 'docker', category: 'TOOL', terms: ['docker', 'docker compose'] },
  { id: 'sk-kubernetes', canonicalName: 'Kubernetes', slug: 'kubernetes', category: 'TOOL', terms: ['kubernetes', 'k8s'] },
  { id: 'sk-aws', canonicalName: 'AWS', slug: 'aws', category: 'TOOL', terms: ['aws', 'amazon web services', 'aws cloud'] },
  { id: 'sk-system-design', canonicalName: 'System Design', slug: 'system-design', category: 'TECHNICAL', terms: ['system design', 'microservices', 'distributed systems', 'kiến trúc hệ thống'] },
  { id: 'sk-powerbi', canonicalName: 'Power BI', slug: 'power-bi', category: 'TOOL', terms: ['power bi', 'powerbi', 'ms power bi'] },
  { id: 'sk-data-analysis', canonicalName: 'Data Analysis', slug: 'data-analysis', category: 'DOMAIN', terms: ['data analysis', 'phân tích dữ liệu', 'data analytics', 'phân tích số liệu'] },
  { id: 'sk-machine-learning', canonicalName: 'Machine Learning', slug: 'machine-learning', category: 'TECHNICAL', terms: ['machine learning', 'deep learning', 'ai/ml', 'artificial intelligence', 'trí tuệ nhân tạo'] },
  { id: 'sk-llm-rag', canonicalName: 'LLM & RAG Engineering', slug: 'llm-rag', category: 'TECHNICAL', terms: ['llm', 'generative ai', 'prompt engineering', 'langchain'] },
  { id: 'sk-excel', canonicalName: 'Advanced Excel', slug: 'advanced-excel', category: 'TOOL', terms: ['excel', 'ms excel', 'advanced excel', 'vba', 'pivot table'] },
  { id: 'sk-erp-accounting-tools', canonicalName: 'Phần mềm Kế toán & ERP (SAP / MISA)', slug: 'erp-accounting-tools', category: 'TOOL', terms: ['sap erp', 'sap', 'misa', 'bravo', 'fast accounting', 'oracle erp'] },
  { id: 'sk-financial-modeling', canonicalName: 'Financial Modeling', slug: 'financial-modeling', category: 'DOMAIN', terms: ['financial modeling', 'mô hình tài chính', 'corporate finance', 'định giá doanh nghiệp'] },
  { id: 'sk-general-accounting', canonicalName: 'Kế toán Tổng hợp', slug: 'general-accounting', category: 'DOMAIN', terms: ['kế toán tổng hợp', 'báo cáo tài chính', 'kế toán giá thành', 'kế toán kho', 'kế toán sản xuất', 'kế toán thuế', 'hạch toán kế toán'] },
  { id: 'sk-accounting-vas-ifrs', canonicalName: 'Kế toán VAS / IFRS', slug: 'accounting-vas-ifrs', category: 'DOMAIN', terms: ['vas', 'ifrs', 'chuẩn mực kế toán'] },
  { id: 'sk-risk-management', canonicalName: 'Quản trị Rủi ro (Risk Management)', slug: 'risk-management', category: 'DOMAIN', terms: ['risk management', 'quản trị rủi ro', 'credit risk', 'basel'] },
  { id: 'sk-digital-marketing', canonicalName: 'Digital Marketing', slug: 'digital-marketing', category: 'DOMAIN', terms: ['digital marketing', 'performance marketing', 'facebook ads', 'google ads'] },
  { id: 'sk-seo-sem', canonicalName: 'SEO / SEM', slug: 'seo-sem', category: 'DOMAIN', terms: ['seo', 'sem', 'search engine optimization', 'google analytics', 'ga4'] },
  { id: 'sk-b2b-sales', canonicalName: 'B2B Sales & Account Management', slug: 'b2b-sales', category: 'DOMAIN', terms: ['b2b sales', 'account management', 'kinh doanh b2b', 'key account'] },
  { id: 'sk-supply-chain', canonicalName: 'Supply Chain & Logistics', slug: 'supply-chain-logistics', category: 'DOMAIN', terms: ['supply chain', 'logistics', 'chuỗi cung ứng', 'xuất nhập khẩu', 'procurement', 'kho vận'] },
  { id: 'sk-project-management', canonicalName: 'Project Management (Agile/Scrum)', slug: 'project-management', category: 'DOMAIN', terms: ['project management', 'quản lý dự án', 'agile', 'scrum', 'pmp', 'jira'] },
  { id: 'sk-english-communication', canonicalName: 'Tiếng Anh Giao tiếp & Chuyên ngành', slug: 'english-communication', category: 'LANGUAGE', terms: ['english', 'tiếng anh', 'ielts', 'toeic', 'business english'] },
  { id: 'sk-talent-acquisition', canonicalName: 'Tuyển dụng (Talent Acquisition)', slug: 'talent-acquisition', category: 'DOMAIN', terms: ['talent acquisition', 'recruiter', 'headhunter', 'chuyên viên tuyển dụng', 'nhân viên tuyển dụng', 'tuyển dụng nhân sự'] },
  { id: 'sk-autocad', canonicalName: 'AutoCAD', slug: 'autocad', category: 'TOOL', terms: ['autocad'] },
  { id: 'sk-audit', canonicalName: 'Kiểm toán', slug: 'audit', category: 'DOMAIN', terms: ['kiểm toán', 'internal audit', 'external audit'] },
];

const SKILL_REGEXES = CANONICAL_SKILLS.map((sk) => ({
  ...sk,
  regexes: sk.terms.map(
    (t) =>
      new RegExp(
        `(?:^|[^\\p{L}\\p{N}_])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^\\p{L}\\p{N}_])`,
        'iu'
      )
  ),
}));

function isFalsePositiveSkill(skillNameOrSlug, cleanCorpus, cleanTitle) {
  const key = String(skillNameOrSlug || '').toLowerCase();
  const full = `${cleanTitle}\n${cleanCorpus}`;
  if (key.includes('ai-machine-learning') || key.includes('ai / machine learning') || key === 'machine-learning') {
    return !/(?:^|[^\p{L}\p{N}])(?:machine\s+learning|deep\s+learning|artificial\s+intelligence|trí\s+tuệ\s+nhân\s+tạo|ai\/ml|generative\s+ai|ai\s+engineer|llm|nlp)(?:$|[^\p{L}\p{N}])/iu.test(full);
  }
  if (key.includes('talent-acquisition') || key.includes('tuyển dụng (talent acquisition)')) {
    return !/(?:nhân\s+viên\s+tuyển\s+dụng|chuyên\s+viên\s+tuyển\s+dụng|talent\s+acquisition|recruiter|headhunter|tuyển\s+dụng\s+nhân\s+sự)/iu.test(full);
  }
  if (key.includes('vas / ifrs') || key.includes('accounting-vas-ifrs') || key.includes('ke-toan-vas')) {
    return !/(?:^|[^\p{L}\p{N}])(?:vas|ifrs|chuẩn\s+mực\s+kế\s+toán)(?:$|[^\p{L}\p{N}])/iu.test(full);
  }
  return false;
}

function cleanJobRecord(job) {
  const originalTitle = String(job.original_title || '').trim();
  const cleanTitleForSkills = originalTitle
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/^.*?\btuyển\s+dụng\b\s*/i, '')
    .trim();

  const cleanDesc = stripBoilerplate(job.original_description, originalTitle);
  const cleanReq = stripBoilerplate(job.requirements_text, originalTitle);
  const cleanBen = stripBoilerplate(job.benefits_text, originalTitle);

  const realText = `${cleanDesc}\n${cleanReq}\n${cleanBen}`.trim();
  const fullExtractCorpus = `${cleanTitleForSkills}\n${realText}`.trim();

  // 1. Seniority (strictly from title/requirements; never default to MIDDLE or forced FRESHER)
  const titleSen = detectSeniorityStrict(cleanTitleForSkills);
  const reqSen = detectSeniorityStrict(cleanReq);
  let seniority = 'UNSPECIFIED';
  if (titleSen !== 'UNSPECIFIED') {
    seniority = titleSen;
  } else if (reqSen !== 'UNSPECIFIED') {
    seniority = reqSen;
  } else if (
    job.source_code === 'VIETNAMWORKS' &&
    job.seniority_level &&
    job.seniority_level !== 'UNSPECIFIED' &&
    job.seniority_level !== 'MIDDLE'
  ) {
    // Preserve explicit VietnamWorks API jobLevel (e.g. MANAGER / DIRECTOR / INTERN / FRESHER)
    seniority = job.seniority_level;
  }

  // 2. Experience years (strictly from real text or VietnamWorks positive API value; else null)
  const expFromText = extractExpYearsStrict(`${cleanTitleForSkills}\n${cleanDesc}\n${cleanReq}`);
  let experienceYears = null;
  if (expFromText !== null) {
    experienceYears = expFromText;
  } else if (
    job.source_code === 'VIETNAMWORKS' &&
    typeof job.experience_min_years === 'number' &&
    job.experience_min_years > 0
  ) {
    experienceYears = job.experience_min_years;
  }

  // 3. Education (strictly from real text; else UNSPECIFIED)
  const educationLevel = extractEducationStrict(realText);

  // 4. Work mode (strictly from location_raw + clean title/body; else UNSPECIFIED)
  // Note: Upzi listing originally encoded "(On-site)" / "(Hybrid)" / "(Remote)" inside description or location_raw
  const hadExplicitOnsiteInRaw =
    /\(on-site\)/i.test(`${job.location_raw || ''} ${job.original_description || ''}`);
  const extractedWorkMode = extractWorkModeStrict(
    `${job.location_raw || ''}\n${cleanTitleForSkills}\n${realText}`
  );
  const workMode =
    extractedWorkMode !== 'UNSPECIFIED'
      ? extractedWorkMode
      : hadExplicitOnsiteInRaw
      ? 'ONSITE'
      : 'UNSPECIFIED';

  // 5. Employment type (strictly from title/body; else UNSPECIFIED)
  const employmentType = extractEmploymentTypeStrict(
    `${originalTitle}\n${cleanDesc}\n${cleanReq}`
  );

  // 6. Skills (zero false positives!)
  const skillMap = new Map();
  // First: strictly extract canonical skills from cleanTitleForSkills + realText
  for (const sk of SKILL_REGEXES) {
    if (sk.regexes.some((rx) => rx.test(fullExtractCorpus))) {
      if (!isFalsePositiveSkill(sk.canonicalName, realText, cleanTitleForSkills)) {
        skillMap.set(sk.id, {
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
  // Second: preserve verified VietnamWorks API skill tags (filtering false positives)
  if (job.source_code === 'VIETNAMWORKS' && Array.isArray(job.skills)) {
    for (const sk of job.skills) {
      if (!sk || !sk.canonicalName) continue;
      if (isFalsePositiveSkill(`${sk.canonicalName} ${sk.slug || ''}`, realText, cleanTitleForSkills)) {
        continue;
      }
      if (!skillMap.has(sk.skillId)) {
        skillMap.set(sk.skillId, {
          skillId: sk.skillId,
          canonicalName: sk.canonicalName,
          slug: sk.slug,
          category: sk.category || 'TECHNICAL',
          rawInput: sk.rawInput || sk.canonicalName,
          isCanonicalMatch: Boolean(sk.isCanonicalMatch),
        });
      }
    }
  }

  const cleanedSkills = Array.from(skillMap.values()).slice(0, 12);

  // Recompute content_hash if description/requirements changed
  const descChanged =
    cleanDesc !== (job.original_description || '') ||
    (cleanReq || null) !== (job.requirements_text || null);
  const contentHash = descChanged
    ? crypto
        .createHash('sha256')
        .update(`${originalTitle}|${cleanDesc}|${cleanReq}`)
        .digest('hex')
    : job.content_hash;

  const updated = {
    ...job,
    original_description: cleanDesc,
    requirements_text: cleanReq || null,
    benefits_text: cleanBen || null,
    seniority_level: seniority,
    experience_min_years: experienceYears,
    education_level: educationLevel,
    work_mode: workMode,
    employment_type: employmentType,
    skills: cleanedSkills,
    content_hash: contentHash,
  };

  const changed =
    updated.original_description !== job.original_description ||
    updated.requirements_text !== job.requirements_text ||
    updated.seniority_level !== job.seniority_level ||
    updated.experience_min_years !== job.experience_min_years ||
    updated.education_level !== job.education_level ||
    updated.work_mode !== job.work_mode ||
    updated.employment_type !== job.employment_type ||
    JSON.stringify(updated.skills) !== JSON.stringify(job.skills);

  return { updated, changed };
}

async function fetchAllActiveJobsFromSupabase() {
  const all = [];
  const PAGE_SIZE = 500;
  let offset = 0;
  while (true) {
    let rows = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data, error } = await supabase
        .from('market_jobs_store')
        .select('payload')
        .eq('status', 'ACTIVE')
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      if (!error && Array.isArray(data)) {
        rows = data;
        break;
      }
      console.warn(`  Retry ${attempt} at offset ${offset}:`, error?.message);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
    if (!rows || rows.length === 0) break;
    for (const r of rows) {
      if (r.payload && typeof r.payload === 'object') {
        all.push(r.payload);
      }
    }
    offset += rows.length;
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

async function main() {
  console.log('1. Fetching all active jobs from Supabase Cloud...');
  const allJobs = await fetchAllActiveJobsFromSupabase();
  console.log(`   Fetched ${allJobs.length} active jobs.`);

  const cleanedJobs = [];
  const changedJobs = [];
  const stats = {
    boilerplateStripped: 0,
    seniorityUnspecified: 0,
    expNull: 0,
    eduUnspecified: 0,
    workModeUnspecified: 0,
    empTypeUnspecified: 0,
    aiFalsePositivesRemoved: 0,
    taFalsePositivesRemoved: 0,
  };

  const nowIso = new Date().toISOString();

  for (const job of allJobs) {
    const hadAi = (job.skills || []).some((s) =>
      String(s.canonicalName || '').toLowerCase().includes('ai / machine learning')
    );
    const hadTa = (job.skills || []).some((s) =>
      String(s.canonicalName || '').toLowerCase().includes('talent acquisition')
    );

    const { updated, changed } = cleanJobRecord(job);
    if (updated.original_description !== job.original_description) stats.boilerplateStripped++;
    if (updated.seniority_level === 'UNSPECIFIED') stats.seniorityUnspecified++;
    if (updated.experience_min_years === null) stats.expNull++;
    if (updated.education_level === 'UNSPECIFIED') stats.eduUnspecified++;
    if (updated.work_mode === 'UNSPECIFIED') stats.workModeUnspecified++;
    if (updated.employment_type === 'UNSPECIFIED') stats.empTypeUnspecified++;

    const stillHasAi = updated.skills.some((s) =>
      String(s.canonicalName || '').toLowerCase().includes('ai / machine learning')
    );
    const stillHasTa = updated.skills.some((s) =>
      String(s.canonicalName || '').toLowerCase().includes('talent acquisition')
    );
    if (hadAi && !stillHasAi) stats.aiFalsePositivesRemoved++;
    if (hadTa && !stillHasTa) stats.taFalsePositivesRemoved++;

    if (changed) {
      updated.updated_at = nowIso;
      changedJobs.push(updated);
    }
    cleanedJobs.push(updated);
  }

  console.log(`2. Cleaned ${cleanedJobs.length} jobs (${changedJobs.length} modified). Stats:`, stats);

  // Batch upsert modified jobs back to Supabase via SECURITY DEFINER RPC
  console.log('3. Upserting cleaned jobs back to Supabase Cloud via upsert_market_jobs_batch RPC...');
  const BATCH_SIZE = 150;
  let upserted = 0;
  for (let i = 0; i < changedJobs.length; i += BATCH_SIZE) {
    const chunk = changedJobs.slice(i, i + BATCH_SIZE);

    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data, error } = await supabase.rpc('upsert_market_jobs_batch', {
        p_jobs: chunk,
        p_sync_summary: { forceUpdatePayload: true },
      });
      if (!error && data?.success) {
        upserted += Number(data.processed) || chunk.length;
        break;
      }
      console.warn(`  Upsert retry ${attempt} at batch ${i}:`, error?.message || data);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
    if ((i / BATCH_SIZE) % 15 === 0 || i + BATCH_SIZE >= changedJobs.length) {
      console.log(`   Progress: ${upserted}/${changedJobs.length} rows updated`);
    }
  }

  // Save refreshed local `.data/jobintel-store.json` and `.data/jobintel-store.json.gz`
  console.log('4. Rebuilding local .data/jobintel-store.json & .data/jobintel-store.json.gz...');
  const dataDir = path.resolve(process.cwd(), '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const storePath = path.join(dataDir, 'jobintel-store.json');
  const gzPath = path.join(dataDir, 'jobintel-store.json.gz');
  const analysesPath = path.join(dataDir, 'jobintel-jd-analyses.json');

  let existingBatches = [];
  let existingHistory = [];
  if (fs.existsSync(storePath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(storePath, 'utf-8'));
      existingBatches = Array.isArray(prev.batches) ? prev.batches : [];
      existingHistory = Array.isArray(prev.history) ? prev.history : [];
    } catch {
      // ignore
    }
  }

  const statePayload = {
    jobs: cleanedJobs,
    batches: existingBatches,
    history: existingHistory,
    lastUpdatedAt: nowIso,
  };
  const serialized = JSON.stringify(statePayload);
  fs.writeFileSync(storePath, serialized, 'utf-8');
  const gz = zlib.gzipSync(Buffer.from(serialized, 'utf-8'), { level: 9 });
  fs.writeFileSync(gzPath, gz);

  // Clear stale JD analyses cache so every job re-analyzes with the zero-hallucination engine
  if (fs.existsSync(analysesPath)) {
    fs.unlinkSync(analysesPath);
  }

  console.log(`Done! Updated ${upserted} jobs in Supabase; gzipped snapshot = ${(gz.length / 1024 / 1024).toFixed(2)} MB.`);
}

main().catch((err) => {
  console.error('Fatal cleanup error:', err);
  process.exit(1);
});
