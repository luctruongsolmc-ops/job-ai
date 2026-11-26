// ============================================================================
// CSV PARSER & INGESTION VALIDATOR — JOBINTEL AI
// Handles RFC-4180 CSV parsing (quoted fields, commas, newlines inside quotes)
// and maps flexible Vietnamese/English column headers to RawJobImportRow
// ============================================================================

import { z } from 'zod';

export const RawJobImportRowSchema = z.object({
  externalId: z.string().trim().optional().nullable(),
  title: z.string().trim().min(2, 'Tiêu đề công việc phải có ít nhất 2 ký tự.'),
  companyName: z.string().trim().min(2, 'Tên doanh nghiệp phải có ít nhất 2 ký tự.'),
  industry: z.string().trim().optional().nullable(),
  category: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  workMode: z.string().trim().optional().nullable(),
  salary: z.string().trim().optional().nullable(),
  experienceYears: z.union([z.string(), z.number()]).optional().nullable(),
  seniority: z.string().trim().optional().nullable(),
  educationLevel: z.string().trim().optional().nullable(),
  employmentType: z.string().trim().optional().nullable(),
  skills: z.union([z.string(), z.array(z.string())]).optional().nullable(),
  description: z
    .string()
    .trim()
    .min(10, 'Mô tả công việc (JD) phải có ít nhất 10 ký tự.'),
  requirements: z.string().trim().optional().nullable(),
  benefits: z.string().trim().optional().nullable(),
  postedDate: z.string().trim().optional().nullable(),
  originalUrl: z.string().trim().optional().nullable(),
  sourceName: z.string().trim().optional().nullable(),
});

export type RawJobImportRow = z.infer<typeof RawJobImportRowSchema>;

/**
 * RFC-4180 compliant CSV string parser supporting quoted values with commas and newlines
 */
export function parseCsvToObjects(csvText: string): Array<Record<string, string>> {
  const cleanedText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanedText) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let insideQuotes = false;

  for (let i = 0; i < cleanedText.length; i++) {
    const char = cleanedText[i];
    const nextChar = cleanedText[i + 1];

    if (insideQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i++;
      } else if (char === '"') {
        insideQuotes = false;
      } else {
        currentCell += char;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
      } else if (char === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0]!.map((h) => h.trim().toLowerCase());
  const objects: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]!;
    if (row.every((cell) => cell === '')) continue;

    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (key) {
        obj[key] = row[c] ?? '';
      }
    }
    objects.push(obj);
  }

  return objects;
}

const HEADER_ALIASES: Record<keyof RawJobImportRow, string[]> = {
  externalId: ['external_id', 'externalid', 'id', 'job_id', 'ma_tin'],
  title: ['title', 'job_title', 'original_title', 'chuc_danh', 'vi_tri', 'ten_cong_viec'],
  companyName: ['company', 'company_name', 'companyname', 'cong_ty', 'doanh_nghiep'],
  industry: ['industry', 'nganh', 'nganh_nghe'],
  category: ['category', 'job_category', 'nhom_nghe', 'chuyen_mon'],
  location: ['location', 'dia_diem', 'province', 'tinh_thanh', 'thanh_pho'],
  workMode: ['work_mode', 'workmode', 'hinh_thuc_lam_viec'],
  salary: ['salary', 'salary_raw', 'muc_luong', 'luong'],
  experienceYears: ['experience', 'experience_years', 'kinh_nghiem', 'so_nam_kinh_nghiem'],
  seniority: ['seniority', 'seniority_level', 'cap_bac', 'level'],
  educationLevel: ['education', 'education_level', 'hoc_van', 'bang_cap'],
  employmentType: ['employment_type', 'employmenttype', 'loai_hinh'],
  skills: ['skills', 'required_skills', 'ky_nang'],
  description: ['description', 'job_description', 'original_description', 'mo_ta', 'jd'],
  requirements: ['requirements', 'yeu_cau'],
  benefits: ['benefits', 'quyen_loi', 'phuc_loi'],
  postedDate: ['posted_date', 'posteddate', 'ngay_dang'],
  originalUrl: ['url', 'original_url', 'link', 'source_url'],
  sourceName: ['source', 'source_name', 'nguon'],
};

export function mapFlexibleRowToRawJob(
  rawRecord: Record<string, unknown>
): Record<string, unknown> {
  const normalizedLookup: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRecord)) {
    normalizedLookup[k.trim().toLowerCase()] = v;
  }

  const mapped: Record<string, unknown> = {};
  for (const [targetField, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      const candidate = normalizedLookup[alias.toLowerCase()];
      if (candidate !== undefined && candidate !== '') {
        mapped[targetField] = candidate;
        break;
      }
    }
  }

  return mapped;
}
