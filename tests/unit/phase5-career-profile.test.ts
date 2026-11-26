import { describe, it, expect, afterAll } from 'vitest';
import {
  validateResumeFileUpload,
  redactPersonalIdentifiers,
  parseResumeTextToStructuredDraft,
  stageResumeForUserReview,
  confirmStagedResumeIntoProfile,
  updateConfirmedUserSkills,
  loadCareerStore,
  saveCareerStore,
} from '@/modules/career/career-service';
import { extractTextFromPdfBuffer } from '@/modules/career/resume-file-extractor';

const initialCareerSnapshot = loadCareerStore();

afterAll(() => {
  saveCareerStore(initialCareerSnapshot);
});

describe('Phase 5 — File Upload Security & PII Redaction', () => {
  it('accepts valid PDF and DOCX files under 5MB with matching magic bytes', () => {
    const pdfMagic = Buffer.from([0x25, 0x50, 0x44, 0x46]); // %PDF
    const validPdf = validateResumeFileUpload({
      fileName: 'candidate_cv.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 350_000,
      headerBytes: pdfMagic,
    });
    expect(validPdf.valid).toBe(true);
    expect(validPdf.detectedType).toBe('PDF');

    const docxMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04
    const validDocx = validateResumeFileUpload({
      fileName: 'resume.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fileSizeBytes: 500_000,
      headerBytes: docxMagic,
    });
    expect(validDocx.valid).toBe(true);
    expect(validDocx.detectedType).toBe('DOCX');
  });

  it('rejects unsupported extensions (.exe, .txt), oversized files (>5MB), or spoofed magic bytes', () => {
    const badExt = validateResumeFileUpload({
      fileName: 'malware.exe',
      mimeType: 'application/octet-stream',
      fileSizeBytes: 120_000,
    });
    expect(badExt.valid).toBe(false);

    const oversized = validateResumeFileUpload({
      fileName: 'huge_cv.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 8 * 1024 * 1024,
    });
    expect(oversized.valid).toBe(false);

    const spoofedPdf = validateResumeFileUpload({
      fileName: 'fake.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 50_000,
      headerBytes: Buffer.from([0x00, 0x01, 0x02, 0x03]),
    });
    expect(spoofedPdf.valid).toBe(false);
  });

  it('redacts personal identifiers (email, Vietnamese phone, national ID) before preview/logging', () => {
    const raw =
      'Liên hệ: minh.tran@gmail.com | SĐT: 0912345678 | CCCD: 079200012345';
    const redacted = redactPersonalIdentifiers(raw);
    expect(redacted).not.toContain('minh.tran@gmail.com');
    expect(redacted).not.toContain('0912345678');
    expect(redacted).not.toContain('079200012345');
    expect(redacted).toContain('[EMAIL_REDACTED]');
    expect(redacted).toContain('[PHONE_REDACTED]');
  });
});

