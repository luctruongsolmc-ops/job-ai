// ============================================================================
// MODULE 9 — AI CAREER COPILOT (DEEP QUESTION DECOMPOSITION & RAG ENGINE)
// Capabilities:
// 1. Deep Question Decomposition: Extracts multi-dimensional entities from any
//    Vietnamese/English query (Intent, Roles, Multiple Skills, Provinces,
//    Industries, Seniority, Work Mode, Salary Threshold, Target Company, Question Angle).
// 2. Labor Market Trends & Salary Reports: Queries real-time computeMarketAnalytics()
//    with exact extracted filters (industries, provinces, seniority, P25/Median/P75).
// 3. Intelligent Job Search & Recommendations: Searches database via searchAndFilterJobs()
//    and ranks jobs against the user's confirmed Career Profile using MatchingEngine (0-100).
// 4. Deep CV / Career Profile Analysis & Skill Gap Advisory: Evaluates user's profile
//    or inline pasted CV text, identifies strengths, market gaps, and concrete actions.
// ============================================================================

import { z } from 'zod';
import { computeMarketAnalytics } from '@/modules/market/market-analytics';
import {
  searchAndFilterJobs,
  getJobDetailById,
} from '@/modules/jobs/job-service';
import {
  loadCareerStore,
  parseResumeTextToStructuredDraft,
} from '@/modules/career/career-service';
import { calculateExplainableJobMatch } from '@/modules/matching/matching-engine';
import { formatSalaryRange } from '@/lib/utils/formatters';
import { sanitizeUntrustedInput } from '@/lib/security/rate-limiter';
import { getServerConfig } from '@/lib/config/env';
import { VIETNAM_PROVINCES } from '@/modules/ingestion/location-normalizer';
import { CANONICAL_SKILLS_DICTIONARY } from '@/modules/skills/skill-normalizer';
import { SEED_INDUSTRIES } from '@/modules/ingestion/seed-data';

export const CopilotChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập câu hỏi cho AI Career Copilot.')
    .max(4000, 'Tin nhắn không vượt quá 4.000 ký tự.'),
  customCvText: z.string().trim().max(12000).optional(),
  targetJobId: z.string().trim().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

export type CopilotChatRequest = z.infer<typeof CopilotChatRequestSchema>;

export type CopilotIntent =
  | 'MARKET_REPORT'
  | 'JOB_SEARCH'
  | 'CV_ANALYSIS'
  | 'SALARY_INSIGHT'
  | 'SKILL_GAP_ROADMAP'
  | 'GENERAL_CAREER_COACHING'
  | 'COMPREHENSIVE_ADVISORY';

export interface QuestionAnalysisTrace {
  primaryIntent: CopilotIntent;
  secondaryIntents: CopilotIntent[];
  detectedRoles: string[];
  detectedSkills: Array<{ slug: string; canonicalName: string }>;
  detectedProvince: { code: string; name: string } | null;
  detectedIndustry: { slug: string; nameVi: string } | null;
  detectedSeniority: string | null;
  detectedWorkMode: 'ONSITE' | 'HYBRID' | 'REMOTE' | null;
  salaryMinMillion: number;
  understoodSummaryVi: string;
}

export interface CopilotMatchedJobCard {
  id: string;
  title: string;
  companyName: string;
  provinceName: string;
  workMode: string;
  salaryDisplay: string;
  sourceName: string;
  originalUrl: string | null;
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface CopilotMarketSnapshotCard {
  totalActiveJobs: number;
  realVerifiedCount: number;
  sampleDataCount: number;
  totalCompaniesHiring: number;
  salaryStatus: 'AVAILABLE' | 'INSUFFICIENT_DATA';
  salarySampleSize: number;
  medianSalaryMillionVnd: number | null;
  p25SalaryMillionVnd: number | null;
  p75SalaryMillionVnd: number | null;
  topSkills: Array<{ name: string; count: number; sharePercent: number }>;
  topIndustries: Array<{ nameVi: string; count: number; sharePercent: number }>;
  topLocations: Array<{
    provinceName: string;
    jobCount: number;
    sharePercent: number;
  }>;
}

export interface CopilotCvAnalysisCard {
  candidateName: string;
  headline: string;
  seniority: string;
  experienceYears: number;
  education: string;
  confirmedSkillCount: number;
  topStrengths: Array<{ name: string; level: number }>;
  marketDemandGaps: Array<{
    skillName: string;
    marketJobCount: number;
    marketSharePercent: number;
    recommendation: string;
  }>;
  overallReadinessNote: string;
}

export interface CopilotChatResponse {
  intent: CopilotIntent;
  aiEngine?: 'GEMINI_LIVE' | 'OPENAI_LIVE' | 'DETERMINISTIC_RAG';
  questionAnalysis: QuestionAnalysisTrace;
  answerMarkdown: string;
  dataProvenanceNote: string;
  marketSnapshot: CopilotMarketSnapshotCard | null;
  recommendedJobs: CopilotMatchedJobCard[];
  cvAnalysis: CopilotCvAnalysisCard | null;
  followUpSuggestions: string[];
  generatedAt: string;
}

export function classifyCopilotIntent(
  rawMessage: string,
  hasCustomCvText: boolean
): CopilotIntent {
  const lower = rawMessage.toLowerCase();

  if (
    hasCustomCvText ||
    /(?:^|[^\p{L}\p{N}])(?:cv|resume|hồ sơ|đánh giá hồ sơ|phân tích cv|review cv|năng lực của tôi|điểm mạnh|điểm yếu)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'CV_ANALYSIS';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:thiếu kỹ năng|khoảng cách kỹ năng|skill gap|lộ trình|roadmap|học gì|nâng cấp kỹ năng|chuyển ngành)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'SKILL_GAP_ROADMAP';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:tìm việc|tìm cho tôi|gợi ý việc|việc làm phù hợp|vị trí nào|đang tuyển|recommend)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'JOB_SEARCH';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:lương|mức lương|thu nhập|salary|compensation|gross|net|đãi ngộ|bao nhiêu tiền)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'SALARY_INSIGHT';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:báo cáo|xu hướng|thị trường|market|overview|thống kê|ngành nào|kỹ năng nào hot|nhu cầu)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'MARKET_REPORT';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:tuyển dụng|công việc|job)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'JOB_SEARCH';
  }

  if (
    /(?:^|[^\p{L}\p{N}])(?:xin chào|chào bạn|chào|hello|hi|phỏng vấn|interview|cover letter|thư xin việc|email ứng tuyển|đàm phán|deal lương|cách viết|giải thích|là gì|so sánh|tư vấn|góp ý|mẹo|tips|làm sao|như thế nào|viết giúp|giúp tôi)(?:$|[^\p{L}\p{N}])/iu.test(
      lower
    )
  ) {
    return 'GENERAL_CAREER_COACHING';
  }

  return 'COMPREHENSIVE_ADVISORY';
}

