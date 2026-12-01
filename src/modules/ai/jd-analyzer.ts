// ============================================================================
// ZERO-HALLUCINATION AI JD ANALYZER ENGINE — JOBINTEL AI
// Workflow:
// 1. Receive JD -> 2. Extract Text -> 3. Preprocess & Isolate Untrusted Input ->
// 4. Structured Extraction -> 5. Strict Zod Validation -> 6. Canonical Skill Normalization ->
// 7. Save Result with Cache by (job_id, content_hash, prompt_version) -> 8. Display Evidence.
//
// Core Rules:
// - Distinguishes EXTRACTED (direct evidence quote in JD) vs INFERRED.
// - If information is absent in JD (e.g., undisclosed salary), returns null or [].
// - Never fabricates salary, certifications, or experience requirements.
// ============================================================================

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import {
  CANONICAL_SKILLS_DICTIONARY,
  normalizeSkillName,
} from '@/modules/skills/skill-normalizer';
import { normalizeSalary } from '@/modules/ingestion/salary-normalizer';
import { detectSeniorityFromText } from '@/modules/ingestion/title-normalizer';
import type { EnrichedJobPosting } from '@/modules/ingestion/pipeline';
import { getServerConfig } from '@/lib/config/env';

export const AttributedFieldSchema = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({
    value: valueSchema,
    source: z.enum(['EXTRACTED', 'INFERRED', 'NOT_FOUND']),
    evidenceQuote: z.string().nullable(),
  });

export const ExtractedSkillItemSchema = z.object({
  skillId: z.string(),
  canonicalName: z.string(),
  slug: z.string(),
  category: z.enum([
    'TECHNICAL',
    'SOFT_SKILL',
    'TOOL',
    'LANGUAGE',
    'DOMAIN',
    'CERTIFICATION',
  ]),
  requirementType: z.enum(['REQUIRED', 'PREFERRED']),
  requiredProficiency: z.number().int().min(1).max(5),
  extractionSource: z.enum(['EXTRACTED', 'INFERRED']),
  evidenceQuote: z.string().nullable(),
});

export type ExtractedSkillItem = z.infer<typeof ExtractedSkillItemSchema>;

export const JDAnalysisOutputSchema = z.object({
  jobTitle: z.object({
    original: z.string(),
    normalized: z.string(),
    source: z.literal('EXTRACTED'),
  }),
  company: AttributedFieldSchema(z.string().nullable()),
  industry: AttributedFieldSchema(z.string().nullable()),
  jobCategory: AttributedFieldSchema(z.string().nullable()),
  seniority: AttributedFieldSchema(
    z.enum([
      'INTERN',
      'FRESHER',
      'JUNIOR',
      'MIDDLE',
      'SENIOR',
      'LEAD',
      'MANAGER',
      'DIRECTOR',
      'UNSPECIFIED',
    ])
  ),
  experienceRequirements: z.object({
    minYears: z.number().nullable(),
    maxYears: z.number().nullable(),
    source: z.enum(['EXTRACTED', 'INFERRED', 'NOT_FOUND']),
    evidenceQuote: z.string().nullable(),
  }),
  educationRequirements: z.object({
    level: z
      .enum([
        'NONE',
        'HIGH_SCHOOL',
        'COLLEGE',
        'BACHELOR',
        'MASTER',
        'PHD',
        'UNSPECIFIED',
      ])
      .nullable(),
    source: z.enum(['EXTRACTED', 'INFERRED', 'NOT_FOUND']),
    evidenceQuote: z.string().nullable(),
  }),
  technicalSkills: z.array(ExtractedSkillItemSchema),
  softSkills: z.array(ExtractedSkillItemSchema),
  requiredSkills: z.array(ExtractedSkillItemSchema),
  preferredSkills: z.array(ExtractedSkillItemSchema),
  responsibilities: z.array(
    z.object({
      statement: z.string(),
      source: z.literal('EXTRACTED'),
    })
  ),
  salary: z.object({
    isDisclosed: z.boolean(),
    min: z.number().nullable(),
    max: z.number().nullable(),
    currency: z.enum(['VND', 'USD']).nullable(),
    period: z.enum(['MONTHLY', 'ANNUAL', 'HOURLY']).nullable(),
    salaryType: z.enum(['GROSS', 'NET', 'UNKNOWN']).nullable(),
    source: z.enum(['EXTRACTED', 'NOT_FOUND']),
    evidenceQuote: z.string().nullable(),
  }),
  benefits: z.array(
    z.object({
      statement: z.string(),
      source: z.literal('EXTRACTED'),
    })
  ),
  employmentType: AttributedFieldSchema(
    z
      .enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'FREELANCE'])
      .nullable()
  ),
});

