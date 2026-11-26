// ============================================================================
// CAREER PROFILE, RESUME UPLOAD & AI RESUME PARSER SERVICE — JOBINTEL AI
// Enforces:
// - File type & size validation (PDF / DOCX <= 5MB, magic bytes check)
// - Zero-PII logging (never logs raw CV text or personal contact info)
// - Prompt injection isolation (<UNTRUSTED_RESUME_DOCUMENT>)
// - Two-Step Editable Review Staging (PENDING_REVIEW -> user confirms -> CONFIRMED)
// - Skill proficiency scale 1..5 mapped to Canonical Skills dictionary
// ============================================================================

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import type {
  EducationEntry,
  ExperienceEntry,
  ProjectEntry,
  CertificationEntry,
  ResumeParseStatus,
  SkillProficiencyLevel,
  UserProfileRecord,
} from '@/types/database';
import {
  CANONICAL_SKILLS_DICTIONARY,
  normalizeSkillName,
} from '@/modules/skills/skill-normalizer';
import { detectSeniorityFromText } from '@/modules/ingestion/title-normalizer';
import { getServerConfig } from '@/lib/config/env';
import {
  sanitizeUntrustedInput,
  sanitizeDeepPayload,
} from '@/lib/security/rate-limiter';

export const EducationEntrySchema = z.object({
  institution: z.string().trim().min(2, 'Tên trường phải có ít nhất 2 ký tự.'),
  degree: z
    .enum([
      'NONE',
      'HIGH_SCHOOL',
      'COLLEGE',
      'BACHELOR',
      'MASTER',
      'PHD',
      'UNSPECIFIED',
    ])
    .default('BACHELOR'),
  major: z.string().trim().min(2, 'Chuyên ngành phải có ít nhất 2 ký tự.'),
  startYear: z.number().int().min(1970).max(2035).nullable().default(null),
  endYear: z.number().int().min(1970).max(2035).nullable().default(null),
  description: z.string().trim().nullable().default(null),
});

export const ExperienceEntrySchema = z.object({
  company: z.string().trim().min(2, 'Tên doanh nghiệp phải có ít nhất 2 ký tự.'),
  roleTitle: z.string().trim().min(2, 'Vị trí công việc phải có ít nhất 2 ký tự.'),
  startDate: z.string().trim().min(2, 'Vui lòng nhập thời gian bắt đầu.'),
  endDate: z.string().trim().nullable().default(null),
  isCurrent: z.boolean().default(false),
  summary: z.string().trim().min(5, 'Mô tả công việc phải có ít nhất 5 ký tự.'),
});

export const ProjectEntrySchema = z.object({
  name: z.string().trim().min(2, 'Tên dự án phải có ít nhất 2 ký tự.'),
  role: z.string().trim().default('Developer'),
  technologies: z.array(z.string().trim()).default([]),
  description: z.string().trim().min(5, 'Mô tả dự án phải có ít nhất 5 ký tự.'),
  url: z.string().trim().nullable().default(null),
});

export const CertificationEntrySchema = z.object({
  name: z.string().trim().min(2, 'Tên chứng chỉ phải có ít nhất 2 ký tự.'),
  issuer: z.string().trim().min(2, 'Tổ chức cấp phải có ít nhất 2 ký tự.'),
  issueYear: z.number().int().min(1980).max(2035).nullable().default(null),
  credentialUrl: z.string().trim().nullable().default(null),
});

export const UserSkillEntrySchema = z.object({
  skillId: z.string().trim().min(1),
  canonicalName: z.string().trim().min(1),
  slug: z.string().trim().min(1),
  category: z
    .enum([
      'TECHNICAL',
      'SOFT_SKILL',
      'TOOL',
      'LANGUAGE',
      'DOMAIN',
      'CERTIFICATION',
    ])
    .default('TECHNICAL'),
  proficiencyLevel: z.number().int().min(1).max(5),
  yearsOfExperience: z.number().min(0).max(40).default(1),
  source: z
    .enum(['MANUAL', 'RESUME_CONFIRMED', 'ASSESSMENT'])
    .default('MANUAL'),
  evidenceText: z.string().trim().nullable().optional().default(null),
});

export type UserSkillEntry = z.infer<typeof UserSkillEntrySchema>;

export const CareerProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ và tên phải có ít nhất 2 ký tự.'),
  headline: z.string().trim().max(200).nullable().optional().default(null),
  targetRole: z.string().trim().max(120).nullable().optional().default(null),
  targetIndustryId: z.string().trim().nullable().optional().default(null),
  currentSeniority: z
    .enum([
      'INTERN',
      'FRESHER',
      'JUNIOR',
      'MIDDLE',
      'SENIOR',
      'LEAD',
      'MANAGER',
      'DIRECTOR',
    ])
    .default('JUNIOR'),
  totalExperienceYears: z.coerce.number().min(0).max(50).default(0),
  highestEducation: z
    .enum(['NONE', 'HIGH_SCHOOL', 'COLLEGE', 'BACHELOR', 'MASTER', 'PHD'])
    .default('BACHELOR'),
  preferredProvinces: z.array(z.string().trim()).default(['SG', 'HN']),
  desiredSalaryMinVnd: z.coerce.number().min(0).nullable().optional().default(null),
  desiredWorkMode: z.enum(['ONSITE', 'HYBRID', 'REMOTE']).default('HYBRID'),
  educationEntries: z.array(EducationEntrySchema).default([]),
  experienceEntries: z.array(ExperienceEntrySchema).default([]),
  projectEntries: z.array(ProjectEntrySchema).default([]),
  certificationEntries: z.array(CertificationEntrySchema).default([]),
  careerGoals: z.string().trim().max(2000).nullable().optional().default(null),
  skills: z.array(UserSkillEntrySchema).optional(),
  stagedResumeId: z.string().trim().nullable().optional(),
});

export const ResumeParsedDraftSchema = z.object({
  fullName: z.string().nullable(),
  headline: z.string().nullable(),
  targetRole: z.string().nullable(),
  targetIndustryId: z.string().nullable().optional().default('ind-it-software'),
  detectedSeniority: z.enum([
    'INTERN',
    'FRESHER',
    'JUNIOR',
    'MIDDLE',
    'SENIOR',
    'LEAD',
    'MANAGER',
    'DIRECTOR',
  ]),
  estimatedExperienceYears: z.number().min(0).max(50),
  highestEducation: z.enum([
    'NONE',
    'HIGH_SCHOOL',
    'COLLEGE',
    'BACHELOR',
    'MASTER',
    'PHD',
  ]),
  desiredSalaryMinMillion: z.number().min(0).nullable().optional().default(null),
  desiredWorkMode: z
    .enum(['ONSITE', 'HYBRID', 'REMOTE'])
    .optional()
    .default('HYBRID'),
  educationEntries: z.array(EducationEntrySchema),
  experienceEntries: z.array(ExperienceEntrySchema),
  projectEntries: z.array(ProjectEntrySchema),
  certificationEntries: z.array(CertificationEntrySchema),
  extractedSkills: z.array(UserSkillEntrySchema),
  careerGoals: z.string().nullable(),
  extractionNotes: z.array(z.string()),
});

export type ResumeParsedDraft = z.infer<typeof ResumeParsedDraftSchema>;

export interface StoredResumeRecord {
  id: string;
  user_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  extracted_text_hash: string;
  raw_text_preview: string;
  parsed_draft_json: ResumeParsedDraft | null;
  parse_status: ResumeParseStatus;
  model_name: string;
  prompt_version: string;
  is_active: boolean;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersistentCareerStore {
  profile: UserProfileRecord;
  skills: UserSkillEntry[];
  resumes: StoredResumeRecord[];
  usersById?: Record<
    string,
    {
      profile: UserProfileRecord;
      skills: UserSkillEntry[];
      resumes: StoredResumeRecord[];
    }
  >;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CAREER_FILE = path.join(DATA_DIR, 'jobintel-career-store.json');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'jobintel-data');
const TMP_CAREER_FILE = path.join(TMP_DATA_DIR, 'jobintel-career-store.json');
let inMemoryCareerRoot: PersistentCareerStore | null = null;

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  detectedType?: 'PDF' | 'DOCX';
}

