import { describe, it, expect } from 'vitest';
import {
  classifyCopilotIntent,
  analyzeUserQuestionDeeply,
  generateCopilotResponse,
} from '@/modules/ai/copilot-service';

describe('Module 9 — AI Career Copilot (Market Reports, Job Search & CV Analysis)', () => {
  it('accurately classifies user questions and decomposes multi-dimensional entities', () => {
    const trace = analyzeUserQuestionDeeply(
      'Tìm cho tôi việc làm Senior Backend với TypeScript và PostgreSQL tại Hà Nội lương từ 35 triệu',
      false
    );
    expect(trace.primaryIntent).toBe('JOB_SEARCH');
    expect(trace.detectedRoles).toContain('backend');
    expect(trace.detectedSeniority).toBe('SENIOR');
    expect(trace.detectedProvince?.code).toBe('HN');
    expect(trace.salaryMinMillion).toBe(35);
    expect(trace.detectedSkills.map((s) => s.slug)).toContain('typescript');
    expect(trace.detectedSkills.map((s) => s.slug)).toContain('postgresql');

    expect(
      classifyCopilotIntent(
        'Hãy lập báo cáo xu hướng thị trường việc làm và kỹ năng hot nhất hiện tại',
        false
      )
    ).toBe('MARKET_REPORT');

    expect(
      classifyCopilotIntent(
        'Phân tích CV của tôi: điểm mạnh, điểm yếu là gì?',
        false
      )
    ).toBe('CV_ANALYSIS');

    expect(
      classifyCopilotIntent('Mức lương trung vị hiện nay là bao nhiêu?', false)
    ).toBe('SALARY_INSIGHT');
  });

  it('answers market trend & salary report queries grounded in real database statistics (zero hallucination)', async () => {
    const res = await generateCopilotResponse({
      message:
        'Báo cáo xu hướng thị trường việc làm và kỹ năng đang được yêu cầu nhiều nhất hiện nay?',
      history: [],
    });

    expect(res.intent).toBe('MARKET_REPORT');
    expect(res.marketSnapshot).not.toBeNull();
    expect(res.marketSnapshot!.totalActiveJobs).toBeGreaterThanOrEqual(100);
    expect(res.marketSnapshot!.topSkills.length).toBeGreaterThan(0);
    expect(res.answerMarkdown).toContain(
      String(res.marketSnapshot!.totalActiveJobs)
    );
  });

  it('searches and ranks jobs against user Career Profile with Explainable Matching Scores (0-100)', async () => {
    const res = await generateCopilotResponse({
      message: 'Tìm các việc làm phù hợp với kỹ năng TypeScript hoặc SQL tại Hà Nội',
      history: [],
    });

    expect(res.recommendedJobs.length).toBeGreaterThan(0);
    // Verify jobs are sorted by matchScore descending
    const firstScore = res.recommendedJobs[0]!.matchScore;
    const lastScore =
      res.recommendedJobs[res.recommendedJobs.length - 1]!.matchScore;
    expect(firstScore).toBeGreaterThanOrEqual(lastScore);
    expect(firstScore).toBeGreaterThan(0);
    expect(firstScore).toBeLessThanOrEqual(100);
  });

  it('analyzes user CV / pasted resume text, identifies strengths, market skill gaps, and recommends matching jobs', async () => {
    const customCv = `Họ và tên: Đặng Quốc Khánh
Vị trí ứng tuyển: Senior Data & Backend Engineer
4 năm kinh nghiệm làm việc với Python, SQL, PostgreSQL, Docker và Power BI.
Trường Đại học Bách Khoa Hà Nội`;

    const res = await generateCopilotResponse({
      message: 'Hãy phân tích CV tôi vừa gửi và tìm việc phù hợp cho tôi',
      customCvText: customCv,
      history: [],
    });

    expect(res.intent).toBe('CV_ANALYSIS');
    expect(res.cvAnalysis).not.toBeNull();
    expect(res.cvAnalysis!.candidateName).toBe('Đặng Quốc Khánh');
    expect(res.cvAnalysis!.confirmedSkillCount).toBeGreaterThanOrEqual(4);
    expect(res.recommendedJobs.length).toBeGreaterThan(0);
  });
});