/**
 * Deep Question Analyzer: Decomposes natural language prompt into structured
 * filters, intents, and human-readable reasoning trace.
 */
export function analyzeUserQuestionDeeply(
  message: string,
  hasCustomCvText: boolean
): QuestionAnalysisTrace {
  const lower = message.toLowerCase();
  const primaryIntent = classifyCopilotIntent(message, hasCustomCvText);

  const secondaryIntents: CopilotIntent[] = [];
  if (
    primaryIntent !== 'SALARY_INSIGHT' &&
    /lương|thu nhập|salary|đãi ngộ/i.test(lower)
  ) {
    secondaryIntents.push('SALARY_INSIGHT');
  }
  if (
    primaryIntent !== 'JOB_SEARCH' &&
    /tìm việc|gợi ý việc|việc làm|vị trí|tuyển/i.test(lower)
  ) {
    secondaryIntents.push('JOB_SEARCH');
  }
  if (
    primaryIntent !== 'CV_ANALYSIS' &&
    /cv|hồ sơ|kỹ năng của tôi|phù hợp với tôi/i.test(lower)
  ) {
    secondaryIntents.push('CV_ANALYSIS');
  }
  if (
    primaryIntent !== 'MARKET_REPORT' &&
    /xu hướng|thị trường|báo cáo|thống kê|nhu cầu/i.test(lower)
  ) {
    secondaryIntents.push('MARKET_REPORT');
  }

  // 1. Detect Province / Location
  let detectedProvince: { code: string; name: string } | null = null;
  if (/remote|từ xa|wfh/i.test(lower)) {
    detectedProvince = { code: 'REMOTE', name: 'Làm việc từ xa (Remote)' };
  } else {
    for (const prov of VIETNAM_PROVINCES) {
      if (prov.patterns.some((p) => p.test(message))) {
        detectedProvince = { code: prov.code, name: prov.name };
        break;
      }
    }
  }

  // 2. Detect All Mentioned Canonical Skills
  const detectedSkills: Array<{ slug: string; canonicalName: string }> = [];
  for (const sk of CANONICAL_SKILLS_DICTIONARY) {
    const terms = [sk.canonicalName, ...sk.aliases];
    if (
      terms.some((term) => {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(
          `(?:^|[^a-zA-Z0-9])${escaped}(?:$|[^a-zA-Z0-9])`,
          'i'
        ).test(lower);
      })
    ) {
      detectedSkills.push({
        slug: sk.slug,
        canonicalName: sk.canonicalName,
      });
    }
  }

  // 3. Detect Industry across all 10 classifications
  let detectedIndustry: { slug: string; nameVi: string } | null = null;
  const pickInd = (slug: string) => {
    const found = SEED_INDUSTRIES.find((i) => i.slug === slug);
    return found ? { slug: found.slug, nameVi: found.nameVi } : null;
  };
  if (/kế toán|kiểm toán|thuế|giá thành|accountant|audit/i.test(lower)) {
    detectedIndustry = pickInd('accounting-auditing');
  } else if (/kinh doanh|bán hàng|\bsales\b|phát triển thị trường|tư vấn bán hàng/i.test(lower)) {
    detectedIndustry = pickInd('sales-business');
  } else if (/ngân hàng|tài chính|bank|finance|đầu tư|chứng khoán|tín dụng/i.test(lower)) {
    detectedIndustry = pickInd('banking-finance');
  } else if (/marketing|thương mại điện tử|e-commerce|truyền thông|quảng cáo|seo/i.test(lower)) {
    detectedIndustry = pickInd('marketing-ecommerce');
  } else if (/sản xuất|logistics|chuỗi cung ứng|supply chain|nhà máy|xuất nhập khẩu|kho vận|mua hàng/i.test(lower)) {
    detectedIndustry = pickInd('manufacturing-logistics');
  } else if (/nhân sự|tuyển dụng|hành chính|\bhr\b|pháp chế|luật/i.test(lower)) {
    detectedIndustry = pickInd('hr-admin-legal');
  } else if (/xây dựng|kiến trúc|bất động sản|công trình/i.test(lower)) {
    detectedIndustry = pickInd('construction-real-estate');
  } else if (/chăm sóc khách hàng|dịch vụ khách hàng|cskh|vận hành/i.test(lower)) {
    detectedIndustry = pickInd('customer-service-operations');
  } else if (/giáo dục|đào tạo|giáo viên|y tế|dược|bác sĩ/i.test(lower)) {
    detectedIndustry = pickInd('education-healthcare');
  } else if (/công nghệ thông tin|\bit\b|phần mềm|software|lập trình|data|ai\b/i.test(lower)) {
    detectedIndustry = pickInd('information-technology');
  }

  // 4. Detect Seniority
  let detectedSeniority: string | null = null;
  if (/\b(?:intern|thực tập sinh|thực tập)\b/i.test(lower)) {
    detectedSeniority = 'INTERN';
  } else if (/\b(?:fresher|mới ra trường|mới tốt nghiệp|entry)\b/i.test(lower)) {
    detectedSeniority = 'FRESHER';
  } else if (/\bjunior\b/i.test(lower)) {
    detectedSeniority = 'JUNIOR';
  } else if (/\b(?:middle|mid-level)\b/i.test(lower)) {
    detectedSeniority = 'MIDDLE';
  } else if (/\bsenior\b/i.test(lower)) {
    detectedSeniority = 'SENIOR';
  } else if (/\b(?:lead|tech lead|team lead|trưởng nhóm|architect)\b/i.test(lower)) {
    detectedSeniority = 'LEAD';
  } else if (/\b(?:manager|trưởng phòng|quản lý|head)\b/i.test(lower)) {
    detectedSeniority = 'MANAGER';
  }

  // 5. Detect Work Mode
  let detectedWorkMode: 'ONSITE' | 'HYBRID' | 'REMOTE' | null = null;
  if (/hybrid|linh hoạt/i.test(lower)) {
    detectedWorkMode = 'HYBRID';
  } else if (/remote|từ xa|wfh/i.test(lower)) {
    detectedWorkMode = 'REMOTE';
  } else if (/onsite|tại văn phòng/i.test(lower)) {
    detectedWorkMode = 'ONSITE';
  }

  // 6. Detect Salary Threshold
  let salaryMinMillion = 0;
  const salMatch = lower.match(
    /(?:từ|trên|lương|>=?)\s*(\d{2,3})\s*(?:triệu|tr|m\b)/i
  );
  if (salMatch?.[1]) {
    salaryMinMillion = Number(salMatch[1]);
  }

  // 7. Detect Roles / Job Titles
  const rolePatterns = [
    'backend',
    'frontend',
    'full-stack',
    'fullstack',
    'data analyst',
    'data engineer',
    'data scientist',
    'ai engineer',
    'devops',
    'kế toán',
    'accountant',
    'kiểm toán',
    'marketing',
    'sales',
    'kinh doanh',
    'logistics',
    'supply chain',
    'mua hàng',
    'procurement',
    'business analyst',
    'project manager',
    'product manager',
    'product owner',
    'scrum master',
    'management trainee',
    'qa',
    'tester',
    'hr',
    'nhân sự',
  ];
  const detectedRoles = rolePatterns.filter((rk) => lower.includes(rk));

  // Build transparent Vietnamese summary of how the question was analyzed
  const summaryParts: string[] = [];
  const intentLabelMap: Record<CopilotIntent, string> = {
    MARKET_REPORT: 'Phân tích báo cáo xu hướng thị trường',
    JOB_SEARCH: 'Tìm kiếm & chấm điểm việc làm phù hợp',
    CV_ANALYSIS: 'Đánh giá chuyên sâu CV & Hồ sơ năng lực',
    SALARY_INSIGHT: 'Phân tích dải lương & đãi ngộ thị trường',
    SKILL_GAP_ROADMAP: 'Đối chiếu khoảng cách kỹ năng & lộ trình nâng cấp',
    GENERAL_CAREER_COACHING: 'Tư vấn nghề nghiệp, phỏng vấn & hỏi đáp AI',
    COMPREHENSIVE_ADVISORY: 'Tư vấn tổng hợp Thị trường • Việc làm • Hồ sơ CV',
  };
  summaryParts.push(`Mục tiêu: ${intentLabelMap[primaryIntent]}`);

  if (detectedRoles.length > 0) {
    summaryParts.push(`Vị trí: ${detectedRoles.join(', ')}`);
  }
  if (detectedSkills.length > 0) {
    summaryParts.push(
      `Kỹ năng: ${detectedSkills.map((s) => s.canonicalName).join(', ')}`
    );
  }
  if (detectedProvince) {
    summaryParts.push(`Khu vực: ${detectedProvince.name}`);
  }
  if (detectedIndustry) {
    summaryParts.push(`Ngành: ${detectedIndustry.nameVi}`);
  }
  if (detectedSeniority) {
    summaryParts.push(`Cấp bậc: ${detectedSeniority}`);
  }
  if (salaryMinMillion > 0) {
    summaryParts.push(`Lương tối thiểu: >= ${salaryMinMillion} triệu VNĐ`);
  }

  return {
    primaryIntent,
    secondaryIntents,
    detectedRoles,
    detectedSkills,
    detectedProvince,
    detectedIndustry,
    detectedSeniority,
    detectedWorkMode,
    salaryMinMillion,
    understoodSummaryVi: summaryParts.join(' • '),
  };
}