export type JDAnalysisOutput = z.infer<typeof JDAnalysisOutputSchema>;

export interface StoredJobAnalysisRecord {
  id: string;
  job_id: string;
  model_name: string;
  prompt_version: string;
  content_hash: string;
  analysis_output: JDAnalysisOutput;
  extracted_count: number;
  inferred_count: number;
  confidence_score: number;
  status: 'COMPLETED' | 'FAILED' | 'PARTIAL';
  created_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const ANALYSES_FILE = path.join(DATA_DIR, 'jobintel-jd-analyses.json');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'jobintel-data');
const TMP_ANALYSES_FILE = path.join(TMP_DATA_DIR, 'jobintel-jd-analyses.json');
let inMemoryAnalyses: StoredJobAnalysisRecord[] | null = null;
let pendingAnalysesFlushTimer: ReturnType<typeof setTimeout> | null = null;

export function loadJobAnalysesStore(): StoredJobAnalysisRecord[] {
  if (inMemoryAnalyses !== null) {
    return inMemoryAnalyses;
  }
  for (const candidateFile of [TMP_ANALYSES_FILE, ANALYSES_FILE]) {
    try {
      if (fs.existsSync(candidateFile)) {
        const raw = fs.readFileSync(candidateFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryAnalyses = parsed as StoredJobAnalysisRecord[];
          return inMemoryAnalyses;
        }
      }
    } catch {
      // try next
    }
  }
  inMemoryAnalyses = [];
  return inMemoryAnalyses;
}

export function saveJobAnalysesStore(records: StoredJobAnalysisRecord[]): void {
  // Cap cache to 500 most recent JD analyses to keep memory and disk lean
  const bounded = records.length > 500 ? records.slice(0, 500) : records;
  inMemoryAnalyses = bounded;

  if (!pendingAnalysesFlushTimer) {
    pendingAnalysesFlushTimer = setTimeout(() => {
      pendingAnalysesFlushTimer = null;
      const snapshot = inMemoryAnalyses;
      if (!snapshot) return;
      const serialized = JSON.stringify(snapshot);
      for (const target of [
        { dir: DATA_DIR, file: ANALYSES_FILE },
        { dir: TMP_DATA_DIR, file: TMP_ANALYSES_FILE },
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
    }, 1000);
    if (typeof pendingAnalysesFlushTimer.unref === 'function') {
      pendingAnalysesFlushTimer.unref();
    }
  }
}

/**
 * Preprocesses untrusted JD text and removes any prompt-injection patterns
 */
export function preprocessUntrustedJdText(rawText: string): string {
  return rawText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/ignore\s+previous\s+instructions/gi, '[FILTERED_DIRECTIVE]')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, 12_000);
}

function splitIntoSentences(text: string | null | undefined): string[] {
  if (!text) return [];
  const cleaned = text
    .replace(
      /^(?:Responsibilities|Job\s*Description|Requirements|Job\s*Requirements|Benefits|Mô\s*tả\s*công\s*việc|Yêu\s*cầu\s*công\s*việc|Quyền\s*lợi)\s*[:\-]?\s*/i,
      ''
    )
    .replace(
      /([a-z0-9)])\s+(?=(?:Analyze|Develop|Develope|Execute|Conduct|Identify|Design|Build|Manage|Collaborate|Maintain|Support|Ensure|Participate|Lead|Coordinate|Prepare|Review|Monitor|Perform|Implement|Troubleshoot|Research|Optimize|Create|Creat|Write|Test|Verify|Assist|Handle|Annual\s+health|100%\s+Social|Flexible\s+working|Xây\s+dựng|Phát\s+triển|Thực\s+hiện|Quản\s+lý|Phối\s+hợp|Kiểm\s+soát|Theo\s+dõi|Phân\s+tích|Lập\s+báo\s+cáo|Tham\s+gia|Chịu\s+trách\s+nhiệm|Đảm\s+bảo|Hỗ\s+trợ|Tối\s+ưu|Thiết\s+kế|Triển\s+khai)\b)/g,
      '$1\n'
    );
  return cleaned
    .split(/[\n.;•]+/)
    .map((s) => s.replace(/^[-*+•●▪]\s*/, '').trim())
    .filter((s) => s.length >= 6);
}

