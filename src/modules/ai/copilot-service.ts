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

  // Optional live Gemini LLM synthesis when GEMINI_API_KEY is configured in .env.local
  const config = getServerConfig();
  if (config.geminiApiKey && config.aiProvider === 'gemini') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const llmPrompt = `Bạn là AI Career Copilot của nền tảng JOBINTEL AI tại Việt Nam.
Quy tắc bắt buộc: Tuyệt đối KHÔNG tự bịa số liệu. Chỉ sử dụng số liệu thực tế trong CONTEXT dưới đây để trả lời câu hỏi của người dùng bằng tiếng Việt chuyên nghiệp, rõ ràng, có cấu trúc Markdown.
PHÂN TÍCH CÂU HỎI: ${questionAnalysis.understoodSummaryVi}
CONTEXT THỊ TRƯỜNG: Tổng số việc làm=${marketSnapshot.totalActiveJobs} (Real=${marketSnapshot.realVerifiedCount}, Sample=${marketSnapshot.sampleDataCount}), Doanh nghiệp=${marketSnapshot.totalCompaniesHiring}, Lương trung vị=${marketSnapshot.medianSalaryMillionVnd ?? 'Insufficient Data'} triệu VNĐ (cỡ mẫu n=${marketSnapshot.salarySampleSize}, P25=${marketSnapshot.p25SalaryMillionVnd}M, P75=${marketSnapshot.p75SalaryMillionVnd}M). Top kỹ năng=${topSkillsLine}.
CONTEXT HỒ SƠ ỨNG VIÊN: Tên=${cvAnalysis.candidateName}, Cấp bậc=${cvAnalysis.seniority}, Kinh nghiệm=${cvAnalysis.experienceYears} năm, Kỹ năng mạnh=${cvAnalysis.topStrengths.map((s) => `${s.name}(Lv.${s.level})`).join(', ')}, Kỹ năng thiếu so với thị trường=${cvAnalysis.marketDemandGaps.map((g) => `${g.skillName}(${g.marketJobCount} tin)`).join(', ')}.
TOP VIỆC LÀM PHÙ HỢP: ${scoredJobs.map((j) => `${j.title} tại ${j.companyName} (Match ${j.matchScore}/100, Lương: ${j.salaryDisplay}, Đã khớp: ${j.matchedSkills.join('/')}, Thiếu: ${j.missingSkills.join('/')})`).join(' | ')}.
CÂU HỎI NGƯỜI DÙNG: ${cleanMessage}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${config.aiModelName}:generateContent?key=${config.geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: llmPrompt }] }],
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const llmText =
          json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (llmText && llmText.length > 40) {
          answerMarkdown = llmText;
        }
      }
    } catch {
      // Fallback seamlessly to deterministic data-grounded markdown report
    }
  }

  // Contextual follow-up suggestions tailored to the current intent
  const followUpSuggestions: string[] =
    intent === 'CV_ANALYSIS'
      ? [
          'Tìm 5 việc làm khớp nhất với các kỹ năng mạnh trong CV của tôi',
          'Tôi nên học kỹ năng nào trước để tăng lương nhanh nhất?',
          'Báo cáo mức lương trung vị theo từng cấp bậc Junior, Middle, Senior',
        ]
      : intent === 'JOB_SEARCH'
      ? [
          'Phân tích CV của tôi còn thiếu những kỹ năng gì so với các việc làm trên?',
          'Báo cáo xu hướng tuyển dụng và mức lương trung vị tại TP.HCM & Hà Nội',
          'Tìm các công việc làm việc Hybrid hoặc Remote lương cao',
        ]
      : [
          'Tìm cho tôi các việc làm phù hợp nhất với CV hiện tại',
          'Phân tích điểm mạnh, điểm yếu trong CV và kỹ năng tôi còn thiếu',
          'So sánh nhu cầu tuyển dụng và mức lương giữa các ngành nghề',
        ];

  return {
    intent,
    questionAnalysis,
    answerMarkdown,
    dataProvenanceNote: `Truy vấn trực tiếp trên ${marketSnapshot.totalActiveJobs} bản ghi (${marketSnapshot.realVerifiedCount} tin thực tế từ Live API & ${marketSnapshot.sampleDataCount} tin mẫu).`,
    marketSnapshot,
    recommendedJobs: scoredJobs,
    cvAnalysis,
    followUpSuggestions,
    generatedAt: new Date().toISOString(),
  };
}