export async function generateCopilotResponse(
  rawRequest: CopilotChatRequest
): Promise<CopilotChatResponse> {
  const req = CopilotChatRequestSchema.parse(rawRequest);
  const cleanMessage = sanitizeUntrustedInput(req.message);
  const hasCustomCv = Boolean(
    req.customCvText && req.customCvText.trim().length > 10
  );

  // Step 1: Deep Question Analysis
  const questionAnalysis = analyzeUserQuestionDeeply(cleanMessage, hasCustomCv);
  const intent = questionAnalysis.primaryIntent;

  // Step 2: Query Market Analytics with extracted context filters (fallback to global if filter slice is empty)
  let market = computeMarketAnalytics({
    province: questionAnalysis.detectedProvince?.code || '',
    industry: questionAnalysis.detectedIndustry?.slug || '',
    seniority: questionAnalysis.detectedSeniority || '',
  });

  if (market.kpis.totalActiveJobs === 0) {
    market = computeMarketAnalytics({});
  }

  const careerStore = loadCareerStore();

  // If user pasted custom CV text right in chat, parse it dynamically
  const activeDraft =
    req.customCvText && req.customCvText.trim().length > 15
      ? parseResumeTextToStructuredDraft(req.customCvText)
      : null;

  const effectiveSkills = activeDraft
    ? activeDraft.extractedSkills
    : careerStore.skills;
  const effectiveName =
    activeDraft?.fullName || careerStore.profile.full_name || 'Ứng viên';
  const effectiveSeniority =
    activeDraft?.detectedSeniority || careerStore.profile.current_seniority;
  const effectiveExpYears =
    activeDraft?.estimatedExperienceYears ??
    careerStore.profile.total_experience_years;
  const effectiveEducation =
    activeDraft?.highestEducation || careerStore.profile.highest_education;
  const effectiveTargetRole =
    activeDraft?.targetRole ||
    careerStore.profile.target_role ||
    'Chuyên viên / Kỹ sư';

  // Step 3: Build Market Snapshot Card
  const marketSnapshot: CopilotMarketSnapshotCard = {
    totalActiveJobs: market.kpis.totalActiveJobs,
    realVerifiedCount: market.dataFreshness.realVerifiedCount,
    sampleDataCount: market.dataFreshness.sampleDataCount,
    totalCompaniesHiring: market.kpis.totalCompaniesHiring,
    salaryStatus: market.kpis.salary.status,
    salarySampleSize: market.kpis.salary.sampleSize,
    medianSalaryMillionVnd: market.kpis.salary.medianSalaryMillionVnd,
    p25SalaryMillionVnd: market.kpis.salary.p25SalaryMillionVnd,
    p75SalaryMillionVnd: market.kpis.salary.p75SalaryMillionVnd,
    topSkills: market.kpis.mostDemandedSkills.slice(0, 6).map((s) => ({
      name: s.name,
      count: s.count,
      sharePercent: s.sharePercent,
    })),
    topIndustries: market.kpis.mostActiveIndustries.slice(0, 4).map((i) => ({
      nameVi: i.nameVi,
      count: i.count,
      sharePercent: i.sharePercent,
    })),
    topLocations: market.charts.locationDistribution.slice(0, 5).map((l) => ({
      provinceName: l.provinceName,
      jobCount: l.jobCount,
      sharePercent: l.sharePercent,
    })),
  };

  // Step 4: Build CV & Career Profile Analysis Card against Market Demand
  const userSkillIdSet = new Set(effectiveSkills.map((s) => s.skillId));
  const marketDemandGaps = market.charts.topRequiredSkills
    .filter((msk) => !userSkillIdSet.has(msk.skillId))
    .slice(0, 5)
    .map((msk) => ({
      skillName: msk.name,
      marketJobCount: msk.jobCount,
      marketSharePercent: msk.demandPercent,
      recommendation: `Kỹ năng ${msk.name} xuất hiện trong ${msk.jobCount} tin tuyển dụng (${msk.demandPercent}% thị phần). Nâng cấp lên Lv.3/5 sẽ tăng mạnh điểm Matching.`,
    }));

  const sortedUserSkills = [...effectiveSkills].sort(
    (a, b) => b.proficiencyLevel - a.proficiencyLevel
  );

  const cvAnalysis: CopilotCvAnalysisCard = {
    candidateName: effectiveName,
    headline:
      careerStore.profile.headline ||
      `${effectiveTargetRole} (${effectiveSeniority})`,
    seniority: effectiveSeniority,
    experienceYears: effectiveExpYears,
    education: effectiveEducation,
    confirmedSkillCount: effectiveSkills.length,
    topStrengths: sortedUserSkills.slice(0, 6).map((s) => ({
      name: s.canonicalName,
      level: s.proficiencyLevel,
    })),
    marketDemandGaps,
    overallReadinessNote:
      effectiveSkills.length >= 5
        ? `Hồ sơ của ${effectiveName} đã có ${effectiveSkills.length} kỹ năng chuẩn hóa và ${effectiveExpYears} năm kinh nghiệm ở cấp bậc ${effectiveSeniority}.`
        : `Hồ sơ hiện có ${effectiveSkills.length} kỹ năng. Bạn nên cập nhật thêm kỹ năng hoặc dán toàn bộ CV để Copilot bóc tách sâu hơn.`,
  };

  // Step 5: Multi-stage Job Search & Explainable Matching Ranking
  const primaryRoleKeyword = questionAnalysis.detectedRoles[0] || '';
  const primarySkillSlug = questionAnalysis.detectedSkills[0]?.slug || '';

  let candidateJobs = searchAndFilterJobs({
    q: primaryRoleKeyword,
    province: questionAnalysis.detectedProvince?.code || '',
    industry: questionAnalysis.detectedIndustry?.slug || '',
    seniority: questionAnalysis.detectedSeniority || '',
    workMode: questionAnalysis.detectedWorkMode || '',
    skill: primarySkillSlug,
    salaryMinMillion: questionAnalysis.salaryMinMillion || 0,
    limit: 24,
  }).items;

  // Progressive relaxation if strict multi-filter yields 0 results
  if (candidateJobs.length === 0 && (primaryRoleKeyword || primarySkillSlug)) {
    candidateJobs = searchAndFilterJobs({
      q: primaryRoleKeyword,
      skill: primarySkillSlug,
      limit: 24,
    }).items;
  }

  if (candidateJobs.length === 0) {
    candidateJobs = searchAndFilterJobs({ limit: 24 }).items;
  }

  if (req.targetJobId) {
    const specific = getJobDetailById(req.targetJobId);
    if (specific && !candidateJobs.some((j) => j.id === specific.id)) {
      candidateJobs = [specific, ...candidateJobs];
    }
  }

  const scoredJobs: CopilotMatchedJobCard[] = candidateJobs
    .map((job) => {
      const matchReport = calculateExplainableJobMatch({
        profile: {
          ...careerStore.profile,
          current_seniority: effectiveSeniority,
          total_experience_years: effectiveExpYears,
          highest_education: effectiveEducation,
        },
        userSkills: effectiveSkills,
        job,
      });

      // Bonus relevance if job title/skills match explicitly requested roles/skills in prompt
      let promptBoost = 0;
      if (
        primaryRoleKeyword &&
        job.normalized_title.toLowerCase().includes(primaryRoleKeyword)
      ) {
        promptBoost += 8;
      }
      for (const dSk of questionAnalysis.detectedSkills) {
        if (job.skills.some((s) => s.slug === dSk.slug)) {
          promptBoost += 5;
        }
      }

      return {
        id: job.id,
        title: job.normalized_title,
        companyName: job.company_name,
        provinceName: job.province_name,
        workMode: job.work_mode,
        salaryDisplay: formatSalaryRange({
          isDisclosed: job.is_salary_disclosed,
          salaryMin: job.salary_min,
          salaryMax: job.salary_max,
          currency: job.currency,
          salaryType: job.salary_type,
        }),
        sourceName: job.source_name,
        originalUrl: job.original_url,
        matchScore: matchReport.overall_score,
        _rankKey: matchReport.overall_score + promptBoost,
        matchedSkills: matchReport.matched_skills
          .slice(0, 5)
          .map((s) => s.canonicalName),
        missingSkills: matchReport.missing_skills
          .slice(0, 4)
          .map((s) => s.canonicalName),
      };
    })
    .sort(
      (a, b) => b.matchScore - a.matchScore || b._rankKey - a._rankKey
    )
    .slice(0, 5)
    .map(({ _rankKey: _, ...card }) => card);

  // Step 6: Compose Tailored, Data-Grounded Answer based on Question Analysis
  const salarySummaryLine =
    marketSnapshot.salaryStatus === 'AVAILABLE'
      ? `**${marketSnapshot.medianSalaryMillionVnd} triệu VNĐ/tháng** (Phân vị P25–P75: **${marketSnapshot.p25SalaryMillionVnd}M – ${marketSnapshot.p75SalaryMillionVnd}M VNĐ/tháng**, cỡ mẫu **n = ${marketSnapshot.salarySampleSize}** tin có công bố lương)`
      : `**Insufficient Data (Cỡ mẫu n = ${marketSnapshot.salarySampleSize}/5)** — Ẩn trung vị để bảo đảm độ tin cậy thống kê`;

  const topSkillsLine = marketSnapshot.topSkills
    .map((s) => `**${s.name}** (${s.count} tin • ${s.sharePercent}%)`)
    .join(', ');

  const topIndustriesLine = marketSnapshot.topIndustries
    .map((i) => `**${i.nameVi}** (${i.count} tin • ${i.sharePercent}%)`)
    .join(', ');

  const topLocationsLine = marketSnapshot.topLocations
    .map((l) => `**${l.provinceName}** (${l.jobCount} tin • ${l.sharePercent}%)`)
    .join(', ');

  const scopeLabel = [
    questionAnalysis.detectedIndustry?.nameVi,
    questionAnalysis.detectedProvince?.name,
    questionAnalysis.detectedSeniority,
  ]
    .filter(Boolean)
    .join(' • ');

  let answerMarkdown = '';

  if (intent === 'SALARY_INSIGHT') {
    const byExpLines = market.charts.salaryDistribution.byExperienceLevel
      .map((row) =>
        row.status === 'AVAILABLE' && row.medianMillionVnd !== null
          ? `- Cấp bậc **${row.seniority}**: Trung vị **${row.medianMillionVnd} triệu VNĐ/tháng** (n = ${row.sampleSize})`
          : `- Cấp bậc **${row.seniority}**: Chưa đủ cỡ mẫu công khai lương (n = ${row.sampleSize})`
      )
      .join('\n');

    answerMarkdown = `### 💰 Phân tích Chuyên sâu Mức lương & Đãi ngộ Thị trường${
      scopeLabel ? ` (${scopeLabel})` : ''
    }
- **Mức lương Trung vị (Median - P50):** ${salarySummaryLine}.
- **Quy mô tập dữ liệu phân tích:** **${marketSnapshot.totalActiveJobs} việc làm** đang tuyển từ **${marketSnapshot.totalCompaniesHiring} doanh nghiệp**.
- **Phân bổ lương theo Cấp bậc Kinh nghiệm (Seniority Benchmark):**
${byExpLines || '- Chưa có phân nhóm cấp bậc.'}
- **Đối chiếu với Hồ sơ của bạn (${effectiveName} — ${effectiveSeniority}, ${effectiveExpYears} năm KN):** Mức lương kỳ vọng trong hồ sơ của bạn là **${
      careerStore.profile.desired_salary_min_vnd
        ? `${Math.round(careerStore.profile.desired_salary_min_vnd / 1_000_000)} triệu VNĐ/tháng`
        : 'Chưa thiết lập'
    }**. Dưới đây là các vị trí có đãi ngộ và điểm Matching tốt nhất với bạn.`;
  } else if (intent === 'MARKET_REPORT') {
    answerMarkdown = `### 📊 Báo cáo Tình báo Thị trường Lao động & Xu hướng Tuyển dụng${
      scopeLabel ? ` (${scopeLabel})` : ''
    }
- **Tổng việc làm đang mở:** **${marketSnapshot.totalActiveJobs} tin tuyển dụng** từ **${marketSnapshot.totalCompaniesHiring} doanh nghiệp** (**${marketSnapshot.realVerifiedCount} tin thực tế từ Live API** & **${marketSnapshot.sampleDataCount} tin mẫu**).
- **Mức lương Trung vị (Median Salary):** ${salarySummaryLine}.
- **Cơ cấu Ngành nghề sôi động nhất:** ${topIndustriesLine || 'Chưa có dữ liệu'}.
- **Phân bổ theo Tỉnh / Thành phố:** ${topLocationsLine || 'Chưa có dữ liệu'}.
- **Top Kỹ năng Chuẩn hóa (Canonical Skills) được yêu cầu nhiều nhất:** ${topSkillsLine || 'Chưa có dữ liệu'}.
- **Nhận định riêng cho bạn (${effectiveName}):** Hồ sơ hiện tại của bạn đã đáp ứng tốt các kỹ năng **${
      cvAnalysis.topStrengths.map((s) => `${s.name} (Lv.${s.level}/5)`).join(', ') ||
      'chưa cập nhật'
    }**.`;
  } else if (intent === 'CV_ANALYSIS' || intent === 'SKILL_GAP_ROADMAP') {
    const gapText =
      cvAnalysis.marketDemandGaps.length > 0
        ? cvAnalysis.marketDemandGaps
            .map(
              (g) =>
                `- **${g.skillName}**: Xuất hiện trong **${g.marketJobCount} tin tuyển dụng** (**${g.marketSharePercent}%** thị trường) — *${g.recommendation}*`
            )
            .join('\n')
        : '- Hồ sơ của bạn đã bao phủ toàn bộ nhóm kỹ năng có nhu cầu cao nhất hiện nay.';

    answerMarkdown = `### 🧠 Phân tích Chuyên sâu CV & Khoảng cách Kỹ năng (${cvAnalysis.candidateName})
1. **Đánh giá Năng lực Hiện tại trong CV:**
   - **Vị trí & Cấp bậc:** ${cvAnalysis.headline} • Kinh nghiệm: **${cvAnalysis.experienceYears} năm** • Học vấn: **${cvAnalysis.education}**.
   - **Điểm mạnh Kỹ năng đã xác nhận (${cvAnalysis.confirmedSkillCount} kỹ năng, thang 1–5):** ${
      cvAnalysis.topStrengths
        .map((s) => `**${s.name}** (Lv.${s.level}/5)`)
        .join(', ') || 'Chưa có kỹ năng được xác nhận'
    }.
2. **Khoảng cách Kỹ năng so với ${marketSnapshot.totalActiveJobs} Tin Tuyển dụng Thực tế (Skill Gaps):**
${gapText}
3. **Khuyến nghị Nâng cấp CV & Ứng tuyển:**
   - ${cvAnalysis.overallReadinessNote}
   - Dưới đây là **${scoredJobs.length} vị trí việc làm** có điểm **Matching Score (0–100)** cao nhất với CV của bạn ngay lúc này.`;
  } else if (intent === 'GENERAL_CAREER_COACHING') {
    const isGreeting =
      /^(?:xin\s*chào|chào(?:\s*bạn|\s*ai|\s*em|\s*anh|\s*chị)?|hello|hi|hey)\b/iu.test(
        cleanMessage
      );
    const isInterview = /phỏng\s*vấn|interview/iu.test(cleanMessage);
    const isCoverLetter = /thư\s*xin\s*việc|cover\s*letter|email\s*ứng\s*tuyển/iu.test(
      cleanMessage
    );
    const isNegotiation = /đàm\s*phán|deal\s*lương/iu.test(cleanMessage);

    if (isGreeting) {
      answerMarkdown = `Xin chào **${effectiveName}**! Tôi là trợ lý AI của **JOBINTEL AI** — kết nối trực tiếp với **${marketSnapshot.totalActiveJobs.toLocaleString('vi-VN')} tin tuyển dụng thực tế** từ TopCV, VietnamWorks, YBOX, JobsGO & Upzi.

Bạn có thể hỏi tôi bất kỳ điều gì như một trợ lý thông minh:
- **Phân tích thị trường & mức lương** theo ngành, tỉnh/thành, cấp bậc
- **Tìm việc phù hợp nhất** với kỹ năng hoặc CV bạn dán vào
- **Luyện phỏng vấn, viết thư xin việc / email ứng tuyển, đàm phán lương**
- **Tư vấn lộ trình nâng cấp kỹ năng** hoặc chuyển ngành dựa trên dữ liệu thực tế

Bạn muốn bắt đầu với câu hỏi nào?`;
    } else if (isInterview) {
      answerMarkdown = `### 🎤 Chiến lược Chuẩn bị Phỏng vấn Chuyên sâu (${effectiveName})
Dựa trên hồ sơ hiện tại (**${cvAnalysis.headline}**, **${effectiveExpYears} năm KN**) và yêu cầu thực tế từ thị trường:

1. **Cấu trúc trả lời theo mô hình STAR (Situation – Task – Action – Result):**
   - Nhấn mạnh con số định lượng ở phần *Result* (ví dụ: giảm thời gian xử lý, tăng hiệu suất, tối ưu chi phí).
2. **Trọng tâm chuyên môn nên chuẩn bị kỹ:**
   - **Điểm mạnh trong hồ sơ:** ${cvAnalysis.topStrengths.map((s) => `**${s.name}**`).join(', ') || 'Chuyên môn cốt lõi theo JD'}.
   - **Câu hỏi dễ bị xoáy vào kỹ năng thị trường chuộng:** ${cvAnalysis.marketDemandGaps.slice(0, 3).map((g) => `**${g.skillName}**`).join(', ') || 'Các tình huống thực chiến & phối hợp liên phòng ban'}.
3. **Câu hỏi ngược lại nhà tuyển dụng để ghi điểm:**
   - *"Trong 90 ngày đầu tiên, kết quả cụ thể nào sẽ chứng minh người đảm nhận vị trí này thành công?"*

Nếu bạn gửi tên vị trí cụ thể hoặc dán JD vào đây, tôi sẽ đóng vai nhà tuyển dụng đặt bộ câu hỏi phỏng vấn sát thực tế + gợi ý cách trả lời chuẩn cho bạn!`;
    } else if (isCoverLetter) {
      const topMatch = scoredJobs[0];
      answerMarkdown = `### ✉️ Khung Email / Thư Ứng tuyển Ấn tượng (${effectiveName})
- **Tiêu đề gợi ý:** \`[Ứng tuyển ${topMatch?.title || cvAnalysis.headline}] - ${effectiveName} - ${effectiveExpYears} năm kinh nghiệm\`
- **Đoạn 1 (Mở đầu trực diện):** Nêu rõ vị trí ứng tuyển và 1 thành tựu nổi bật nhất gắn với **${cvAnalysis.topStrengths.slice(0, 2).map((s) => s.name).join(' & ') || 'chuyên môn của bạn'}**.
- **Đoạn 2 (Giá trị mang lại):** Kết nối kinh nghiệm thực tế của bạn với bài toán của doanh nghiệp, kèm số liệu kết quả cụ thể.
- **Đoạn 3 (Kêu gọi hành động):** Đề xuất lịch trao đổi ngắn 15–20 phút và đính kèm CV.

Bạn hãy cho tôi biết **tên vị trí & công ty mục tiêu**, tôi sẽ viết hoàn chỉnh 100% bức thư/email ứng tuyển cá nhân hóa ngay cho bạn.`;
    } else if (isNegotiation) {
      answerMarkdown = `### 💼 Chiến lược Đàm phán Lương Dựa trên Dữ liệu Thực tế
- **Mức tham chiếu thị trường hiện tại:** ${salarySummaryLine}.
- **Nguyên tắc 3 bước khi deal lương:**
  1. **Neo khoảng lương (Anchor Range):** Đưa ra khoảng lương có cận dưới là mức bạn thực sự hài lòng (dựa trên P50–P75 thị trường thay vì cảm tính).
  2. **Chứng minh ROI:** Gắn mức đề xuất với kỹ năng hiếm bạn sở hữu (**${cvAnalysis.topStrengths.slice(0, 3).map((s) => s.name).join(', ') || 'kinh nghiệm thực chiến'}**).
  3. **Đàm phán tổng đãi ngộ (Total Comp):** Nếu ngân sách lương cứng bị trần, thương lượng thêm thưởng KPI, review lương sau 6 tháng hoặc chế độ Hybrid/Remote.`;
    } else {
      answerMarkdown = `Tôi đã tiếp nhận câu hỏi của bạn (**"${cleanMessage}"**). Dựa trên dữ liệu thị trường thực tế (**${marketSnapshot.totalActiveJobs.toLocaleString('vi-VN')} tin tuyển dụng** từ **${marketSnapshot.totalCompaniesHiring.toLocaleString('vi-VN')} doanh nghiệp**, mức lương trung vị ${salarySummaryLine}):

- **Top kỹ năng đang có nhu cầu cao nhất:** ${topSkillsLine || 'Đang cập nhật'}.
- **Top ngành nghề tuyển dụng mạnh nhất:** ${topIndustriesLine || 'Đang cập nhật'}.

Bạn có thể hỏi sâu hơn theo vị trí, địa điểm, mức lương mong muốn hoặc dán CV/JD cụ thể để tôi phân tích chi tiết như một trợ lý nghề nghiệp riêng cho bạn.`;
    }
  } else {
    // JOB_SEARCH or COMPREHENSIVE_ADVISORY
    const topMatch = scoredJobs[0];
    answerMarkdown = `### 🎯 Kết quả Tìm kiếm Việc làm & Tư vấn Đối chiếu Hồ sơ${
      scopeLabel ? ` (${scopeLabel})` : ''
    }
Tôi đã phân tích yêu cầu của bạn (**${questionAnalysis.understoodSummaryVi}**) trên **${marketSnapshot.totalActiveJobs} tin tuyển dụng** và chấm điểm trực tiếp với CV của **${effectiveName}**:

- **Công việc phù hợp số #1:** **${topMatch?.title || 'Chưa tìm thấy'}** tại **${
      topMatch?.companyName || '—'
    }** — Điểm tương thích **${topMatch?.matchScore ?? 0}/100** • Lương: **${
      topMatch?.salaryDisplay || 'Thỏa thuận'
    }** • Khu vực: **${topMatch?.provinceName || '—'}**.
  - *Kỹ năng bạn đã khớp:* ${
    topMatch && topMatch.matchedSkills.length > 0
      ? topMatch.matchedSkills.join(', ')
      : 'Đối chiếu theo kinh nghiệm & chuyên môn chung'
  }.
  - *Kỹ năng cần lưu ý bổ sung:* ${
    topMatch && topMatch.missingSkills.length > 0
      ? topMatch.missingSkills.join(', ')
      : 'Bạn đã đáp ứng đầy đủ kỹ năng yêu cầu!'
  }
- **Toàn cảnh thị trường liên quan:** Mức lương trung vị hiện ở mức ${salarySummaryLine}. Top kỹ năng được yêu cầu: ${topSkillsLine}.`;
  }

  // Live Multi-Turn Gemini Synthesis (with automatic model fallback + OpenAI backup)
  const config = getServerConfig();
  const isTestEnv = Boolean(process.env.VITEST) || process.env.NODE_ENV === 'test';
  let aiEngine: 'GEMINI_LIVE' | 'OPENAI_LIVE' | 'DETERMINISTIC_RAG' =
    'DETERMINISTIC_RAG';

  if (!isTestEnv && (config.geminiApiKey || config.openaiApiKey)) {
    const systemPrompt = `Bạn là Trợ lý AI thông minh (phong cách Google Gemini) tích hợp trong nền tảng JOBINTEL AI — Nền tảng Tình báo Thị trường Lao động Việt Nam.

PHONG CÁCH & NĂNG LỰC TRẢ LỜI:
- Giao tiếp tự nhiên, thông minh, linh hoạt, thấu hiểu ngữ cảnh hội thoại nhiều lượt (multi-turn) giống hệt Gemini.
- Có thể trả lời xuất sắc MỌI câu hỏi của người dùng: phân tích thị trường lao động, so sánh lương, tìm & đánh giá việc làm, sửa CV, viết thư xin việc / email ứng tuyển, luyện phỏng vấn, đàm phán lương, định hướng chuyển ngành, giải thích khái niệm chuyên môn, hay hỏi đáp tổng quát.
- Trình bày mạch lạc bằng Markdown gọn đẹp (tiêu đề ngắn, in đậm ý chính, danh sách gạch đầu dòng rõ ràng, đi thẳng vào trọng tâm, không dài dòng máy móc).
- Trả lời bằng tiếng Việt (hoặc tiếng Anh nếu người dùng hỏi bằng tiếng Anh).

QUY TẮC ZERO-HALLUCINATION (BẮT BUỘC):
- Khi trích dẫn số liệu thị trường, mức lương, số lượng tin tuyển dụng hoặc thông tin việc làm từ JOBINTEL AI, CHỈ dùng đúng con số trong DỮ LIỆU THỰC TẾ bên dưới — tuyệt đối KHÔNG tự bịa số liệu hay tên công ty không có trong context.
- Nếu dữ liệu lương là "Insufficient Data" hoặc thông tin không có trong context, hãy nói rõ trung thực.

=== DỮ LIỆU THỰC TẾ TỪ HỆ THỐNG JOBINTEL AI ===
- Phân tích truy vấn: ${questionAnalysis.understoodSummaryVi}
- Tổng quan phạm vi liên quan: ${marketSnapshot.totalActiveJobs} tin tuyển dụng đang mở từ ${marketSnapshot.totalCompaniesHiring} doanh nghiệp (Real Verified: ${marketSnapshot.realVerifiedCount}).
- Thống kê lương: ${marketSnapshot.salaryStatus === 'AVAILABLE' ? `Trung vị ${marketSnapshot.medianSalaryMillionVnd} triệu VNĐ/tháng (P25=${marketSnapshot.p25SalaryMillionVnd}M, P75=${marketSnapshot.p75SalaryMillionVnd}M, n=${marketSnapshot.salarySampleSize})` : `Insufficient Data (n=${marketSnapshot.salarySampleSize}/5)`}.
- Top ngành nghề: ${topIndustriesLine || 'Chưa có'}.
- Top địa điểm: ${topLocationsLine || 'Chưa có'}.
- Top kỹ năng thị trường yêu cầu: ${topSkillsLine || 'Chưa có'}.
- Hồ sơ ứng viên hiện tại: Tên=${cvAnalysis.candidateName}, Vị trí=${cvAnalysis.headline}, Cấp bậc=${cvAnalysis.seniority}, Kinh nghiệm=${cvAnalysis.experienceYears} năm, Học vấn=${cvAnalysis.education}, Kỹ năng mạnh=${cvAnalysis.topStrengths.map((s) => `${s.name} (Lv.${s.level}/5)`).join(', ') || 'Chưa cập nhật'}, Kỹ năng thiếu so với thị trường=${cvAnalysis.marketDemandGaps.map((g) => `${g.skillName} (${g.marketJobCount} tin)`).join(', ') || 'Không đáng kể'}.
- Top việc làm khớp nhất hiện có: ${scoredJobs.slice(0, 5).map((j, i) => `#${i + 1} ${j.title} @ ${j.companyName} (${j.provinceName}, ${j.workMode}, Lương: ${j.salaryDisplay}, Nguồn: ${j.sourceName}, Match: ${j.matchScore}/100, Khớp: [${j.matchedSkills.join(', ')}], Thiếu: [${j.missingSkills.join(', ')}])`).join(' || ') || 'Không có việc làm khớp trực tiếp'}.`;

    const recentHistory = (req.history ?? []).slice(-10);
    const attachedCv = req.customCvText?.trim() || '';

    // 1. Primary: Google Gemini Multi-Turn API with automatic model fallback
    if (config.geminiApiKey) {
      const geminiModels = Array.from(
        new Set([
          config.aiModelName || 'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-1.5-flash',
        ])
      );

      const geminiContents = [
        ...recentHistory.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: sanitizeUntrustedInput(h.content).slice(0, 2000) }],
        })),
        {
          role: 'user',
          parts: [
            {
              text: attachedCv
                ? `${cleanMessage}\n\n[Nội dung CV người dùng đính kèm]:\n${attachedCv.slice(0, 4000)}`
                : cleanMessage,
            },
          ],
        },
      ];

      for (const modelName of geminiModels) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${config.geminiApiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [{ text: systemPrompt }],
                },
                contents: geminiContents,
                generationConfig: {
                  temperature: 0.45,
                  topP: 0.9,
                  maxOutputTokens: 1600,
                },
              }),
              signal: controller.signal,
            }
          );
          clearTimeout(timer);
          if (res.ok) {
            const json = await res.json();
            const llmText = json?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text ?? '')
              .join('')
              .trim();
            if (llmText && llmText.length >= 20) {
              answerMarkdown = llmText;
              aiEngine = 'GEMINI_LIVE';
              break;
            }
          }
        } catch {
          clearTimeout(timer);
          // Try next Gemini model in fallback chain
        }
      }
    }

    // 2. Secondary Backup: OpenAI Chat Completions if Gemini was unavailable/rate-limited
    if (aiEngine === 'DETERMINISTIC_RAG' && config.openaiApiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            temperature: 0.45,
            max_tokens: 1500,
            messages: [
              { role: 'system', content: systemPrompt },
              ...recentHistory.map((h) => ({
                role: h.role,
                content: sanitizeUntrustedInput(h.content).slice(0, 2000),
              })),
              {
                role: 'user',
                content: attachedCv
                  ? `${cleanMessage}\n\n[Nội dung CV đính kèm]:\n${attachedCv.slice(0, 4000)}`
                  : cleanMessage,
              },
            ],
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const json = await res.json();
          const llmText = json?.choices?.[0]?.message?.content?.trim();
          if (llmText && llmText.length >= 20) {
            answerMarkdown = llmText;
            aiEngine = 'OPENAI_LIVE';
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }
  }

  // Contextual follow-up suggestions tailored to the current intent
  const followUpSuggestions: string[] =
    intent === 'CV_ANALYSIS'
      ? [
          'Tìm 5 việc làm khớp nhất với các kỹ năng mạnh trong CV của tôi',
          'Tôi nên học kỹ năng nào trước để tăng lương nhanh nhất?',
          'Viết giúp tôi một đoạn giới thiệu bản thân (Summary) ấn tượng cho CV',
        ]
      : intent === 'JOB_SEARCH'
      ? [
          'Phân tích CV của tôi còn thiếu những kỹ năng gì so với các việc làm trên?',
          'Viết email ứng tuyển chuyên nghiệp cho vị trí phù hợp số #1',
          'Luyện phỏng vấn cho vị trí phù hợp nhất với tôi',
        ]
      : intent === 'GENERAL_CAREER_COACHING'
      ? [
          'Tìm các việc làm phù hợp nhất với hồ sơ hiện tại của tôi',
          'Báo cáo xu hướng thị trường và mức lương trung vị mới nhất',
          'Gợi ý 5 câu hỏi phỏng vấn khó kèm cách trả lời chuẩn STAR',
        ]
      : [
          'Tìm cho tôi các việc làm phù hợp nhất với CV hiện tại',
          'Phân tích điểm mạnh, điểm yếu trong CV và kỹ năng tôi còn thiếu',
          'So sánh nhu cầu tuyển dụng và mức lương giữa các ngành nghề',
        ];

  const shouldAttachJobCards =
    intent !== 'GENERAL_CAREER_COACHING' ||
    questionAnalysis.detectedRoles.length > 0 ||
    questionAnalysis.detectedSkills.length > 0;

  return {
    intent,
    aiEngine,
    questionAnalysis,
    answerMarkdown,
    dataProvenanceNote: `Truy vấn trực tiếp trên ${marketSnapshot.totalActiveJobs} bản ghi (${marketSnapshot.realVerifiedCount} tin thực tế từ Live API & ${marketSnapshot.sampleDataCount} tin mẫu).`,
    marketSnapshot,
    recommendedJobs: shouldAttachJobCards ? scoredJobs : [],
    cvAnalysis,
    followUpSuggestions,
    generatedAt: new Date().toISOString(),
  };
}
