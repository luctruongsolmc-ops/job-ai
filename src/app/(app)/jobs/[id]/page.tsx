'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Banknote,
  Briefcase,
  GraduationCap,
  Calendar,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  Target,
  CheckCircle2,
  Hash,
  Sparkles,
  RefreshCw,
  FileSearch,
  Quote,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DataTierBadge } from '@/components/shared/data-tier-badge';
import { ErrorState } from '@/components/shared/feedback-states';
import {
  formatSalaryRange,
  formatRelativeDateVi,
} from '@/lib/utils/formatters';
import type { JobWithUserContext } from '@/modules/jobs/job-service';
import type { ApplicationStatus } from '@/types/database';
import type { StoredJobAnalysisRecord } from '@/modules/ai/jd-analyzer';

const CLIENT_BOILERPLATE_REGEX =
  /tin\s+tuyển\s+dụng\s+thực\s+tế\s+được\s+thu\s+thập\s+từ\s+cổng|thu\s+thập\s+(?:tự\s+động|trực\s+tiếp)\s+(?:từ|qua)\s+.*firecrawl|nguồn:\s*(?:topcv|ybox|jobsgo|upzi|vietnamworks)[^\n]*firecrawl|cơ\s+hội\s+nghề\s+nghiệp\s+trực\s+tiếp\s+từ\s+cổng\s+tuyển\s+dụng\s+ybox|dành\s+cho\s+sinh\s+viên\s+năm\s+cuối.*ybox\.vn|^\s*vn\s+qua\s+firecrawl\.?\s*$/i;

const APPLICATION_STATUSES: ApplicationStatus[] = [
  'SAVED',
  'APPLIED',
  'INTERVIEW',
  'OFFER',
  'ACCEPTED',
  'REJECTED',
];

/**
 * Formats clumped or single-paragraph JD text (e.g. HTML-stripped VietnamWorks/TopCV text)
 * into clean, structured bullet items with optional bold sub-labels (e.g. "Education:", "Experience:").
 */