describe('Phase 5 — Zero-Hallucination Resume Parser & Two-Step Review Staging', () => {
  it('extracts only skills and certifications with direct evidence in CV text (no hallucination)', () => {
    const minimalCv = `Họ và tên: Lê Thu Hà
Vị trí ứng tuyển: Junior Data Analyst
1.5 năm kinh nghiệm làm việc với SQL, Power BI và Python.
Trường Đại học Kinh tế TP.HCM (UEH) - Chuyên ngành: Hệ thống Thông tin Quản lý`;

    const draft = parseResumeTextToStructuredDraft(minimalCv);
    expect(draft.fullName).toBe('Lê Thu Hà');
    expect(draft.estimatedExperienceYears).toBe(1.5);
    // Must NOT fabricate certifications when none exist in CV
    expect(draft.certificationEntries).toEqual([]);
    // Must extract canonical skills SQL, Power BI, Python
    const skillSlugs = draft.extractedSkills.map((s) => s.slug);
    expect(skillSlugs).toContain('sql');
    expect(skillSlugs).toContain('power-bi');
    expect(skillSlugs).toContain('python');
  });

  it('stages uploaded resume in PENDING_REVIEW without overwriting official profile until confirmed', () => {
    const beforeStore = loadCareerStore();
    const originalName = beforeStore.profile.full_name;

    const staged = stageResumeForUserReview({
      fileName: 'Staging_Test_CV.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 180_000,
      extractedText: `Họ và tên: Phạm Quốc Bảo
Vị trí ứng tuyển: Senior Backend Engineer
4 năm kinh nghiệm phát triển Golang, PostgreSQL, Docker và Kubernetes.`,
    });

    expect(staged.validation.valid).toBe(true);
    expect(staged.resume?.parse_status).toBe('PENDING_REVIEW');

    // Verify official profile was NOT overwritten during PENDING_REVIEW staging
    const midStore = loadCareerStore();
    expect(midStore.profile.full_name).toBe(originalName);

    // User edits and confirms the staged draft
    const draftToConfirm = staged.resume!.parsed_draft_json!;
    const afterConfirm = confirmStagedResumeIntoProfile({
      resumeId: staged.resume!.id,
      reviewedDraft: {
        ...draftToConfirm,
        fullName: 'Phạm Quốc Bảo (Đã Xác nhận)',
      },
    });

    expect(afterConfirm.profile.full_name).toBe('Phạm Quốc Bảo (Đã Xác nhận)');
    const confirmedResume = afterConfirm.resumes.find(
      (r) => r.id === staged.resume!.id
    );
    expect(confirmedResume?.parse_status).toBe('CONFIRMED');
  });

  it('normalizes user skills and enforces 1-5 proficiency scale', () => {
    const updatedSkills = updateConfirmedUserSkills([
      { rawOrCanonicalName: 'ReactJS', proficiencyLevel: 4 },
      { rawOrCanonicalName: 'Postgres', proficiencyLevel: 3 },
      { rawOrCanonicalName: 'TS', proficiencyLevel: 4 },
    ]);

    expect(updatedSkills.map((s) => s.canonicalName)).toEqual([
      'React',
      'PostgreSQL',
      'TypeScript',
    ]);
  });

  it('decodes multi-font PDF ToUnicode CMaps per font without cross-font glyph collision or mid-word line breaks', () => {
    // Font F1 maps <0001>->'đ', <0002>->'n', <0003>->'h', <0004>->' '
    // Font F2 maps <0001>->'ị' (same glyph ID <0001> in a different font!)
    const multiFontPdf = `%PDF-1.4
1 0 obj
<< /Type /Page /Resources << /Font << /F1 2 0 R /F2 3 0 R >> >> /Contents 6 0 R >>
endobj
2 0 obj
<< /Type /Font /Subtype /Type0 /ToUnicode 4 0 R >>
endobj
3 0 obj
<< /Type /Font /Subtype /Type0 /ToUnicode 5 0 R >>
endobj
4 0 obj
<< /Length 120 >>
stream
begincodespacerange
<0000> <FFFF>
endcodespacerange
beginbfchar
<0001> <0111>
<0002> <006E>
<0003> <0068>
<0004> <0020>
endbfchar
endstream
endobj
5 0 obj
<< /Length 90 >>
stream
begincodespacerange
<0000> <FFFF>
endcodespacerange
beginbfchar
<0001> <1ECB>
endbfchar
endstream
endobj
6 0 obj
<< /Length 160 >>
stream
BT /F1 10 Tf 1 0 0 1 100 500 Tm <0001> Tj ET
BT /F2 10 Tf 1 0 0 1 105 500 Tm <0001> Tj ET
BT /F1 10 Tf 1 0 0 1 108 500 Tm <00020003> Tj ET
endstream
endobj
%%EOF`;

    const extracted = extractTextFromPdfBuffer(
      Buffer.from(multiFontPdf, 'latin1')
    );
    expect(extracted).toBe('định');

    const vnCostAccountantCv = `Trương Quang Lực
Nhân viên kế toán giá thành
Từ Liêm - Hà Nội
KINH NGHIỆM LÀM VIỆC
06/2023 - Hiện tại
Nhân viên kế toán giá thành
- Kiểm soát BOM và Master data của 700+ Mã hàng
- Theo dõi định mức tồn kho NVL và Thành Phẩm, đảm bảo duy trì mức tồn kho hợp lý để phục vụ sản xuất liên tục và tránh tắc nghẽn dòng tiền
- Phân tích, tính toán chênh lệch giá thành sản xuất định mức và thực tế hỗ trợ quyết định bán hàng và tối ưu chi phí giá vốn, chi phí vận chuyển
CHỨNG CHỈ
Tiếng Anh: TOEIC LR`;

    const parsed = parseResumeTextToStructuredDraft(vnCostAccountantCv);
    expect(parsed.fullName).toBe('Trương Quang Lực');
    expect(parsed.targetRole?.toLowerCase()).toContain('kế toán giá thành');
    expect(parsed.experienceEntries.length).toBeGreaterThanOrEqual(1);
    expect(parsed.certificationEntries.some((c) => c.name.includes('TOEIC'))).toBe(true);
    const skillSlugs = parsed.extractedSkills.map((s) => s.slug);
    expect(skillSlugs).toContain('accounting-vas-ifrs');
    expect(skillSlugs).toContain('supply-chain-logistics');
    expect(skillSlugs).toContain('data-analysis');
  });
});