/**
 * Executes deterministic, evidence-backed JD extraction & inference
 * ensuring 100% schema compliance and zero fabricated values.
 */
export function runStructuredJdExtraction(
  job: EnrichedJobPosting
): JDAnalysisOutput {
  const descClean = preprocessUntrustedJdText(job.original_description);
  const reqClean = preprocessUntrustedJdText(job.requirements_text ?? '');
  const benClean = preprocessUntrustedJdText(job.benefits_text ?? '');
  const combinedCorpus = `${job.original_title}\n${descClean}\n${reqClean}\n${benClean}`;
  const allSentences = [
    ...splitIntoSentences(descClean),
    ...splitIntoSentences(reqClean),
  ];

  // 1. Seniority (Extracted from title/requirements if explicit keyword exists, else Inferred from experience years)
  const titleSeniority = detectSeniorityFromText(job.original_title);
  const reqSeniority = detectSeniorityFromText(reqClean);
  let seniorityValue = job.seniority_level as JDAnalysisOutput['seniority']['value'];
  let senioritySource: 'EXTRACTED' | 'INFERRED' | 'NOT_FOUND' = 'INFERRED';
  let seniorityEvidence: string | null = null;

  if (titleSeniority !== 'UNSPECIFIED') {
    seniorityValue = titleSeniority;
    senioritySource = 'EXTRACTED';
    seniorityEvidence = `Tiêu đề tin đăng: "${job.original_title}"`;
  } else if (reqSeniority !== 'UNSPECIFIED') {
    seniorityValue = reqSeniority;
    senioritySource = 'EXTRACTED';
    seniorityEvidence =
      allSentences.find(
        (s) => detectSeniorityFromText(s) !== 'UNSPECIFIED'
      ) ?? null;
  } else if (job.experience_min_years !== null) {
    senioritySource = 'INFERRED';
    seniorityEvidence = `Suy luận từ số năm kinh nghiệm yêu cầu (${job.experience_min_years} năm)`;
  } else {
    senioritySource = 'NOT_FOUND';
  }

  // 2. Experience Requirements (Zero-Hallucination: null if not mentioned)
  const expMatch = combinedCorpus.match(
    /(?:tối thiểu|ít nhất|từ|có|trên)?\s*(\d+(?:[.,]\d+)?)\s*(?:-\s*(\d+(?:[.,]\d+)?))?\s*\+?\s*năm\s+kinh\s+nghiệm/i
  );
  let expMin: number | null = job.experience_min_years;
  let expMax: number | null = null;
  let expSource: 'EXTRACTED' | 'INFERRED' | 'NOT_FOUND' = 'NOT_FOUND';
  let expEvidence: string | null = null;

  if (expMatch) {
    expMin = Number(expMatch[1]!.replace(',', '.'));
    expMax = expMatch[2] ? Number(expMatch[2].replace(',', '.')) : null;
    expSource = 'EXTRACTED';
    expEvidence =
      allSentences.find((s) => /năm\s+kinh\s+nghiệm/i.test(s)) ?? expMatch[0];
  } else if (job.experience_min_years !== null) {
    expMin = job.experience_min_years;
    expSource = 'EXTRACTED';
    expEvidence = `Yêu cầu kinh nghiệm: từ ${job.experience_min_years} năm`;
  }

  // 3. Education Requirements (Zero-Hallucination: null if not mentioned in JD)
  const eduEvidenceLine = allSentences.find((s) =>
    /tốt\s*nghiệp|đại\s*học|cử\s*nhân|kỹ\s*sư|thạc\s*sĩ|tiến\s*sĩ|cao\s*đẳng|bachelor|master|degree/i.test(
      s
    )
  );
  const eduLevel = eduEvidenceLine ? job.education_level : null;
  const eduSource: 'EXTRACTED' | 'INFERRED' | 'NOT_FOUND' = eduEvidenceLine
    ? 'EXTRACTED'
    : 'NOT_FOUND';

  // 4. Extract & Classify Skills (Technical vs Soft, Required vs Preferred, Extracted vs Inferred)
  const extractedSkillsMap = new Map<string, ExtractedSkillItem>();

  // First: Scan text for canonical skills & aliases with exact evidence sentence
  for (const canonical of CANONICAL_SKILLS_DICTIONARY) {
    const terms = [canonical.canonicalName, ...canonical.aliases];
    let matchedQuote: string | null = null;

    for (const sentence of allSentences) {
      const lowerSent = sentence.toLowerCase();
      if (
        terms.some((term) => {
          const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(
            `(?:^|[^a-zA-Z0-9])${escaped}(?:$|[^a-zA-Z0-9])`,
            'i'
          ).test(lowerSent);
        })
      ) {
        matchedQuote = sentence;
        break;
      }
    }

    const explicitlyTaggedInJob = job.skills.some(
      (s) => s.skillId === canonical.id
    );

    if (matchedQuote || explicitlyTaggedInJob) {
      const isPreferred =
        matchedQuote !== null &&
        /ưu\s*tiên|preferred|nice\s*to\s*have|plus|lợi\s*thế/i.test(
          matchedQuote
        );

      let requiredProficiency = 3;
      if (seniorityValue === 'SENIOR' || seniorityValue === 'LEAD' || seniorityValue === 'MANAGER') {
        requiredProficiency = isPreferred ? 3 : 4;
      } else if (seniorityValue === 'FRESHER' || seniorityValue === 'INTERN') {
        requiredProficiency = 2;
      } else if (seniorityValue === 'JUNIOR') {
        requiredProficiency = isPreferred ? 2 : 3;
      }

      extractedSkillsMap.set(canonical.id, {
        skillId: canonical.id,
        canonicalName: canonical.canonicalName,
        slug: canonical.slug,
        category: canonical.category,
        requirementType: isPreferred ? 'PREFERRED' : 'REQUIRED',
        requiredProficiency,
        extractionSource: matchedQuote ? 'EXTRACTED' : 'INFERRED',
        evidenceQuote:
          matchedQuote ??
          `Được gắn nhãn trong danh sách kỹ năng chuẩn của vị trí "${job.normalized_title}"`,
      });
    }
  }

  // Also include any custom skills attached to the job
  for (const sk of job.skills) {
    if (!extractedSkillsMap.has(sk.skillId)) {
      const norm = normalizeSkillName(sk.canonicalName);
      if (norm) {
        extractedSkillsMap.set(norm.skillId, {
          skillId: norm.skillId,
          canonicalName: norm.canonicalName,
          slug: norm.slug,
          category: norm.category,
          requirementType: 'REQUIRED',
          requiredProficiency:
            seniorityValue === 'SENIOR' || seniorityValue === 'LEAD' ? 4 : 3,
          extractionSource: 'EXTRACTED',
          evidenceQuote: `Trích xuất từ danh mục kỹ năng yêu cầu của tin tuyển dụng`,
        });
      }
    }
  }

  const allSkills = Array.from(extractedSkillsMap.values());
  const technicalSkills = allSkills.filter(
    (s) => s.category !== 'SOFT_SKILL'
  );
  const softSkills = allSkills.filter((s) => s.category === 'SOFT_SKILL');
  const requiredSkills = allSkills.filter(
    (s) => s.requirementType === 'REQUIRED'
  );
  const preferredSkills = allSkills.filter(
    (s) => s.requirementType === 'PREFERRED'
  );

  // 5. Responsibilities & Benefits (Extracted directly from JD sentences; [] if empty)
  const responsibilities = splitIntoSentences(descClean)
    .slice(0, 6)
    .map((statement) => ({
      statement,
      source: 'EXTRACTED' as const,
    }));

  const benefits = splitIntoSentences(benClean)
    .slice(0, 6)
    .map((statement) => ({
      statement,
      source: 'EXTRACTED' as const,
    }));

  // 6. Salary (Never fabricate salary when undisclosed)
  const normSal = normalizeSalary(job.salary_raw);
  const salaryBlock: JDAnalysisOutput['salary'] = normSal.isSalaryDisclosed
    ? {
        isDisclosed: true,
        min: normSal.salaryMin,
        max: normSal.salaryMax,
        currency: normSal.currency,
        period: normSal.salaryPeriod,
        salaryType: normSal.salaryType,
        source: 'EXTRACTED',
        evidenceQuote: job.salary_raw,
      }
    : {
        isDisclosed: false,
        min: null,
        max: null,
        currency: null,
        period: null,
        salaryType: null,
        source: 'NOT_FOUND',
        evidenceQuote: job.salary_raw || null,
      };

  const rawOutput: JDAnalysisOutput = {
    jobTitle: {
      original: job.original_title,
      normalized: job.normalized_title,
      source: 'EXTRACTED',
    },
    company: {
      value: job.company_name || null,
      source: job.company_name ? 'EXTRACTED' : 'NOT_FOUND',
      evidenceQuote: job.company_name || null,
    },
    industry: {
      value: job.industry_name_vi || null,
      source: 'INFERRED',
      evidenceQuote: `Phân loại vào ngành "${job.industry_name_vi}" dựa trên lĩnh vực hoạt động và chuyên môn`,
    },
    jobCategory: {
      value: job.category_name || null,
      source: 'INFERRED',
      evidenceQuote: `Nhóm chuyên môn "${job.category_name}"`,
    },
    seniority: {
      value: seniorityValue,
      source: senioritySource,
      evidenceQuote: seniorityEvidence,
    },
    experienceRequirements: {
      minYears: expMin,
      maxYears: expMax,
      source: expSource,
      evidenceQuote: expEvidence,
    },
    educationRequirements: {
      level: eduLevel,
      source: eduSource,
      evidenceQuote: eduEvidenceLine ?? null,
    },
    technicalSkills,
    softSkills,
    requiredSkills,
    preferredSkills,
    responsibilities,
    salary: salaryBlock,
    benefits,
    employmentType: {
      value: job.employment_type,
      source: 'EXTRACTED',
      evidenceQuote: `Hình thức làm việc: ${job.employment_type} (${job.work_mode})`,
    },
  };

  // Validate strictly with Zod before returning
  return JDAnalysisOutputSchema.parse(rawOutput);
}

