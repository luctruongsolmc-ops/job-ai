// ============================================================================
// EXPLAINABLE SKILL GAP & JOB MATCHING ENGINE — JOBINTEL AI
// Workflow:
// 1. Get confirmed Career Profile & User Skills (1-5 scale)
// 2. Get Job Requirements (via AI JD Analyzer)
// 3. Normalize canonical skill identifiers
// 4. Compare Required Skills (45%), Preferred Skills (15%), Skill Proficiency (15%),
//    Experience Years (15%), and Education Level (10%)
// 5. Calculate transparent Matching Score (0-100)
// 6. Generate explainable Strengths, Weaknesses & Actionable Recommendations
// 7. Save result into append-only history (never overwrites old analyses)
//
// Core Rule:
// - NEVER claims matching score is a hiring probability.
// ============================================================================

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import type { EducationLevel, UserProfileRecord } from '@/types/database';
import type { EnrichedJobPosting } from '@/modules/ingestion/pipeline';
import {
  loadCareerStore,
  type UserSkillEntry,
} from '@/modules/career/career-service';
import {
  analyzeAndCacheJobPosting,
  type ExtractedSkillItem,
} from '@/modules/ai/jd-analyzer';

export interface MatchedSkillBreakdown {
  skillId: string;
  canonicalName: string;
  category: string;
  requirementType: 'REQUIRED' | 'PREFERRED';
  userProficiency: number;
  requiredProficiency: number;
  proficiencyGap: number; // max(0, required - user)
  alignmentPercent: number;
}

export interface MissingSkillBreakdown {
  skillId: string;
  canonicalName: string;
  category: string;
  requirementType: 'REQUIRED' | 'PREFERRED';
  requiredProficiency: number;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  evidenceQuote: string | null;
}

export interface ExplainableJobMatchReport {
  id: string;
  user_id: string;
  job_id: string;
  job_title: string;
  company_name: string;
  industry_name: string;
  overall_score: number;
  formula_version: string;
  score_breakdown: {
    requiredSkillsScore: number; // 0-100 (weight 45%)
    preferredSkillsScore: number; // 0-100 (weight 15%)
    proficiencyAlignmentScore: number; // 0-100 (weight 15%)
    experienceAlignmentScore: number; // 0-100 (weight 15%)
    educationAlignmentScore: number; // 0-100 (weight 10%)
    weights: {
      requiredSkills: 0.45;
      preferredSkills: 0.15;
      proficiency: 0.15;
      experience: 0.15;
      education: 0.1;
    };
  };
  matched_skills: MatchedSkillBreakdown[];
  missing_skills: MissingSkillBreakdown[];
  proficiency_gaps: MatchedSkillBreakdown[];
  experience_comparison: {
    userYears: number;
    requiredMinYears: number | null;
    gapYears: number;
    status: 'MEETS_OR_EXCEEDS' | 'BELOW_REQUIREMENT' | 'NOT_SPECIFIED';
  };
  education_comparison: {
    userEducation: EducationLevel;
    requiredEducation: EducationLevel | null;
    status: 'MEETS_OR_EXCEEDS' | 'BELOW_REQUIREMENT' | 'NOT_SPECIFIED';
  };
  strengths: string[];
  weaknesses: string[];
  recommendations: Array<{
    title: string;
    action: string;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    targetSkill: string | null;
  }>;
  explanation_summary: string;
  disclaimer: string;
  created_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MATCHES_FILE = path.join(DATA_DIR, 'jobintel-matches-history.json');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'jobintel-data');
const TMP_MATCHES_FILE = path.join(
  TMP_DATA_DIR,
  'jobintel-matches-history.json'
);
let inMemoryMatchesHistory: ExplainableJobMatchReport[] | null = null;

const EDUCATION_RANK: Record<EducationLevel, number> = {
  NONE: 0,
  UNSPECIFIED: 0,
  HIGH_SCHOOL: 1,
  COLLEGE: 2,
  BACHELOR: 3,
  MASTER: 4,
  PHD: 5,
};

export function loadMatchHistoryStore(
  userId?: string
): ExplainableJobMatchReport[] {
  if (inMemoryMatchesHistory !== null) {
    return userId
      ? inMemoryMatchesHistory.filter((m) => m.user_id === userId)
      : inMemoryMatchesHistory;
  }
  for (const candidateFile of [TMP_MATCHES_FILE, MATCHES_FILE]) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (fs.existsSync(candidateFile)) {
          const raw = fs.readFileSync(candidateFile, 'utf-8');
          if (!raw.trim()) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const list = parsed as ExplainableJobMatchReport[];
            inMemoryMatchesHistory = list;
            return userId ? list.filter((m) => m.user_id === userId) : list;
          }
        }
      } catch {
        // retry if another worker is mid-rename
      }
    }
  }
  inMemoryMatchesHistory = [];
  return [];
}