function parseStructuredJdItems(
  rawText: string | null | undefined,
  jobTitle?: string | null
): Array<{ label: string | null; content: string }> {
  if (!rawText || !rawText.trim()) return [];

  let cleaned = rawText
    .replace(/\r\n/g, '\n')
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
      /^(?:Responsibilities|Job\s*Description|Requirements|Job\s*Requirements|Benefits|Mô\s*tả\s*công\s*việc|Yêu\s*cầu\s*công\s*việc|Quyền\s*lợi)\s*[:\-]?\s*/i,
      ''
    )
    .trim();

  if (!cleaned || CLIENT_BOILERPLATE_REGEX.test(cleaned)) return [];

  // Skip if text is only repeating the job title verbatim with no real description body
  if (jobTitle) {
    const normClean = cleaned
      .toLowerCase()
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    const normTitle = jobTitle
      .toLowerCase()
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim();
    if (
      normClean === normTitle ||
      (normClean.includes(normTitle) &&
        normClean.length <= normTitle.length + 75 &&
        /tuyển\s+dụng/i.test(normClean) &&
        !cleaned.includes('\n'))
    ) {
      return [];
    }
  }

  // 1. Insert line breaks before common inline sub-headings inside clumped JD text
  cleaned = cleaned.replace(
    /\s+(?=(?:Education|Experience|Technical\s*Skills|Soft\s*Skills|Skills|Qualifications|Preferred|Knowledge|Language|Work[- ]Life\s*Balance|Học\s*vấn|Kinh\s*nghiệm|Kỹ\s*năng|Yêu\s*cầu|Ưu\s*tiên|Ngoại\s*ngữ|Thời\s*gian\s*làm\s*việc|Địa\s*điểm\s*làm\s*việc|Chế\s*độ|Phúc\s*lợi|Thu\s*nhập|Lương)\s*:)/gi,
    '\n'
  );

  // 2. Insert line breaks where HTML list items were concatenated without punctuation
  // e.g. "...on Bench and real vehicles Conduct performance..." or "...from Day 1 of probation Annual health check-up"
  cleaned = cleaned.replace(
    /([a-z0-9)])\s+(?=(?:Analyze|Develop|Develope|Execute|Conduct|Identify|Design|Build|Manage|Collaborate|Maintain|Support|Ensure|Participate|Lead|Coordinate|Prepare|Review|Monitor|Perform|Implement|Troubleshoot|Research|Optimize|Create|Creat|Write|Test|Verify|Assist|Handle|Annual\s+health|100%\s+Social|Flexible\s+working|Xây\s+dựng|Phát\s+triển|Thực\s+hiện|Quản\s+lý|Phối\s+hợp|Kiểm\s+soát|Theo\s+dõi|Phân\s+tích|Lập\s+báo\s+cáo|Tham\s+gia|Chịu\s+trách\s+nhiệm|Đảm\s+bảo|Hỗ\s+trợ|Tối\s+ưu|Thiết\s+kế|Triển\s+khai|Được\s+hưởng|Đóng\s+BHXH|Thưởng)\b)/g,
    '$1\n'
  );

  // 3. Split by newlines, semicolons, bullet symbols, or sentence boundaries in long lines
  const rawSegments = cleaned
    .split(/\n+|;\s+|\s+[•●▪]\s+|\s+-\s+(?=[A-ZÀ-Ỹ])/g)
    .map((s) => s.replace(/^[•●▪\-*+]\s*/, '').trim())
    .filter((s) => s.length >= 3);

  const finalSegments: string[] = [];
  for (const seg of rawSegments) {
    if (seg.length > 165 && seg.includes('. ')) {
      const sentences = seg
        .split(/\.\s+(?=[A-ZÀ-Ỹ])/g)
        .map((st, idx, arr) =>
          idx < arr.length - 1 && !st.endsWith('.') ? `${st}.` : st
        )
        .map((st) => st.trim())
        .filter((st) => st.length >= 4);
      finalSegments.push(...sentences);
    } else {
      finalSegments.push(seg);
    }
  }

  return finalSegments.map((item) => {
    const labelMatch = item.match(
      /^([A-ZÀ-Ỹ][A-Za-zÀ-ỹ0-9\s/&\-]{1,28}):\s+([\s\S]+)$/
    );
    if (labelMatch?.[1] && labelMatch?.[2]) {
      return {
        label: labelMatch[1].trim(),
        content: labelMatch[2].trim(),
      };
    }
    return {
      label: null,
      content: item,
    };
  });
}

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = params.id;

  const [job, setJob] = useState<JobWithUserContext | null>(null);
  const [analysis, setAnalysis] = useState<StoredJobAnalysisRecord | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [analyzingJd, setAnalyzingJd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedStatus, setSelectedStatus] =
    useState<ApplicationStatus>('SAVED');
  const [notes, setNotes] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const fetchDetailAndAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobRes, anaRes] = await Promise.all([
        fetch(`/api/jobs/${jobId}`),
        fetch(`/api/jobs/${jobId}/analysis`),
      ]);
      const jobJson = await jobRes.json();
      if (!jobJson.success) {
        setError(jobJson.error?.message || 'Không tìm thấy tin tuyển dụng.');
        return;
      }
      const data: JobWithUserContext = jobJson.data;
      setJob(data);
      if (data.saved_entry) {
        setSelectedStatus(data.saved_entry.application_status);
        setNotes(data.saved_entry.notes || '');
      }

      const anaJson = await anaRes.json();
      if (anaJson.success) {
        setAnalysis(anaJson.data);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Lỗi kết nối khi tải chi tiết tin tuyển dụng.'
      );
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    fetchDetailAndAnalysis();
  }, [fetchDetailAndAnalysis]);

  async function handleRunJdAnalyzer(
    forceRefresh: boolean = true,
    fetchOriginalJd: boolean = false
  ) {
    if (!job) return;
    setAnalyzingJd(true);
    try {
      const res = await fetch(`/api/jobs/${job.id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh, fetchOriginalJd }),
      });
      const json = await res.json();
      if (json.success) {
        setAnalysis(json.data);
        if (json.job) {
          setJob((prev) => (prev ? { ...prev, ...json.job } : json.job));
        }
      }
    } finally {
      setAnalyzingJd(false);
    }
  }

  async function handleSaveOrUpdateStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!job) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch(`/api/jobs/${job.id}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationStatus: selectedStatus,
          notes,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSaveFeedback('Đã lưu trạng thái theo dõi ứng tuyển!');
        await fetchDetailAndAnalysis();
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-44 w-full" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="space-y-4">
        <Link href="/jobs">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại danh sách việc làm
          </Button>
        </Link>
        <ErrorState
          title="Không tìm thấy tin tuyển dụng"
          message={error || 'Bản ghi việc làm không tồn tại.'}
          onRetry={fetchDetailAndAnalysis}
        />
      </div>
    );
  }

  const out = analysis?.analysis_output;

  return (
    <div className="space-y-6">
      {/* Top Navigation & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/jobs">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Job Explorer
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs">
            Status: {job.status}
          </Badge>
          {job.original_url && (
            <a
              href={job.original_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" size="sm">
                Mở tin tuyển dụng gốc
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          )}
        </div>
      </div>

      {/* Main Executive Header Card */}
      <Card className="border-slate-200/90">
        <CardContent className="p-6">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="blue">{job.industry_name_vi}</Badge>
                <Badge variant="default">{job.category_name}</Badge>
                <Badge variant="navy">{job.seniority_level}</Badge>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {job.normalized_title}
              </h1>

              {job.original_title !== job.normalized_title && (
                <p className="text-xs text-slate-500">
                  Tiêu đề gốc: <em>{job.original_title}</em>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  {job.company_name}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {job.location_raw || job.province_name || 'UNSPECIFIED'} (
                  {job.work_mode || 'UNSPECIFIED'})
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  Đăng ngày: {formatRelativeDateVi(job.posted_date)}
                </span>
              </div>
            </div>

            {/* Right Salary & Match CTA */}
            <div className="flex flex-col items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:items-end">
              <div className="text-xs font-medium text-slate-500">
                Mức lương chuẩn hóa
              </div>
              <div className="tabular-metric flex items-center gap-1.5 text-xl font-bold text-emerald-700">
                <Banknote className="h-5 w-5" />
                {formatSalaryRange({
                  isDisclosed: job.is_salary_disclosed,
                  salaryMin: job.salary_min,
                  salaryMax: job.salary_max,
                  currency: job.currency,
                  salaryType: job.salary_type,
                })}
              </div>
              <Link href={`/skills/gap-analysis?jobId=${job.id}`}>
                <Button variant="primary" size="sm">
                  <Target className="h-4 w-4" />
                  Đối chiếu Khoảng cách Kỹ năng (Skill Gap)
                </Button>
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content 2-Column Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: AI JD Analyzer (Extracted vs Inferred) + Original JD */}
        <div className="space-y-6 lg:col-span-8">
          {/* MODULE 3: AI JD ANALYZER PANEL */}
          {out && (
            <Card className="border-2 border-blue-600/80 shadow-sm">
              <CardHeader className="bg-blue-50/50">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Sparkles className="h-5 w-5 text-blue-600" />
                      AI JD Analyzer — Phân tích Cấu trúc & Yêu cầu Trọng tâm
                    </CardTitle>
                    <CardDescription className="mt-1 text-slate-700">
                      Tổng hợp các yêu cầu cốt lõi, kỹ năng chuyên môn, trách nhiệm và quyền lợi từ mô tả công việc.
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {job.original_url && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={analyzingJd}
                        onClick={() => handleRunJdAnalyzer(true, true)}
                      >
                        <FileSearch className="h-3.5 w-3.5 text-blue-600" />
                        {analyzingJd ? 'Đang trích xuất...' : 'Trích xuất JD gốc'}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={analyzingJd}
                      onClick={() => handleRunJdAnalyzer(true, false)}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          analyzingJd ? 'animate-spin' : ''
                        }`}
                      />
                      Phân tích lại
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-5 pt-5 text-xs">
                {/* Key Attributed Fields Grid */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">
                        Cấp bậc (Seniority)
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {out.seniority.value}
                    </p>
                    {out.seniority.evidenceQuote && (
                      <p className="flex items-start gap-1 text-[11px] text-slate-500">
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" />
                        <span>{out.seniority.evidenceQuote}</span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">
                        Yêu cầu Kinh nghiệm
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {out.experienceRequirements.minYears === null
                        ? 'UNSPECIFIED'
                        : out.experienceRequirements.minYears === 0
                        ? 'Không yêu cầu kinh nghiệm (0 năm)'
                        : `Tối thiểu ${out.experienceRequirements.minYears} năm`}
                    </p>
                    {out.experienceRequirements.evidenceQuote && (
                      <p className="flex items-start gap-1 text-[11px] text-slate-500">
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" />
                        <span>{out.experienceRequirements.evidenceQuote}</span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">
                        Yêu cầu Học vấn
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {out.educationRequirements.level ?? 'UNSPECIFIED'}
                    </p>
                    {out.educationRequirements.evidenceQuote && (
                      <p className="flex items-start gap-1 text-[11px] text-slate-500">
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" />
                        <span>{out.educationRequirements.evidenceQuote}</span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">
                        Dữ liệu Mức lương
                      </span>
                    </div>
                    <p className="tabular-metric text-sm font-bold text-emerald-700">
                      {out.salary.isDisclosed
                        ? `${out.salary.min} - ${out.salary.max} (${out.salary.currency} • ${out.salary.salaryType})`
                        : 'Thỏa thuận (Chưa công bố số liệu trong JD)'}
                    </p>
                    {out.salary.evidenceQuote && (
                      <p className="flex items-start gap-1 text-[11px] text-slate-500">
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" />
                        <span>Chuỗi gốc: &quot;{out.salary.evidenceQuote}&quot;</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Required vs Preferred & Technical vs Soft Skills Breakdown */}
                <div className="space-y-3">
                  <h4 className="font-bold uppercase tracking-wider text-slate-700">
                    Kỹ năng Yêu cầu ({out.requiredSkills.length + out.preferredSkills.length}):
                  </h4>
                  {out.requiredSkills.length + out.preferredSkills.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-mono text-xs text-slate-500">
                      UNSPECIFIED — Chưa trích xuất được kỹ năng cụ thể từ nội dung JD hiện có.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {[...out.requiredSkills, ...out.preferredSkills].map(
                        (sk) => (
                          <div
                            key={sk.skillId}
                            className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-bold text-slate-900">
                                {sk.canonicalName}
                              </span>
                            </div>
                            {sk.evidenceQuote && (
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                <em>&quot;{sk.evidenceQuote}&quot;</em>
                              </p>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Extracted Responsibilities & Benefits */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        Trách nhiệm chính ({out.responsibilities.length})
                      </span>
                    </div>
                    {out.responsibilities.length === 0 ? (
                      <p className="font-mono text-slate-400">
                        UNSPECIFIED — Chưa có nội dung mô tả chi tiết trong dữ liệu danh sách.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-slate-600 leading-relaxed">
                        {out.responsibilities.map((r, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                            <span>{r.statement}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        Quyền lợi &amp; Đãi ngộ ({out.benefits.length})
                      </span>
                    </div>
                    {out.benefits.length === 0 ? (
                      <p className="font-mono text-slate-400">
                        UNSPECIFIED
                      </p>
                    ) : (
                      <ul className="space-y-2 text-slate-600 leading-relaxed">
                        {out.benefits.map((b, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{b.statement}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Structured & Clean Job Description Card */}
          <Card className="border-slate-200/90 shadow-xs">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <CardTitle className="text-base text-slate-900">
                Chi tiết Mô tả Công việc (Job Description)
              </CardTitle>
              <CardDescription className="text-xs text-slate-600">
                Nội dung công việc, yêu cầu chuyên môn và chế độ phúc lợi được phân tách rõ ràng theo từng hạng mục.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-5 text-sm text-slate-700">
              {/* 1. Responsibilities */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-1 rounded-full bg-blue-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    1. Trách nhiệm &amp; Nội dung Công việc
                  </h4>
                </div>
                {(() => {
                  const descItems = parseStructuredJdItems(
                    job.original_description,
                    job.original_title
                  );
                  if (descItems.length === 0) {
                    return (
                      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                        <span>
                          <strong className="font-mono text-slate-800">
                            UNSPECIFIED
                          </strong>{' '}
                          — Tin đăng từ danh sách chưa chứa nội dung JD gốc chi tiết.
                        </span>
                        {job.original_url && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={analyzingJd}
                            onClick={() => handleRunJdAnalyzer(true, true)}
                          >
                            <FileSearch className="h-3.5 w-3.5 text-blue-600" />
                            {analyzingJd
                              ? 'Đang trích xuất...'
                              : 'Trích xuất từ JD gốc'}
                          </Button>
                        )}
                      </div>
                    );
                  }
                  return (
                    <ul className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                      {descItems.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-[13px] leading-relaxed text-slate-700"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                          <span>
                            {item.label && (
                              <strong className="mr-1.5 font-semibold text-slate-900">
                                {item.label}:
                              </strong>
                            )}
                            {item.content}
                          </span>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>

              {/* 2. Requirements */}
              {(() => {
                const reqItems = parseStructuredJdItems(
                  job.requirements_text,
                  job.original_title
                );
                if (reqItems.length === 0) return null;
                return (
                  <div className="space-y-3 border-t border-slate-100 pt-5">
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-1 rounded-full bg-indigo-600" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        2. Yêu cầu Chuyên môn &amp; Kinh nghiệm
                      </h4>
                    </div>
                    <ul className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                      {reqItems.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-[13px] leading-relaxed text-slate-700"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />
                          <span>
                            {item.label && (
                              <strong className="mr-1.5 font-semibold text-slate-900">
                                {item.label}:
                              </strong>
                            )}
                            {item.content}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {/* 3. Benefits */}
              {job.benefits_text && (
                <div className="space-y-3 border-t border-slate-100 pt-5">
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-1 rounded-full bg-emerald-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      3. Quyền lợi &amp; Chế độ Đãi ngộ (Benefits)
                    </h4>
                  </div>
                  <ul className="grid gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/30 p-4 sm:grid-cols-2">
                    {parseStructuredJdItems(job.benefits_text).map(
                      (item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 rounded-lg border border-white/80 bg-white px-3 py-2 text-[13px] leading-relaxed text-slate-700 shadow-2xs"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>
                            {item.label && (
                              <strong className="mr-1 font-semibold text-slate-900">
                                {item.label}:
                              </strong>
                            )}
                            {item.content}
                          </span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 4 Cols: Application Tracker & Data Provenance Metadata */}
        <div className="space-y-6 lg:col-span-4">
          {/* Save Job & Application Tracker Card */}
          <Card className="border-blue-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                {job.is_saved ? (
                  <BookmarkCheck className="h-4 w-4 text-blue-600" />
                ) : (
                  <Bookmark className="h-4 w-4 text-slate-500" />
                )}
                Lưu & Theo dõi Trạng thái Ứng tuyển
              </CardTitle>
              <CardDescription>
                Quản lý tiến trình từ lúc lưu tin tới khi phỏng vấn và nhận
                Offer.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveOrUpdateStatus} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="app-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Trạng thái ứng tuyển
                  </label>
                  <select
                    id="app-status"
                    value={selectedStatus}
                    onChange={(e) =>
                      setSelectedStatus(e.target.value as ApplicationStatus)
                    }
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {APPLICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="app-notes"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Ghi chú cá nhân (Lịch phỏng vấn, mức lương đề xuất...)
                  </label>
                  <textarea
                    id="app-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Nhập ghi chú riêng cho vị trí này..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {saveFeedback && (
                  <p className="rounded-lg bg-emerald-50 p-2 text-xs font-medium text-emerald-700">
                    {saveFeedback}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={saving}
                >
                  {saving
                    ? 'Đang lưu...'
                    : job.is_saved
                    ? 'Cập nhật Trạng thái & Ghi chú'
                    : 'Lưu Việc làm này'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Structured Requirements & Provenance Metadata */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Thông số Chuẩn hóa & Nguồn gốc
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Briefcase className="h-3.5 w-3.5" />
                  Kinh nghiệm tối thiểu:
                </span>
                <span className="font-semibold text-slate-900">
                  {job.experience_min_years === null
                    ? 'UNSPECIFIED'
                    : job.experience_min_years === 0
                    ? 'Không yêu cầu (0 năm)'
                    : `${job.experience_min_years} năm`}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Trình độ học vấn:
                </span>
                <span className="font-semibold text-slate-900">
                  {job.education_level || 'UNSPECIFIED'}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Hình thức làm việc:</span>
                <span className="font-semibold text-slate-900">
                  {job.work_mode || 'UNSPECIFIED'}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Loại hình công việc:</span>
                <span className="font-semibold text-slate-900">
                  {job.employment_type || 'UNSPECIFIED'}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Nguồn thu thập:</span>
                <span className="font-mono font-semibold text-slate-800">
                  {job.source_name}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="flex items-center gap-1 text-slate-500">
                  <Hash className="h-3.5 w-3.5" />
                  SHA-256 Content Hash:
                </span>
                <code className="font-mono text-[11px] text-slate-600">
                  {job.content_hash.slice(0, 12)}...
                </code>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