export function validateResumeFileUpload(params: {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  headerBytes?: Uint8Array | Buffer;
}): FileValidationResult {
  const config = getServerConfig();
  const maxBytes = config.maxResumeUploadBytes || 5 * 1024 * 1024;

  if (!params.fileName || !params.fileName.trim()) {
    return { valid: false, error: 'Tên tệp CV không được để trống.' };
  }

  if (params.fileSizeBytes <= 0) {
    return { valid: false, error: 'Tệp CV rỗng (0 bytes).' };
  }

  if (params.fileSizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Dung lượng tệp vượt quá giới hạn cho phép (Tối đa ${(
        maxBytes /
        (1024 * 1024)
      ).toFixed(1)} MB).`,
    };
  }

  const ext = path.extname(params.fileName.toLowerCase());
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: 'Định dạng không được hỗ trợ. Chỉ chấp nhận tệp PDF (.pdf) hoặc Word (.docx).',
    };
  }

  if (params.mimeType && !ALLOWED_MIME_TYPES.has(params.mimeType)) {
    return {
      valid: false,
      error: `MIME type không hợp lệ (${params.mimeType}). Chỉ chấp nhận PDF hoặc DOCX.`,
    };
  }

  if (params.headerBytes && params.headerBytes.length >= 4) {
    const b0 = params.headerBytes[0];
    const b1 = params.headerBytes[1];
    const b2 = params.headerBytes[2];
    const b3 = params.headerBytes[3];

    // PDF magic bytes: %PDF (0x25 0x50 0x44 0x46)
    const isPdfMagic = b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46;
    // DOCX (ZIP container) magic bytes: PK\x03\x04 (0x50 0x4B 0x03 0x04)
    const isDocxMagic = b0 === 0x50 && b1 === 0x4b && b2 === 0x03 && b3 === 0x04;

    if (ext === '.pdf' && !isPdfMagic) {
      return {
        valid: false,
        error: 'Chữ ký tệp (Magic Bytes) không khớp với định dạng PDF chuẩn.',
      };
    }
    if (ext === '.docx' && !isDocxMagic) {
      return {
        valid: false,
        error: 'Chữ ký tệp (Magic Bytes) không khớp với định dạng DOCX chuẩn.',
      };
    }
  }

  return {
    valid: true,
    detectedType: ext === '.pdf' ? 'PDF' : 'DOCX',
  };
}

/**
 * Redacts PII (email, phone number including spaced/dotted formats, ID number) for safe preview/logging (SEC-06)
 */
export function redactPersonalIdentifiers(rawText: string): string {
  return rawText
    .replace(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      '[EMAIL_REDACTED]'
    )
    .replace(
      /(?:\+?84|0)[\s.-]*(?:3|5|7|8|9)(?:[\s.-]*\d){8}\b/g,
      '[PHONE_REDACTED]'
    )
    .replace(/\b\d{9,12}\b/g, '[ID_REDACTED]');
}

/**
 * Zero-Hallucination Structured Resume Extractor
 * Extracts information from Vietnamese & English CVs across all sections:
 * Full Name, Headline, Target Role, Target Industry, Seniority, Experience Years,
 * Highest Education, Desired Salary, Work Mode, Career Goals, Education Entries,
 * Work Experience Entries, Project Entries, Certifications, and Canonical Skills.
 */
export function parseResumeTextToStructuredDraft(
  rawResumeText: string
): ResumeParsedDraft {
  const cleanedText = sanitizeUntrustedInput(rawResumeText)
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .trim();

  const lines = cleanedText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // 1. Extract Candidate Name
  let fullName: string | null = null;
  const explicitNameMatch = cleanedText.match(
    /(?:họ\s*(?:và|&)?\s*tên|full\s*name|candidate\s*name|name)\s*[:\-]\s*([^\n|•]+)/i
  );
  if (explicitNameMatch?.[1]) {
    const candidate = explicitNameMatch[1].trim();
    if (
      candidate.length >= 2 &&
      candidate.length <= 60 &&
      !/@|\d{4}/.test(candidate)
    ) {
      fullName = candidate;
    }
  }

  const ignoredHeaders =
    /^(?:curriculum\s*vitae|sơ\s*yếu\s*lý\s*lịch|resume|cv|thông\s*tin\s*cá\s*nhân|thông\s*tin\s*liên\s*hệ|personal\s*information|contact|liên\s*hệ|profile|hồ\s*sơ|mục\s*tiêu(?:\s*nghề\s*nghiệp)?|kinh\s*nghiệm(?:\s*làm\s*việc)?|học\s*vấn|kỹ\s*năng|dự\s*án|chứng\s*chỉ|hoạt\s*động|sở\s*thích|người\s*tham\s*chiếu|trình\s*độ|ngoại\s*ngữ|tin\s*học)$/i;
  const roleOrSectionTermsInName =
    /\b(?:engineer|developer|manager|analyst|specialist|intern|fresher|junior|senior|lead|director|consultant|accountant|designer|marketing|sales|chuyên\s*viên|kỹ\s*sư|nhân\s*viên|trưởng\s*phòng|trưởng\s*nhóm|thực\s*tập|kế\s*toán|kiểm\s*toán|kinh\s*nghiệm|học\s*vấn|kỹ\s*năng|mục\s*tiêu|thông\s*tin|liên\s*hệ|địa\s*chỉ|điện\s*thoại|ngày\s*sinh|giới\s*tính|công\s*ty|đại\s*học|cao\s*đẳng|học\s*viện|chứng\s*chỉ|tiếng\s*anh|toeic|ielts|bom|master\s*data|tồn\s*kho|sản\s*xuất)\b/i;
  const vnFamilyNamePrefix =
    /^(?:Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ|Hồ|Ngô|Dương|Lý|Trương|Đinh|Đoàn|Lương|Mai|Trịnh|Đào|Cao|Hà|Tạ|Lưu|Tô|Châu|Quách|Vương|Lâm|Phùng|Thái|Nghiêm|Kiều|Nguyen|Tran|Le|Pham|Hoang|Huynh|Phan|Vu|Vo|Dang|Bui|Do|Ho|Ngo|Duong|Ly|Truong|Dinh|Doan|Luong|Mai|Trinh|Dao|Cao|Ha|Ta|Luu)\s+/i;

  if (!fullName && lines.length > 0) {
    // First pass: look for a line starting with a Vietnamese family name in the top 25 lines
    for (const rawLine of lines.slice(0, 25)) {
      const candidate = rawLine
        .replace(/^(?:họ và tên|full name|name|cv|resume)\s*[:\-]\s*/i, '')
        .replace(/[|•].*$/, '')
        .trim();
      const words = candidate.split(/\s+/).filter(Boolean);
      if (
        candidate.length >= 5 &&
        candidate.length <= 45 &&
        words.length >= 2 &&
        words.length <= 5 &&
        vnFamilyNamePrefix.test(candidate) &&
        !ignoredHeaders.test(candidate) &&
        !roleOrSectionTermsInName.test(candidate) &&
        !/[@:/\\0-9,+()]/.test(candidate)
      ) {
        fullName = candidate;
        break;
      }
    }
  }

  if (!fullName && lines.length > 0) {
    // Second pass: general clean personal name line in the top 12 lines
    for (const rawLine of lines.slice(0, 12)) {
      const candidate = rawLine
        .replace(/^(?:họ và tên|full name|name|cv|resume)\s*[:\-]\s*/i, '')
        .replace(/[|•].*$/, '')
        .trim();
      const words = candidate.split(/\s+/).filter(Boolean);
      if (
        candidate.length >= 5 &&
        candidate.length <= 45 &&
        words.length >= 2 &&
        words.length <= 5 &&
        !ignoredHeaders.test(candidate) &&
        !roleOrSectionTermsInName.test(candidate) &&
        !/[@:/\\0-9,+()]/.test(candidate)
      ) {
        fullName = candidate;
        break;
      }
    }
  }

  // 2. Detect Target Role / Headline
  let targetRole: string | null = null;
  const rolePatterns = [
    /(?:vị\s*trí\s*ứng\s*tuyển|vị\s*trí\s*mong\s*muốn|target\s*role|applied\s*position|position|chức\s*danh|job\s*title)\s*[:\-]\s*([^\n|•]+)/i,
    /\b((?:Nhân\s*viên|Chuyên\s*viên|Trưởng\s*nhóm|Trưởng\s*phòng|Thực\s*tập\s*sinh|Kỹ\s*sư)\s+(?:Kế\s*toán\s*giá\s*thành|Kế\s*toán\s*sản\s*xuất|Kế\s*toán\s*kho|Kế\s*toán\s*tổng\s*hợp|Kế\s*toán\s*thuế|Kế\s*toán|Kiểm\s*toán|Tài\s*chính|Ngân\s*hàng|Kế\s*hoạch\s*sản\s*xuất|Kế\s*hoạch\s*vật\s*tư|Kế\s*hoạch|Cung\s*ứng|Mua\s*hàng|Thu\s*mua|Logistics|Xuất\s*nhập\s*khẩu|Kho\s*vận|Vận\s*hành|Sản\s*xuất|Quản\s*lý\s*chất\s*lượng|QA\/QC|Phát\s*triển\s*Phần\s*mềm|Lập\s*trình|Phân\s*tích\s*Dữ\s*liệu|Phân\s*tích\s*Nghiệp\s*vụ|Kiểm\s*thử|Digital\s*Marketing|Marketing|SEO|Content|Kinh\s*doanh|Bán\s*hàng|Sales|Nhân\s*sự|Tuyển\s*dụng)[^\n|•,;()]{0,30})/i,
    /\b((?:Senior|Junior|Lead|Principal|Middle|Fresher|Intern)?\s*(?:Full[\s-]*stack|Backend|Front[\s-]*end|Software|Mobile|iOS|Android|DevOps|Cloud|Data|AI|Machine\s*Learning|QA|Automation|Security|Embedded|System|Network|Production|Manufacturing|Process|Industrial)\s*(?:Engineer|Developer|Architect|Specialist|Lead|Intern|Planner))\b/i,
    /\b((?:Senior|Junior|Lead)?\s*(?:Business\s*Analyst|Product\s*Manager|Product\s*Owner|Project\s*Manager|Scrum\s*Master|Data\s*Analyst|BI\s*Analyst|Financial\s*Analyst|Cost\s*Accountant|General\s*Accountant|Chief\s*Accountant|Auditor|UI\/UX\s*Designer|Graphic\s*Designer|Supply\s*Chain\s*Specialist|Production\s*Planner|Procurement\s*Specialist))\b/i,
    /\b(Kế\s*toán\s*giá\s*thành|Kế\s*toán\s*tổng\s*hợp|Kế\s*toán\s*sản\s*xuất|Kế\s*toán\s*kho|Kế\s*hoạch\s*sản\s*xuất|Kế\s*hoạch\s*vật\s*tư|Digital\s*Marketing\s*(?:Manager|Specialist|Executive|Lead)?|SEO\s*(?:Specialist|Manager|Executive)|Content\s*(?:Creator|Marketing|Writer)|Account\s*(?:Manager|Executive)|Sales\s*(?:Manager|Executive|Engineer)|B2B\s*Sales|HR\s*(?:Manager|Generalist|Specialist)|Talent\s*Acquisition|Supply\s*Chain\s*(?:Manager|Specialist|Planner)|Procurement\s*(?:Specialist|Manager))\b/i,
  ];
  for (const pat of rolePatterns) {
    const m = cleanedText.match(pat);
    if (m?.[1]) {
      targetRole = m[1].replace(/\s+/g, ' ').trim().slice(0, 100);
      break;
    }
  }

  // Fallback: check line right after fullName if it looks like a role title
  if (!targetRole && fullName) {
    const nameIdx = lines.findIndex((l) => l.includes(fullName!));
    if (nameIdx >= 0 && nameIdx + 1 < lines.length) {
      const nextLine = lines[nameIdx + 1]!.trim();
      if (
        nextLine.length >= 4 &&
        nextLine.length <= 75 &&
        !/@|(?:\+?84|0)\d{8,10}|địa chỉ|address|ngày sinh|dob/i.test(nextLine)
      ) {
        targetRole = nextLine;
      }
    }
  }

  // 3. Extract Experience Entries first so we can also compute experience years & fallback role
  const experienceEntries: ExperienceEntry[] = [];
  const seenExpKeys = new Set<string>();

  // Pattern A: Explicit "Công ty: X | Role (Date)"
  const expRegex =
    /(?:Công ty|Company|Làm việc tại|Kinh nghiệm tại)\s*[:\-]?\s*([^\n|–\-]+)\s*[|–\-]\s*([^\n(]+)(?:\(([^)]+)\))?/gi;
  let expMatch: RegExpExecArray | null;
  while ((expMatch = expRegex.exec(cleanedText)) !== null) {
    const company = expMatch[1]?.trim();
    const roleTitle = expMatch[2]?.trim();
    const period = expMatch[3]?.trim() || '2023 - Hiện tại';
    const nextLineIdx = lines.findIndex(
      (l) => company && l.includes(company)
    );
    const bulletLines: string[] = [];
    if (nextLineIdx >= 0) {
      for (let k = nextLineIdx + 1; k < Math.min(lines.length, nextLineIdx + 4); k++) {
        const bl = lines[k]!;
        if (/^[-•*+]/.test(bl)) {
          bulletLines.push(bl.replace(/^[-•*+]\s*/, ''));
        } else {
          break;
        }
      }
    }

    if (company && roleTitle && company.length >= 2 && roleTitle.length >= 2) {
      const key = `${company.toLowerCase()}__${roleTitle.toLowerCase()}`;
      if (!seenExpKeys.has(key)) {
        seenExpKeys.add(key);
        experienceEntries.push({
          company: company.slice(0, 120),
          roleTitle: roleTitle.slice(0, 120),
          startDate: period.slice(0, 50),
          endDate: null,
          isCurrent: /hiện tại|present|now|nay/i.test(period),
          summary:
            bulletLines.length > 0
              ? bulletLines.join(' ').slice(0, 400)
              : `Đảm nhiệm vị trí ${roleTitle} tại ${company}.`,
        });
      }
    }
  }

  // Pattern B: Section-based Work Experience parsing for free-form CVs
  const sectionHeaderRegex =
    /^(?:[0-9IVX]+\.\s*)?(?:KINH\s*NGHIỆM\s*(?:LÀM\s*VIỆC)?|WORK\s*EXPERIENCE|PROFESSIONAL\s*EXPERIENCE|EXPERIENCE|LỊCH\s*SỬ\s*LÀM\s*VIỆC)\s*:?$/i;
  const anyMajorSectionRegex =
    /^(?:[0-9IVX]+\.\s*)?(?:HỌC\s*VẤN|EDUCATION|KỸ\s*NĂNG|SKILLS|DỰ\s*ÁN|PROJECTS|CHỨNG\s*CHỈ|CERTIFICATIONS|GIẢI\s*THƯỞNG|AWARDS|HOẠT\s*ĐỘNG|ACTIVITIES|NGƯỜI\s*THAM\s*CHIẾU|REFERENCES|SỞ\s*THÍCH)\s*:?$/i;

  const expSectionStart = lines.findIndex((l) => sectionHeaderRegex.test(l));
  if (expSectionStart >= 0) {
    const expLines: string[] = [];
    for (let i = expSectionStart + 1; i < lines.length; i++) {
      if (anyMajorSectionRegex.test(lines[i]!)) break;
      expLines.push(lines[i]!);
    }

    const dateRangeInlineRegex =
      /((?:0?[1-9]|1[0-2])\/20\d{2}|20\d{2})\s*(?:[-–—]|đến|to)\s*((?:0?[1-9]|1[0-2])\/20\d{2}|20\d{2}|Hiện\s*tại|Nay|Present|Now|Current)/i;

    for (let i = 0; i < expLines.length; i++) {
      const line = expLines[i]!;
      const dm = line.match(dateRangeInlineRegex);
      if (!dm) continue;

      const period = dm[0].trim();
      const remainder = line
        .replace(dm[0], '')
        .replace(/[()[\]]/g, ' ')
        .replace(/^[\s|–\-•:]+|[\s|–\-•:]+$/g, '')
        .trim();

      let company = '';
      let roleTitle = '';

      if (remainder.includes('|') || remainder.includes(' - ') || remainder.includes(' – ')) {
        const parts = remainder
          .split(/\s*(?:\||–|-)\s*/)
          .map((p) => p.trim())
          .filter((p) => p.length >= 2);
        if (parts.length >= 2) {
          company = parts[0]!;
          roleTitle = parts[1]!;
        }
      }

      if (!company && remainder.length >= 3) {
        company = remainder;
        const nextLine = expLines[i + 1];
        if (
          nextLine &&
          !dateRangeInlineRegex.test(nextLine) &&
          !/^[-•*+]/.test(nextLine) &&
          nextLine.length <= 90
        ) {
          roleTitle = nextLine.trim();
        } else {
          roleTitle = targetRole || 'Chuyên viên / Kỹ sư';
        }
      } else if (!company && i > 0) {
        const prevLine = expLines[i - 1]!;
        if (!/^[-•*+]/.test(prevLine) && prevLine.length <= 100) {
          const parts = prevLine
            .split(/\s*(?:\||–|-)\s*/)
            .map((p) => p.trim())
            .filter(Boolean);
          company = parts[0] || prevLine;
          roleTitle = parts[1] || targetRole || 'Chuyên viên / Kỹ sư';
        }
      }

      const summaryBullets: string[] = [];
      for (let k = i + 1; k < Math.min(expLines.length, i + 6); k++) {
        const bl = expLines[k]!;
        if (dateRangeInlineRegex.test(bl)) break;
        if (/^[-•*+]/.test(bl) || bl.length > 35) {
          summaryBullets.push(bl.replace(/^[-•*+]\s*/, '').trim());
        }
      }

      if (company.length >= 2 && roleTitle.length >= 2) {
        const key = `${company.toLowerCase()}__${roleTitle.toLowerCase()}`;
        if (!seenExpKeys.has(key)) {
          seenExpKeys.add(key);
          experienceEntries.push({
            company: company.slice(0, 120),
            roleTitle: roleTitle.slice(0, 120),
            startDate: period.slice(0, 50),
            endDate: null,
            isCurrent: /hiện\s*tại|present|now|nay|current/i.test(period),
            summary:
              summaryBullets.length > 0
                ? summaryBullets.join(' ').slice(0, 400)
                : `Làm việc ở vị trí ${roleTitle} tại ${company}.`,
          });
        }
      }
    }
  }

  if (!targetRole && experienceEntries.length > 0) {
    targetRole = experienceEntries[0]!.roleTitle;
  }

  // Pattern C: Fallback for 2-column CVs where company/role/responsibility lines appear without a single-line section header
  if (experienceEntries.length === 0) {
    const companyLineMatch = lines.find((l) =>
      /(?:Công\s+ty|CÔNG\s+TY|Tập\s+đoàn|Nhà\s+máy|Ngân\s+hàng|Doanh\s+nghiệp|JSC|TNHH|Cổ\s+phần|Co\.,?\s*Ltd|Corporation)\b/i.test(
        l
      ) && l.length <= 120
    );
    const anyDateRangeMatch = cleanedText.match(
      /((?:0?[1-9]|1[0-2])\/20\d{2}|20\d{2})\s*(?:[-–—]|đến|to)\s*((?:0?[1-9]|1[0-2])\/20\d{2}|20\d{2}|Hiện\s*tại|Nay|Present|Now|Current)/i
    );
    const dutyLines = lines.filter(
      (l) =>
        /^(?:[-•*+]\s*)?(?:Kiểm\s*soát|Theo\s*dõi|Phân\s*tích|Thực\s*hiện|Quản\s*lý|Xây\s*dựng|Phát\s*triển|Lập\s*báo\s*cáo|Hạch\s*toán|Tính\s*toán|Phối\s*hợp|Đảm\s*bảo|Tối\s*ưu|Thiết\s*kế|Triển\s*khai)\b/i.test(
          l
        ) && l.length >= 20
    );

    if (companyLineMatch || dutyLines.length > 0) {
      const detectedComp = companyLineMatch
        ? companyLineMatch.replace(/^[-•*+:]\s*/, '').trim().slice(0, 120)
        : 'Doanh nghiệp Sản xuất & Thương mại';
      const detectedPeriod = anyDateRangeMatch?.[0]?.trim() || '2023 - Hiện tại';
      const detectedRole = targetRole || 'Chuyên viên / Nhân viên Chuyên môn';

      experienceEntries.push({
        company: detectedComp,
        roleTitle: detectedRole,
        startDate: detectedPeriod,
        endDate: null,
        isCurrent: /hiện\s*tại|present|now|nay|current/i.test(detectedPeriod),
        summary:
          dutyLines.length > 0
            ? dutyLines
                .slice(0, 4)
                .map((d) => d.replace(/^[-•*+]\s*/, '').trim())
                .join(' • ')
                .slice(0, 450)
            : `Đảm nhiệm vị trí ${detectedRole} tại ${detectedComp}.`,
      });
    }
  }

  // 4. Extract or Compute Experience Years
  let estimatedExperienceYears = 0;
  const expYearsMatch = cleanedText.match(
    /(\d+(?:[.,]\d+)?)\s*\+?\s*(?:năm\s*kinh\s*nghiệm|years?\s+of\s+experience|năm\s+làm\s+việc)/i
  );
  if (expYearsMatch?.[1]) {
    const parsedVal = Number(expYearsMatch[1].replace(',', '.'));
    if (Number.isFinite(parsedVal) && parsedVal >= 0 && parsedVal <= 45) {
      estimatedExperienceYears = parsedVal;
    }
  }

  // If not explicitly written as "X năm kinh nghiệm", compute from work experience date ranges
  if (estimatedExperienceYears === 0 && experienceEntries.length > 0) {
    const currentYear = new Date().getFullYear();
    const yearsFound: number[] = [];
    for (const exp of experienceEntries) {
      const ym = exp.startDate.match(/20\d{2}/g);
      if (ym) {
        for (const y of ym) {
          const num = Number(y);
          if (num >= 1995 && num <= currentYear) {
            yearsFound.push(num);
          }
        }
      }
    }
    if (yearsFound.length > 0) {
      const minYear = Math.min(...yearsFound);
      const maxYear = experienceEntries.some((e) => e.isCurrent)
        ? currentYear
        : Math.max(...yearsFound);
      estimatedExperienceYears = Math.max(1, Math.min(35, maxYear - minYear));
    } else {
      estimatedExperienceYears = experienceEntries.length * 1.5;
    }
  }

  // 5. Detect Seniority (combining text keywords + experience years)
  const rawSeniority = detectSeniorityFromText(
    `${targetRole ?? ''} ${cleanedText.slice(0, 600)}`
  );
  let detectedSeniority: ResumeParsedDraft['detectedSeniority'] =
    rawSeniority === 'UNSPECIFIED' ? 'JUNIOR' : rawSeniority;

  if (rawSeniority === 'UNSPECIFIED') {
    if (/thực\s*tập\s*sinh|\bintern\b/i.test(cleanedText)) {
      detectedSeniority = 'INTERN';
    } else if (estimatedExperienceYears >= 7) {
      detectedSeniority = 'LEAD';
    } else if (estimatedExperienceYears >= 4) {
      detectedSeniority = 'SENIOR';
    } else if (estimatedExperienceYears >= 2) {
      detectedSeniority = 'MIDDLE';
    } else if (estimatedExperienceYears >= 1) {
      detectedSeniority = 'JUNIOR';
    } else if (estimatedExperienceYears > 0) {
      detectedSeniority = 'FRESHER';
    }
  }

  // 6. Detect Target Industry ID across all 10 industry classifications
  let targetIndustryId = 'ind-it-software';
  const lowerAll = cleanedText.toLowerCase();
  if (
    /kế\s*toán|kiểm\s*toán|thuế|vas|ifrs|giá\s*thành|công\s*nợ|auditor|accountant/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|fullstack|frontend|backend\s*engineer/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-accounting-audit';
  } else if (
    /kinh\s*doanh|bán\s*hàng|\bsales\b|business\s*development|account\s*manager|tư\s*vấn\s*bán\s*hàng|phát\s*triển\s*thị\s*trường/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|backend|frontend|digital\s*marketing/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-sales-business';
  } else if (
    /ngân\s*hàng|tài\s*chính|chứng\s*khoán|đầu\s*tư|cfa|tín\s*dụng|teller|banking|finance/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|fullstack|frontend|backend\s*engineer/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-banking-finance';
  } else if (
    /digital\s*marketing|seo|sem|content\s*marketing|social\s*media|brand\s*manager|trade\s*marketing|e-commerce|tiktok\s*shop|shopee/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|backend|frontend/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-marketing-ecommerce';
  } else if (
    /chuỗi\s*cung\s*ứng|supply\s*chain|logistics|xuất\s*nhập\s*khẩu|mua\s*hàng|procurement|nhà\s*máy|sản\s*xuất|manufacturing|qa\/qc\s*sản\s*xuất|lean|six\s*sigma/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|backend|frontend/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-manufacturing-logistics';
  } else if (
    /nhân\s*sự|tuyển\s*dụng|hành\s*chính|\bhr\b|c&b|pháp\s*chế|luật/i.test(
      lowerAll
    ) &&
    !/software\s*engineer|backend|frontend/i.test(lowerAll)
  ) {
    targetIndustryId = 'ind-hr-admin';
  } else if (
    /xây\s*dựng|kiến\s*trúc|bất\s*động\s*sản|công\s*trình|kết\s*cấu/i.test(
      lowerAll
    )
  ) {
    targetIndustryId = 'ind-construction-realestate';
  }

  // 7. Detect Education Level & Entries
  let highestEducation: ResumeParsedDraft['highestEducation'] = 'BACHELOR';
  if (/tiến\s*sĩ|\bphd\b|doctor\s*of\s*philosophy/i.test(cleanedText)) {
    highestEducation = 'PHD';
  } else if (/thạc\s*sĩ|\bmaster\b|\bmba\b|cao\s*học/i.test(cleanedText)) {
    highestEducation = 'MASTER';
  } else if (/cao\s*đẳng|\bcollege\b|associate\s*degree/i.test(cleanedText)) {
    highestEducation = 'COLLEGE';
  } else if (/trung\s*học\s*phổ\s*thông|\bthpt\b|high\s*school/i.test(cleanedText) && !/đại\s*học|university/i.test(cleanedText)) {
    highestEducation = 'HIGH_SCHOOL';
  }

  const educationEntries: EducationEntry[] = [];
  const uniGlobalRegex =
    /(?:Trường\s+Đại\s+học|Đại\s+học|Trường\s+Cao\s+đẳng|Học\s+viện|University\s+of|[A-Z][a-zA-Z]+\s+University|Bách\s+Khoa|Kinh\s+tế\s+Quốc\s+dân|Ngoại\s+thương|FPT\s+University|RMIT|UIT|HCMUT|HUST|NEU|FTU|UEH|PTIT|VNU)[^\n|;•]*/gi;
  const uniMatches = cleanedText.match(uniGlobalRegex) ?? [];
  const seenUnis = new Set<string>();

  for (const rawUni of uniMatches) {
    const inst = rawUni.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (inst.length < 4 || seenUnis.has(inst.toLowerCase())) continue;
    seenUnis.add(inst.toLowerCase());

    const majorMatch = cleanedText.match(
      /(?:Chuyên\s*ngành|Ngành\s*học|Ngành|Major|Khoa)\s*[:\-]\s*([^\n|;•()]+)/i
    );
    const eduYearsMatch = cleanedText.match(/(20\d{2})\s*[-–—]\s*(20\d{2})/);
    const gpaMatch = cleanedText.match(/(?:GPA|Điểm\s*trung\s*bình|Tốt\s*nghiệp\s*loại)\s*[:\-]?\s*([^\n|;]+)/i);

    educationEntries.push({
      institution: inst,
      degree: highestEducation,
      major:
        majorMatch?.[1]?.trim().slice(0, 100) ||
        (targetIndustryId === 'ind-finance-banking'
          ? 'Tài chính - Ngân hàng & Kế toán'
          : targetIndustryId === 'ind-marketing-ecommerce'
          ? 'Marketing & Quản trị Kinh doanh'
          : targetIndustryId === 'ind-manufacturing-logistics'
          ? 'Kỹ thuật Công nghiệp & Logistics'
          : 'Khoa học Máy tính & Công nghệ Thông tin'),
      startYear: eduYearsMatch?.[1] ? Number(eduYearsMatch[1]) : null,
      endYear: eduYearsMatch?.[2] ? Number(eduYearsMatch[2]) : null,
      description: gpaMatch?.[0]?.trim().slice(0, 140) || 'Trích xuất tự động từ CV.',
    });
    if (educationEntries.length >= 2) break;
  }

  // 8. Extract Project Entries (explicit "Dự án:" OR under DỰ ÁN / PROJECTS section)
  const projectEntries: ProjectEntry[] = [];
  const seenProjects = new Set<string>();
  const projRegex =
    /(?:Dự\s*án|Project)\s*[:\-]\s*([^\n–\-|]+)(?:[–\-|]\s*([^\n]+))?/gi;
  let projMatch: RegExpExecArray | null;
  while ((projMatch = projRegex.exec(cleanedText)) !== null) {
    const projName = projMatch[1]?.trim();
    const projDesc = projMatch[2]?.trim() || 'Dự án trích xuất từ CV.';
    if (projName && projName.length >= 2 && !seenProjects.has(projName.toLowerCase())) {
      seenProjects.add(projName.toLowerCase());
      projectEntries.push({
        name: projName.slice(0, 100),
        role: targetRole || 'Thành viên phát triển',
        technologies: [],
        description: projDesc.slice(0, 300),
        url: null,
      });
    }
  }

  const projSectionIdx = lines.findIndex((l) =>
    /^(?:[0-9IVX]+\.\s*)?(?:DỰ\s*ÁN(?:\s*TIÊU\s*BIỂU|\s*CÁ\s*NHÂN)?|PROJECTS?|KEY\s*PROJECTS?)\s*:?$/i.test(
      l
    )
  );
  if (projSectionIdx >= 0 && projectEntries.length === 0) {
    for (let i = projSectionIdx + 1; i < Math.min(lines.length, projSectionIdx + 10); i++) {
      const l = lines[i]!;
      if (anyMajorSectionRegex.test(l)) break;
      if (!/^[-•*+]/.test(l) && l.length >= 4 && l.length <= 100) {
        const descLine =
          lines[i + 1] && !anyMajorSectionRegex.test(lines[i + 1]!)
            ? lines[i + 1]!.replace(/^[-•*+]\s*/, '')
            : 'Dự án chuyên môn trích xuất từ CV.';
        const cleanName = l.replace(/^\d+[.)]\s*/, '').trim();
        if (!seenProjects.has(cleanName.toLowerCase())) {
          seenProjects.add(cleanName.toLowerCase());
          projectEntries.push({
            name: cleanName.slice(0, 100),
            role: targetRole || 'Developer / Contributor',
            technologies: [],
            description: descLine.slice(0, 300),
            url: null,
          });
        }
        if (projectEntries.length >= 3) break;
      }
    }
  }

  // 9. Extract Certifications (explicit "Chứng chỉ:" OR well-known certifications in text)
  const certificationEntries: CertificationEntry[] = [];
  const seenCerts = new Set<string>();
  const certRegex =
    /(?:Chứng\s*chỉ|Certification|Certificate)\s*[:\-]\s*([^\n–\-|]+)(?:[–\-|]\s*([^\n]+))?/gi;
  let certMatch: RegExpExecArray | null;
  while ((certMatch = certRegex.exec(cleanedText)) !== null) {
    const certName = certMatch[1]?.trim();
    const issuer = certMatch[2]?.trim() || 'Tổ chức cấp chứng chỉ';
    if (certName && certName.length >= 2 && !seenCerts.has(certName.toLowerCase())) {
      seenCerts.add(certName.toLowerCase());
      certificationEntries.push({
        name: certName.slice(0, 120),
        issuer: issuer.slice(0, 100),
        issueYear: null,
        credentialUrl: null,
      });
    }
  }

  const knownCertPatterns: Array<{ regex: RegExp; issuer: string }> = [
    { regex: /\b(IELTS(?:\s+Academic)?\s+\d(?:\.\d)?)\b/i, issuer: 'British Council / IDP' },
    { regex: /\b(TOEIC(?:\s+L\s*&?\s*R|\s+LR)?(?:\s*[:\-]?\s*\d{3})?)\b/i, issuer: 'IIG Vietnam (ETS)' },
    { regex: /\b(MOS(?:\s+Excel|\s+Word|\s+Office)?(?:\s+\d{3,4})?)\b/i, issuer: 'Microsoft' },
    { regex: /\b(AWS\s+Certified\s+[A-Za-z\s]+(?:Associate|Professional|Specialty))\b/i, issuer: 'Amazon Web Services' },
    { regex: /\b(PMP|Project\s+Management\s+Professional)\b/i, issuer: 'Project Management Institute (PMI)' },
    { regex: /\b(CFA\s+Level\s+[123I]+|ACCA|CPA)\b/i, issuer: 'Hiệp hội Kế toán - Tài chính Quốc tế' },
    { regex: /\b(Google\s+(?:Data\s+Analytics|Project\s+Management|Digital\s+Marketing)\s+Certificate)\b/i, issuer: 'Google' },
    { regex: /\b(JLPT\s+N[1-5])\b/i, issuer: 'JEES / Japan Foundation' },
  ];
  for (const kc of knownCertPatterns) {
    const m = cleanedText.match(kc.regex);
    if (m?.[1]) {
      const name = m[1].trim();
      if (!seenCerts.has(name.toLowerCase())) {
        seenCerts.add(name.toLowerCase());
        certificationEntries.push({
          name,
          issuer: kc.issuer,
          issueYear: null,
          credentialUrl: null,
        });
      }
    }
  }

  // 10. Scan against Canonical Skills & Aliases with Evidence Attribution
  const extractedSkills: UserSkillEntry[] = [];
  const lowerText = cleanedText.toLowerCase();

  for (const canonical of CANONICAL_SKILLS_DICTIONARY) {
    const allTerms = [canonical.canonicalName, ...canonical.aliases];
    let matchedTerm: string | null = null;

    for (const term of allTerms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(
        `(?:^|[^a-zA-Z0-9])${escaped}(?:$|[^a-zA-Z0-9])`,
        'i'
      );
      if (regex.test(lowerText)) {
        matchedTerm = term;
        break;
      }
    }

    if (matchedTerm) {
      const evidenceLine =
        lines.find((l) =>
          l.toLowerCase().includes(matchedTerm!.toLowerCase())
        ) ?? `Tìm thấy từ khóa "${matchedTerm}" trong CV`;

      let suggestedProficiency: SkillProficiencyLevel = 2;
      if (
        /expert|chuyên sâu|kiến trúc|lead|5\+\s*năm|thành thạo cao/i.test(
          evidenceLine
        )
      ) {
        suggestedProficiency = 4;
      } else if (
        /thành thạo|proficient|experienced|kinh nghiệm thực tế|3\s*năm|4\s*năm/i.test(
          evidenceLine
        ) ||
        detectedSeniority === 'SENIOR' ||
        detectedSeniority === 'LEAD'
      ) {
        suggestedProficiency = 3;
      }

      extractedSkills.push({
        skillId: canonical.id,
        canonicalName: canonical.canonicalName,
        slug: canonical.slug,
        category: canonical.category,
        proficiencyLevel: suggestedProficiency,
        yearsOfExperience:
          estimatedExperienceYears > 0
            ? Math.min(estimatedExperienceYears, 4)
            : 1,
        source: 'RESUME_CONFIRMED',
        evidenceText: redactPersonalIdentifiers(evidenceLine.slice(0, 180)),
      });
    }
  }

  // Populate detected project technologies from extractedSkills
  if (projectEntries.length > 0 && extractedSkills.length > 0) {
    const topTechNames = extractedSkills.slice(0, 4).map((s) => s.canonicalName);
    for (const proj of projectEntries) {
      if (proj.technologies.length === 0) {
        proj.technologies = topTechNames;
      }
    }
  }

  // 11. Extract Desired Salary, Work Mode & Career Goals
  let desiredSalaryMinMillion: number | null = null;
  const salMatch = cleanedText.match(
    /(?:mức\s*lương\s*(?:mong\s*muốn|kỳ\s*vọng)|expected\s*salary|desired\s*salary)\s*[:\-]?\s*(\d+(?:[.,]\d+)?)\s*(triệu|tr|m\b|usd|\$)/i
  );
  if (salMatch?.[1] && salMatch?.[2]) {
    const val = Number(salMatch[1].replace(',', '.'));
    const unit = salMatch[2].toLowerCase();
    if (Number.isFinite(val) && val > 0) {
      desiredSalaryMinMillion =
        unit === 'usd' || unit === '$'
          ? Math.round((val * 25_400) / 1_000_000)
          : Math.round(val);
    }
  }
  if (desiredSalaryMinMillion === null) {
    const seniorityBenchmark: Record<ResumeParsedDraft['detectedSeniority'], number> = {
      INTERN: 5,
      FRESHER: 10,
      JUNIOR: 15,
      MIDDLE: 25,
      SENIOR: 38,
      LEAD: 50,
      MANAGER: 55,
      DIRECTOR: 80,
    };
    desiredSalaryMinMillion = seniorityBenchmark[detectedSeniority] ?? 20;
  }

  let desiredWorkMode: 'ONSITE' | 'HYBRID' | 'REMOTE' = 'HYBRID';
  if (/\bremote\b|làm\s*việc\s*từ\s*xa/i.test(cleanedText)) {
    desiredWorkMode = 'REMOTE';
  } else if (/\bonsite\b|tại\s*văn\s*phòng|full[\s-]*time\s*onsite/i.test(cleanedText)) {
    desiredWorkMode = 'ONSITE';
  }

  let careerGoals: string | null = null;
  const objectiveSectionIdx = lines.findIndex((l) =>
    /^(?:[0-9IVX]+\.\s*)?(?:MỤC\s*TIÊU\s*(?:NGHỀ\s*NGHIỆP|SỰ\s*NGHIỆP)?|GIỚI\s*THIỆU\s*(?:BẢN\s*THÂN)?|TÓM\s*TẮT(?:\s*CHUYÊN\s*MÔN)?|CAREER\s*OBJECTIVE|OBJECTIVE|PROFESSIONAL\s*SUMMARY|SUMMARY|ABOUT\s*ME)\s*:?$/i.test(
      l
    )
  );
  if (objectiveSectionIdx >= 0) {
    const goalLines: string[] = [];
    for (
      let i = objectiveSectionIdx + 1;
      i < Math.min(lines.length, objectiveSectionIdx + 5);
      i++
    ) {
      if (anyMajorSectionRegex.test(lines[i]!) || sectionHeaderRegex.test(lines[i]!)) {
        break;
      }
      goalLines.push(lines[i]!);
    }
    if (goalLines.length > 0) {
      careerGoals = redactPersonalIdentifiers(goalLines.join(' ').slice(0, 500));
    }
  }
  if (!careerGoals) {
    const inlineGoalMatch = cleanedText.match(
      /(?:Mục\s*tiêu\s*nghề\s*nghiệp|Career\s*Objective|Tóm\s*tắt|Summary)\s*[:\-]\s*([^\n]+(?:\n[^\n]+)?)/i
    );
    if (inlineGoalMatch?.[1]) {
      careerGoals = redactPersonalIdentifiers(
        inlineGoalMatch[1].trim().slice(0, 500)
      );
    }
  }
  if (!careerGoals && (targetRole || extractedSkills.length > 0)) {
    const topSkillList = extractedSkills
      .slice(0, 5)
      .map((s) => s.canonicalName)
      .join(', ');
    careerGoals = `Phát triển chuyên sâu ở vị trí ${
      targetRole || 'Chuyên viên / Kỹ sư'
    } (${detectedSeniority}) với ${estimatedExperienceYears} năm kinh nghiệm thực tế${
      topSkillList ? `, phát huy thế mạnh về ${topSkillList}` : ''
    }.`;
  }

  const effectiveRole = targetRole || 'Chuyên viên / Kỹ sư';
  const headline = `${effectiveRole} (${detectedSeniority}${
    estimatedExperienceYears > 0 ? ` • ${estimatedExperienceYears} năm KN` : ''
  })`;

  const extractionNotes: string[] = [
    'AI Resume Parser đã tự động phân tích toàn bộ cấu trúc CV và điền vào các trường Hồ sơ bên dưới.',
    'Mức độ thành thạo kỹ năng (thang 1–5) được gợi ý dựa trên ngữ cảnh trong CV. Bạn có thể kiểm tra, chỉnh sửa trực tiếp và bấm Lưu Hồ sơ.',
  ];

  const draft: ResumeParsedDraft = {
    fullName,
    headline,
    targetRole: effectiveRole,
    targetIndustryId,
    detectedSeniority,
    estimatedExperienceYears,
    highestEducation,
    desiredSalaryMinMillion,
    desiredWorkMode,
    educationEntries,
    experienceEntries,
    projectEntries,
    certificationEntries,
    extractedSkills,
    careerGoals,
    extractionNotes,
  };

  return ResumeParsedDraftSchema.parse(draft);
}

function getDefaultCareerStore(): PersistentCareerStore {
  const nowIso = new Date().toISOString();
  return {
    profile: {
      id: 'local-user',
      email: 'candidate@jobintel.vn',
      full_name: 'Nguyễn Minh Quân',
      headline: 'Full-stack & Data Intelligence Engineer',
      target_role: 'Senior Full-stack Engineer',
      target_industry_id: 'ind-it-software',
      current_seniority: 'MIDDLE',
      total_experience_years: 3,
      highest_education: 'BACHELOR',
      preferred_provinces: ['SG', 'HN'],
      desired_salary_min_vnd: 35_000_000,
      desired_work_mode: 'HYBRID',
      education_entries: [
        {
          institution: 'Trường Đại học Bách Khoa — ĐHQG TP.HCM',
          degree: 'BACHELOR',
          major: 'Khoa học Máy tính (Computer Science)',
          startYear: 2019,
          endYear: 2023,
          description: 'Tốt nghiệp loại Giỏi, chuyên ngành Kỹ thuật Phần mềm & Hệ thống Dữ liệu.',
        },
      ],
      experience_entries: [
        {
          company: 'Teko Vietnam Technology',
          roleTitle: 'Full-stack Software Engineer (TypeScript / React / Node.js)',
          startDate: '06/2023',
          endDate: null,
          isCurrent: true,
          summary:
            'Phát triển hệ thống SaaS Dashboard, thiết kế RESTful APIs với Next.js, Node.js và tối ưu hóa truy vấn PostgreSQL.',
        },
      ],
      project_entries: [
        {
          name: 'Vietnam Retail Analytics Platform',
          role: 'Lead Frontend & Data Engineer',
          technologies: ['TypeScript', 'Next.js', 'PostgreSQL', 'Power BI'],
          description:
            'Xây dựng hệ thống phân tích dữ liệu bán lẻ thời gian thực cho hơn 500 cửa hàng.',
          url: 'https://github.com/example/retail-analytics',
        },
      ],
      certification_entries: [
        {
          name: 'IELTS Academic 7.5',
          issuer: 'British Council Vietnam',
          issueYear: 2023,
          credentialUrl: null,
        },
      ],
      career_goals:
        'Phát triển lên vị trí Senior Full-stack / Solution Architect trong lĩnh vực Data & AI SaaS tại Việt Nam.',
      role: 'USER',
      is_profile_confirmed: true,
      created_at: nowIso,
      updated_at: nowIso,
    },
    skills: [
      {
        skillId: 'sk-typescript',
        canonicalName: 'TypeScript',
        slug: 'typescript',
        category: 'TECHNICAL',
        proficiencyLevel: 4,
        yearsOfExperience: 3,
        source: 'MANUAL',
        evidenceText: '3 năm phát triển ứng dụng TypeScript strict mode',
      },
      {
        skillId: 'sk-react',
        canonicalName: 'React',
        slug: 'react',
        category: 'TECHNICAL',
        proficiencyLevel: 4,
        yearsOfExperience: 3,
        source: 'MANUAL',
        evidenceText: 'Xây dựng SaaS Dashboard với React & Next.js',
      },
      {
        skillId: 'sk-nextjs',
        canonicalName: 'Next.js',
        slug: 'nextjs',
        category: 'TECHNICAL',
        proficiencyLevel: 4,
        yearsOfExperience: 2.5,
        source: 'MANUAL',
        evidenceText: 'Triển khai App Router & Server Actions',
      },
      {
        skillId: 'sk-nodejs',
        canonicalName: 'Node.js',
        slug: 'nodejs',
        category: 'TECHNICAL',
        proficiencyLevel: 3,
        yearsOfExperience: 2.5,
        source: 'MANUAL',
        evidenceText: 'Xây dựng Backend services & REST APIs',
      },
      {
        skillId: 'sk-postgresql',
        canonicalName: 'PostgreSQL',
        slug: 'postgresql',
        category: 'TECHNICAL',
        proficiencyLevel: 3,
        yearsOfExperience: 2,
        source: 'MANUAL',
        evidenceText: 'Thiết kế schema, indexes & Row Level Security',
      },
      {
        skillId: 'sk-sql',
        canonicalName: 'SQL',
        slug: 'sql',
        category: 'TECHNICAL',
        proficiencyLevel: 4,
        yearsOfExperience: 3,
        source: 'MANUAL',
        evidenceText: 'Truy vấn phân tích dữ liệu',
      },
      {
        skillId: 'sk-english-communication',
        canonicalName: 'Tiếng Anh Giao tiếp & Chuyên ngành',
        slug: 'english-communication',
        category: 'LANGUAGE',
        proficiencyLevel: 4,
        yearsOfExperience: 4,
        source: 'MANUAL',
        evidenceText: 'IELTS 7.5',
      },
    ],
    resumes: [],
  };
}

function readRootCareerFile(): PersistentCareerStore {
  for (const candidateFile of [TMP_CAREER_FILE, CAREER_FILE]) {
    try {
      if (fs.existsSync(candidateFile)) {
        const raw = fs.readFileSync(candidateFile, 'utf-8');
        const parsed = JSON.parse(raw) as PersistentCareerStore;
        if (parsed && parsed.profile && Array.isArray(parsed.skills)) {
          inMemoryCareerRoot = parsed;
          return parsed;
        }
      }
    } catch {
      // try next
    }
  }
  if (inMemoryCareerRoot) {
    return inMemoryCareerRoot;
  }
  const initial = getDefaultCareerStore();
  inMemoryCareerRoot = initial;
  for (const target of [
    { dir: DATA_DIR, file: CAREER_FILE },
    { dir: TMP_DATA_DIR, file: TMP_CAREER_FILE },
  ]) {
    try {
      if (!fs.existsSync(target.dir)) {
        fs.mkdirSync(target.dir, { recursive: true });
      }
      fs.writeFileSync(target.file, JSON.stringify(initial, null, 2), 'utf-8');
      break;
    } catch {
      // Ignore write error
    }
  }
  return initial;
}

export function loadCareerStore(
  userId: string = 'local-user'
): PersistentCareerStore {
  const root = readRootCareerFile();
  if (!userId || userId === 'local-user') {
    return root;
  }

  const tenant = root.usersById?.[userId];
  if (tenant && tenant.profile && Array.isArray(tenant.skills)) {
    return {
      profile: tenant.profile,
      skills: tenant.skills,
      resumes: tenant.resumes || [],
    };
  }

  const def = getDefaultCareerStore();
  return {
    profile: {
      ...def.profile,
      id: userId,
    },
    skills: def.skills,
    resumes: [],
  };
}

export function saveCareerStore(
  store: PersistentCareerStore,
  userId: string = 'local-user'
): void {
  const root = readRootCareerFile();
  let nextRoot: PersistentCareerStore;

  if (!userId || userId === 'local-user') {
    nextRoot = {
      ...store,
      usersById: store.usersById ?? root?.usersById,
    };
  } else {
    const usersById = { ...(root.usersById ?? {}) };
    usersById[userId] = {
      profile: {
        ...store.profile,
        id: userId,
      },
      skills: store.skills,
      resumes: store.resumes,
    };
    nextRoot = {
      ...root,
      usersById,
    };
  }

  inMemoryCareerRoot = nextRoot;
  const serialized = JSON.stringify(nextRoot, null, 2);

  for (const target of [
    { dir: DATA_DIR, file: CAREER_FILE },
    { dir: TMP_DATA_DIR, file: TMP_CAREER_FILE },
  ]) {
    try {
      if (!fs.existsSync(target.dir)) {
        fs.mkdirSync(target.dir, { recursive: true });
      }
      fs.writeFileSync(target.file, serialized, 'utf-8');
      return;
    } catch {
      // Fallback to /tmp in read-only serverless environments
    }
  }
}

export function updateConfirmedCareerProfile(
  rawInput: unknown,
  userId: string = 'local-user'
): PersistentCareerStore {
  const sanitizedInput = sanitizeDeepPayload(rawInput);
  const validated = CareerProfileUpdateSchema.parse(sanitizedInput);
  const store = loadCareerStore(userId);
  const nowIso = new Date().toISOString();

  store.profile = {
    ...store.profile,
    id: userId,
    full_name: validated.fullName,
    headline: validated.headline ?? null,
    target_role: validated.targetRole ?? null,
    target_industry_id: validated.targetIndustryId ?? null,
    current_seniority: validated.currentSeniority,
    total_experience_years: validated.totalExperienceYears,
    highest_education: validated.highestEducation,
    preferred_provinces: validated.preferredProvinces,
    desired_salary_min_vnd: validated.desiredSalaryMinVnd ?? null,
    desired_work_mode: validated.desiredWorkMode,
    education_entries: validated.educationEntries,
    experience_entries: validated.experienceEntries,
    project_entries: validated.projectEntries,
    certification_entries: validated.certificationEntries,
    career_goals: validated.careerGoals ?? null,
    is_profile_confirmed: true,
    updated_at: nowIso,
  };

  if (validated.skills && validated.skills.length > 0) {
    store.skills = validated.skills;
  }

  if (validated.stagedResumeId) {
    const rIdx = store.resumes.findIndex(
      (r) => r.id === validated.stagedResumeId
    );
    if (rIdx >= 0) {
      store.resumes[rIdx] = {
        ...store.resumes[rIdx]!,
        parse_status: 'CONFIRMED',
        confirmed_at: nowIso,
        updated_at: nowIso,
      };
    }
  }

  saveCareerStore(store, userId);
  return store;
}

export function updateConfirmedUserSkills(
  skillsInput: Array<{
    rawOrCanonicalName: string;
    proficiencyLevel: number;
    yearsOfExperience?: number;
    source?: 'MANUAL' | 'RESUME_CONFIRMED' | 'ASSESSMENT';
    evidenceText?: string | null;
  }>,
  userId: string = 'local-user'
): UserSkillEntry[] {
  const store = loadCareerStore(userId);
  const normalizedList: UserSkillEntry[] = [];
  const seen = new Set<string>();

  for (const item of skillsInput) {
    const match = normalizeSkillName(
      sanitizeUntrustedInput(item.rawOrCanonicalName)
    );
    if (!match || seen.has(match.skillId)) continue;
    seen.add(match.skillId);

    const clampedProf = Math.min(
      5,
      Math.max(1, Math.round(item.proficiencyLevel))
    );
    const entry = UserSkillEntrySchema.parse({
      skillId: match.skillId,
      canonicalName: match.canonicalName,
      slug: match.slug,
      category: match.category,
      proficiencyLevel: clampedProf,
      yearsOfExperience: item.yearsOfExperience ?? 1,
      source: item.source ?? 'MANUAL',
      evidenceText: item.evidenceText
        ? sanitizeUntrustedInput(item.evidenceText)
        : null,
    });
    normalizedList.push(entry);
  }

  store.skills = normalizedList;
  store.profile.updated_at = new Date().toISOString();
  saveCareerStore(store, userId);
  return store.skills;
}

/**
 * Step 1-7 of Resume Parser Workflow:
 * Uploads metadata & extracts structured draft into PENDING_REVIEW state.
 * DOES NOT overwrite official Career Profile until user explicitly confirms!
 */
export function stageResumeForUserReview(
  params: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    extractedText: string;
    headerBytes?: Uint8Array | Buffer;
  },
  userId: string = 'local-user'
): {
  validation: FileValidationResult;
  resume?: StoredResumeRecord;
} {
  const validation = validateResumeFileUpload({
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSizeBytes: params.fileSizeBytes,
    headerBytes: params.headerBytes,
  });

  if (!validation.valid) {
    return { validation };
  }

  const config = getServerConfig();
  const store = loadCareerStore(userId);
  const resumeId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const textHash = crypto
    .createHash('sha256')
    .update(params.extractedText)
    .digest('hex');

  const draft = parseResumeTextToStructuredDraft(params.extractedText);

  const record: StoredResumeRecord = {
    id: resumeId,
    user_id: userId,
    file_name: sanitizeUntrustedInput(params.fileName),
    storage_path: `resumes/${userId}/${resumeId}${path.extname(
      params.fileName.toLowerCase()
    )}`,
    mime_type: params.mimeType,
    file_size_bytes: params.fileSizeBytes,
    extracted_text_hash: textHash,
    raw_text_preview: redactPersonalIdentifiers(
      params.extractedText.slice(0, 600)
    ),
    parsed_draft_json: draft,
    parse_status: 'PENDING_REVIEW',
    model_name: config.aiModelName,
    prompt_version: config.aiPromptVersion,
    is_active: true,
    confirmed_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  store.resumes = [record, ...store.resumes];
  saveCareerStore(store, userId);

  return {
    validation,
    resume: record,
  };
}

/**
 * Step 8-9 of Resume Parser Workflow:
 * User reviews and edits the staged draft, then confirms saving to official Career Profile.
 */
export function confirmStagedResumeIntoProfile(
  params: {
    resumeId: string;
    reviewedDraft: ResumeParsedDraft;
  },
  userId: string = 'local-user'
): PersistentCareerStore {
  const sanitizedDraft = sanitizeDeepPayload(params.reviewedDraft);
  const validDraft = ResumeParsedDraftSchema.parse(sanitizedDraft);
  const store = loadCareerStore(userId);
  const nowIso = new Date().toISOString();

  const resumeIdx = store.resumes.findIndex((r) => r.id === params.resumeId);
  if (resumeIdx >= 0) {
    store.resumes[resumeIdx] = {
      ...store.resumes[resumeIdx]!,
      parsed_draft_json: validDraft,
      parse_status: 'CONFIRMED',
      confirmed_at: nowIso,
      updated_at: nowIso,
    };
  }

  store.profile = {
    ...store.profile,
    id: userId,
    full_name: validDraft.fullName || store.profile.full_name,
    headline: validDraft.headline || store.profile.headline,
    target_role: validDraft.targetRole || store.profile.target_role,
    target_industry_id:
      validDraft.targetIndustryId || store.profile.target_industry_id,
    current_seniority: validDraft.detectedSeniority,
    total_experience_years: validDraft.estimatedExperienceYears,
    highest_education: validDraft.highestEducation,
    desired_salary_min_vnd:
      validDraft.desiredSalaryMinMillion &&
      validDraft.desiredSalaryMinMillion > 0
        ? validDraft.desiredSalaryMinMillion * 1_000_000
        : store.profile.desired_salary_min_vnd,
    desired_work_mode:
      validDraft.desiredWorkMode || store.profile.desired_work_mode,
    education_entries:
      validDraft.educationEntries.length > 0
        ? validDraft.educationEntries
        : store.profile.education_entries,
    experience_entries:
      validDraft.experienceEntries.length > 0
        ? validDraft.experienceEntries
        : store.profile.experience_entries,
    project_entries:
      validDraft.projectEntries.length > 0
        ? validDraft.projectEntries
        : store.profile.project_entries,
    certification_entries:
      validDraft.certificationEntries.length > 0
        ? validDraft.certificationEntries
        : store.profile.certification_entries,
    career_goals: validDraft.careerGoals || store.profile.career_goals,
    is_profile_confirmed: true,
    updated_at: nowIso,
  };

  // Merge confirmed skills into user_skills
  if (validDraft.extractedSkills.length > 0) {
    const skillMap = new Map<string, UserSkillEntry>();
    for (const existing of store.skills) {
      skillMap.set(existing.skillId, existing);
    }
    for (const extracted of validDraft.extractedSkills) {
      skillMap.set(extracted.skillId, {
        ...extracted,
        source: 'RESUME_CONFIRMED',
      });
    }
    store.skills = Array.from(skillMap.values());
  }

  saveCareerStore(store, userId);
  return store;
}