export function saveMatchHistoryStore(
  reports: ExplainableJobMatchReport[]
): void {
  inMemoryMatchesHistory = reports;
  const serialized = JSON.stringify(reports);
  for (const target of [
    { dir: DATA_DIR, file: MATCHES_FILE },
    { dir: TMP_DATA_DIR, file: TMP_MATCHES_FILE },
  ]) {
    try {
      if (!fs.existsSync(target.dir)) {
        fs.mkdirSync(target.dir, { recursive: true });
      }
      const tmp = `${target.file}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, serialized, 'utf-8');
      try {
        fs.renameSync(tmp, target.file);
      } catch {
        fs.copyFileSync(tmp, target.file);
        try {
          fs.unlinkSync(tmp);
        } catch {
          // ignore
        }
      }
      return;
    } catch {
      // Fallback to /tmp in read-only runtimes
    }
  }
}

export function calculateExplainableJobMatch(params: {
  profile: UserProfileRecord;
  userSkills: UserSkillEntry[];
  job: EnrichedJobPosting;
  jobRequiredSkills?: ExtractedSkillItem[];
  jobPreferredSkills?: ExtractedSkillItem[];
}): ExplainableJobMatchReport {
  const analysis = analyzeAndCacheJobPosting(params.job);
  const reqSkills =
    params.jobRequiredSkills ?? analysis.analysis_output.requiredSkills;
  const prefSkills =
    params.jobPreferredSkills ?? analysis.analysis_output.preferredSkills;
  const allJobSkills = [...reqSkills, ...prefSkills];

  const userSkillMap = new Map<string, UserSkillEntry>();
  for (const sk of params.userSkills) {
    userSkillMap.set(sk.skillId, sk);
    userSkillMap.set(sk.slug.toLowerCase(), sk);
  }

  const matchedSkills: MatchedSkillBreakdown[] = [];
  const missingSkills: MissingSkillBreakdown[] = [];
  const proficiencyGaps: MatchedSkillBreakdown[] = [];

  for (const jobSk of allJobSkills) {
    const userSk =
      userSkillMap.get(jobSk.skillId) ??
      userSkillMap.get(jobSk.slug.toLowerCase());

    if (userSk) {
      const gap = Math.max(
        0,
        jobSk.requiredProficiency - userSk.proficiencyLevel
      );
      const alignPct =
        userSk.proficiencyLevel >= jobSk.requiredProficiency
          ? 100
          : Math.round(
              (userSk.proficiencyLevel / jobSk.requiredProficiency) * 100
            );

      const item: MatchedSkillBreakdown = {
        skillId: jobSk.skillId,
        canonicalName: jobSk.canonicalName,
        category: jobSk.category,
        requirementType: jobSk.requirementType,
        userProficiency: userSk.proficiencyLevel,
        requiredProficiency: jobSk.requiredProficiency,
        proficiencyGap: gap,
        alignmentPercent: alignPct,
      };
      matchedSkills.push(item);
      if (gap > 0) {
        proficiencyGaps.push(item);
      }
    } else {
      missingSkills.push({
        skillId: jobSk.skillId,
        canonicalName: jobSk.canonicalName,
        category: jobSk.category,
        requirementType: jobSk.requirementType,
        requiredProficiency: jobSk.requiredProficiency,
        priority: jobSk.requirementType === 'REQUIRED' ? 'CRITICAL' : 'MEDIUM',
        evidenceQuote: jobSk.evidenceQuote,
      });
    }
  }

  // 1. Required Skills Coverage Score (Weight: 45%)
  const matchedReqCount = matchedSkills.filter(
    (s) => s.requirementType === 'REQUIRED'
  ).length;
  const requiredSkillsScore =
    reqSkills.length > 0
      ? Number(((matchedReqCount / reqSkills.length) * 100).toFixed(1))
      : 100;

  // 2. Preferred Skills Coverage Score (Weight: 15%)
  const matchedPrefCount = matchedSkills.filter(
    (s) => s.requirementType === 'PREFERRED'
  ).length;
  const preferredSkillsScore =
    prefSkills.length > 0
      ? Number(((matchedPrefCount / prefSkills.length) * 100).toFixed(1))
      : requiredSkillsScore;

  // 3. Skill Proficiency Alignment Score (Weight: 15%)
  const proficiencyAlignmentScore =
    matchedSkills.length > 0
      ? Number(
          (
            matchedSkills.reduce((acc, s) => acc + s.alignmentPercent, 0) /
            matchedSkills.length
          ).toFixed(1)
        )
      : 0;

  // 4. Experience Alignment Score (Weight: 15%)
  const userYears = params.profile.total_experience_years ?? 0;
  const reqMinYears =
    analysis.analysis_output.experienceRequirements.minYears ??
    params.job.experience_min_years;

  let experienceAlignmentScore = 100;
  let expGapYears = 0;
  let expStatus: ExplainableJobMatchReport['experience_comparison']['status'] =
    'NOT_SPECIFIED';

  if (reqMinYears !== null && reqMinYears > 0) {
    if (userYears >= reqMinYears) {
      experienceAlignmentScore = 100;
      expGapYears = 0;
      expStatus = 'MEETS_OR_EXCEEDS';
    } else {
      experienceAlignmentScore = Number(
        Math.max(0, (userYears / reqMinYears) * 100).toFixed(1)
      );
      expGapYears = Number((reqMinYears - userYears).toFixed(1));
      expStatus = 'BELOW_REQUIREMENT';
    }
  }

  // 5. Education Alignment Score (Weight: 10%)
  const userEdu: EducationLevel =
    params.profile.highest_education || 'BACHELOR';
  const reqEdu: EducationLevel | null =
    analysis.analysis_output.educationRequirements.level ??
    params.job.education_level;

  let educationAlignmentScore = 100;
  let eduStatus: ExplainableJobMatchReport['education_comparison']['status'] =
    'NOT_SPECIFIED';

  if (reqEdu && reqEdu !== 'UNSPECIFIED' && reqEdu !== 'NONE') {
    const userRank = EDUCATION_RANK[userEdu] ?? 3;
    const reqRank = EDUCATION_RANK[reqEdu] ?? 3;
    if (userRank >= reqRank) {
      educationAlignmentScore = 100;
      eduStatus = 'MEETS_OR_EXCEEDS';
    } else if (reqRank - userRank === 1) {
      educationAlignmentScore = 60;
      eduStatus = 'BELOW_REQUIREMENT';
    } else {
      educationAlignmentScore = 20;
      eduStatus = 'BELOW_REQUIREMENT';
    }
  }

  // Weighted Overall Score (0 - 100)
  const rawOverall =
    0.45 * requiredSkillsScore +
    0.15 * preferredSkillsScore +
    0.15 * proficiencyAlignmentScore +
    0.15 * experienceAlignmentScore +
    0.1 * educationAlignmentScore;

  const overallScore = Number(Math.min(100, Math.max(0, rawOverall)).toFixed(1));

  // Generate Explainable Strengths, Weaknesses & Recommendations
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const recommendations: ExplainableJobMatchReport['recommendations'] = [];

  if (matchedSkills.length > 0) {
    const strongSkills = matchedSkills
      .filter((s) => s.proficiencyGap === 0)
      .map((s) => `${s.canonicalName} (Lv.${s.userProficiency}/5)`);
    if (strongSkills.length > 0) {
      strengths.push(
        `Đáp ứng đầy đủ mức độ thành thạo ở ${strongSkills.length} kỹ năng cốt lõi: ${strongSkills.join(', ')}.`
      );
    }
  }

  if (expStatus === 'MEETS_OR_EXCEEDS') {
    strengths.push(
      `Số năm kinh nghiệm hiện tại (${userYears} năm) đáp ứng tốt yêu cầu tối thiểu của vị trí (${reqMinYears} năm).`
    );
  }

  if (eduStatus === 'MEETS_OR_EXCEEDS') {
    strengths.push(
      `Trình độ học vấn (${userEdu}) phù hợp với tiêu chuẩn tuyển dụng của doanh nghiệp.`
    );
  }

  const missingReq = missingSkills.filter(
    (s) => s.requirementType === 'REQUIRED'
  );
  if (missingReq.length > 0) {
    weaknesses.push(
      `Còn thiếu ${missingReq.length} kỹ năng bắt buộc (Required Skills): ${missingReq
        .map((s) => s.canonicalName)
        .join(', ')}.`
    );
    for (const ms of missingReq) {
      recommendations.push({
        title: `Bổ sung kỹ năng bắt buộc: ${ms.canonicalName}`,
        action: `Xây dựng dự án thực hành hoặc hoàn thành khóa học chuyên sâu về ${ms.canonicalName} để đạt mức độ thành thạo Lv.${ms.requiredProficiency}/5 theo yêu cầu JD.`,
        priority: 'CRITICAL',
        targetSkill: ms.canonicalName,
      });
    }
  }

  if (proficiencyGaps.length > 0) {
    weaknesses.push(
      `Có ${proficiencyGaps.length} kỹ năng đã biết nhưng mức độ thành thạo hiện tại thấp hơn yêu cầu của vị trí: ${proficiencyGaps
        .map(
          (g) =>
            `${g.canonicalName} (Hiện tại Lv.${g.userProficiency} < Yêu cầu Lv.${g.requiredProficiency})`
        )
        .join(', ')}.`
    );
    for (const pg of proficiencyGaps) {
      recommendations.push({
        title: `Nâng cấp trình độ ${pg.canonicalName} từ Lv.${pg.userProficiency} lên Lv.${pg.requiredProficiency}`,
        action: `Tăng cường độ sâu kinh nghiệm thực chiến với ${pg.canonicalName} và cập nhật bằng chứng thành tựu cụ thể vào CV.`,
        priority: 'HIGH',
        targetSkill: pg.canonicalName,
      });
    }
  }

  if (expStatus === 'BELOW_REQUIREMENT') {
    weaknesses.push(
      `Kinh nghiệm thực tế (${userYears} năm) thấp hơn mức yêu cầu tối thiểu (${reqMinYears} năm) khoảng ${expGapYears} năm.`
    );
    recommendations.push({
      title: 'Bù đắp khoảng cách số năm kinh nghiệm bằng Portfolio Dự án',
      action: `Làm nổi bật các dự án thực tế có độ phức tạp tương đương vị trí ${params.job.normalized_title} để chứng minh năng lực độc lập.`,
      priority: 'HIGH',
      targetSkill: null,
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: 'Hồ sơ có độ tương thích cao — Sẵn sàng ứng tuyển',
      action:
        'Tùy chỉnh phần Tóm tắt kinh nghiệm (Summary) trong CV nhấn mạnh vào các kỹ năng đã khớp 100% với JD trước khi nộp.',
      priority: 'MEDIUM',
      targetSkill: null,
    });
  }

  const explanationSummary = `Điểm tương thích tổng thể đạt ${overallScore}/100 (Kỹ năng bắt buộc: ${matchedReqCount}/${reqSkills.length} khớp [${requiredSkillsScore}%], Độ sâu thành thạo: ${proficiencyAlignmentScore}%, Kinh nghiệm: ${experienceAlignmentScore}%, Học vấn: ${educationAlignmentScore}%).`;

  return {
    id: crypto.randomUUID(),
    user_id: params.profile.id,
    job_id: params.job.id,
    job_title: params.job.normalized_title,
    company_name: params.job.company_name,
    industry_name: params.job.industry_name_vi,
    overall_score: overallScore,
    formula_version: 'v1.0 (45% Req + 15% Pref + 15% Prof + 15% Exp + 10% Edu)',
    score_breakdown: {
      requiredSkillsScore,
      preferredSkillsScore,
      proficiencyAlignmentScore,
      experienceAlignmentScore,
      educationAlignmentScore,
      weights: {
        requiredSkills: 0.45,
        preferredSkills: 0.15,
        proficiency: 0.15,
        experience: 0.15,
        education: 0.1,
      },
    },
    matched_skills: matchedSkills,
    missing_skills: missingSkills,
    proficiency_gaps: proficiencyGaps,
    experience_comparison: {
      userYears,
      requiredMinYears: reqMinYears,
      gapYears: expGapYears,
      status: expStatus,
    },
    education_comparison: {
      userEducation: userEdu,
      requiredEducation: reqEdu,
      status: eduStatus,
    },
    strengths,
    weaknesses,
    recommendations,
    explanation_summary: explanationSummary,
    disclaimer:
      'Điểm độ hợp (Matching Score 0–100) được tính toán bằng công thức trọng số minh bạch để đánh giá mức độ khớp giữa hồ sơ hiện tại và yêu cầu trong JD, tuyệt đối KHÔNG phải là xác suất trúng tuyển.',
    created_at: new Date().toISOString(),
  };
}

/**
 * Runs matching for the specified user against a target job and appends to history.
 * Enforces owner isolation by `userId` (SEC-01 & Anti-IDOR).
 */
export function runAndRecordJobMatch(
  job: EnrichedJobPosting,
  userId: string = 'local-user'
): ExplainableJobMatchReport {
  const careerStore = loadCareerStore(userId);
  const report = calculateExplainableJobMatch({
    profile: {
      ...careerStore.profile,
      id: userId,
    },
    userSkills: careerStore.skills,
    job,
  });

  const history = loadMatchHistoryStore();
  saveMatchHistoryStore([report, ...history]);
  return report;
}

export function getMatchReportById(
  matchId: string,
  userId?: string
): ExplainableJobMatchReport | null {
  const history = loadMatchHistoryStore();
  return (
    history.find(
      (m) => m.id === matchId && (!userId || m.user_id === userId)
    ) ?? null
  );
}