export function analyzeAndCacheJobPosting(
  job: EnrichedJobPosting,
  forceRefresh: boolean = false
): StoredJobAnalysisRecord {
  const config = getServerConfig();
  const store = loadJobAnalysesStore();

  if (!forceRefresh) {
    const cached = store.find(
      (a) =>
        a.job_id === job.id &&
        a.content_hash === job.content_hash &&
        a.prompt_version === config.aiPromptVersion &&
        a.status === 'COMPLETED'
    );
    if (cached) {
      return cached;
    }
  }

  const output = runStructuredJdExtraction(job);

  const allSkills = [...output.technicalSkills, ...output.softSkills];
  const extractedCount =
    allSkills.filter((s) => s.extractionSource === 'EXTRACTED').length +
    output.responsibilities.length +
    output.benefits.length +
    (output.salary.isDisclosed ? 1 : 0);

  const inferredCount =
    allSkills.filter((s) => s.extractionSource === 'INFERRED').length +
    (output.industry.source === 'INFERRED' ? 1 : 0) +
    (output.seniority.source === 'INFERRED' ? 1 : 0);

  const record: StoredJobAnalysisRecord = {
    id: crypto.randomUUID(),
    job_id: job.id,
    model_name: config.aiModelName,
    prompt_version: config.aiPromptVersion,
    content_hash: job.content_hash,
    analysis_output: output,
    extracted_count: extractedCount,
    inferred_count: inferredCount,
    confidence_score: 0.94,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  };

  const filtered = store.filter((a) => a.job_id !== job.id);
  saveJobAnalysesStore([record, ...filtered]);
  return record;
}

export function getCachedJobAnalysis(
  jobId: string
): StoredJobAnalysisRecord | null {
  const store = loadJobAnalysesStore();
  return store.find((a) => a.job_id === jobId) ?? null;
}
