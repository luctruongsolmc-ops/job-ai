'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Target,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  History,
  ShieldAlert,
  ArrowRight,
  Award,
  Briefcase,
  GraduationCap,
  Link2,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatRelativeDateVi } from '@/lib/utils/formatters';
import type { ExplainableJobMatchReport } from '@/modules/matching/matching-engine';
import type { JobWithUserContext } from '@/modules/jobs/job-service';

function SkillGapAnalysisContent() {
  const searchParams = useSearchParams();
  const initialJobId = searchParams.get('jobId') || '';

  const [jobs, setJobs] = useState<JobWithUserContext[]>([]);
  const [jobUrlInput, setJobUrlInput] = useState<string>('');
  const [customJdText, setCustomJdText] = useState<string>('');
  const [showJdPasteBox, setShowJdPasteBox] = useState<boolean>(false);
  const [activeAnalyzedUrl, setActiveAnalyzedUrl] = useState<string | null>(
    null
  );
  const [currentReport, setCurrentReport] =
    useState<ExplainableJobMatchReport | null>(null);
  const [history, setHistory] = useState<ExplainableJobMatchReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runAnalysisByLinkOrId = useCallback(
    async (params: { jobUrl?: string; jobId?: string; jdText?: string }) => {
      if (!params.jobUrl && !params.jobId) return;
      setAnalyzing(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/matching/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobUrl: params.jobUrl?.trim() || undefined,
            jobId: params.jobId?.trim() || undefined,
            customJdText: params.jdText?.trim() || undefined,
          }),
        });
        const json = await res.json();
        if (!json.success) {
          setErrorMsg(
            json.error?.message ||
              'Không thể phân tích đường dẫn công việc này. Vui lòng kiểm tra lại URL.'
          );
          return;
        }
        setCurrentReport(json.data);
        if (json.resolvedJob?.originalUrl) {
          setActiveAnalyzedUrl(json.resolvedJob.originalUrl);
          setJobUrlInput(json.resolvedJob.originalUrl);
        } else if (params.jobUrl) {
          setActiveAnalyzedUrl(params.jobUrl);
        }

        const histRes = await fetch('/api/matching/history');
        const histJson = await histRes.json();
        if (histJson.success) {
          setHistory(histJson.data);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối khi phân tích đường dẫn công việc.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    []
  );

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [jobsRes, histRes] = await Promise.all([
          fetch('/api/jobs?limit=20'),
          fetch('/api/matching/history'),
        ]);
        const jobsJson = await jobsRes.json();
        const histJson = await histRes.json();

        const loadedJobs: JobWithUserContext[] = jobsJson.success
          ? jobsJson.data
          : [];
        setJobs(loadedJobs);

        if (histJson.success) {
          setHistory(histJson.data);
          // Show most recent report if already available
          if (!initialJobId && histJson.data.length > 0) {
            setCurrentReport(histJson.data[0]);
          }
        }

        if (initialJobId) {
          const matchedInList = loadedJobs.find((j) => j.id === initialJobId);
          if (matchedInList?.original_url) {
            setJobUrlInput(matchedInList.original_url);
            setActiveAnalyzedUrl(matchedInList.original_url);
          }
          await runAnalysisByLinkOrId({ jobId: initialJobId });
        } else if (loadedJobs[0]?.original_url) {
          setJobUrlInput(loadedJobs[0].original_url);
          setActiveAnalyzedUrl(loadedJobs[0].original_url);
          if (!histJson.success || histJson.data.length === 0) {
            await runAnalysisByLinkOrId({
              jobUrl: loadedJobs[0].original_url,
            });
          }
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [initialJobId, runAnalysisByLinkOrId]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!jobUrlInput.trim()) {
      setErrorMsg(
        'Vui lòng dán đường dẫn (Link) công việc vào ô bên dưới trước khi bấm phân tích.'
      );
      return;
    }
    runAnalysisByLinkOrId({
      jobUrl: jobUrlInput,
      jdText: customJdText,
    });
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phân tích Khoảng cách Kỹ năng &amp; Độ tương thích (Skill Gap &amp;
            Matching)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Dán đường dẫn (Link) tin tuyển dụng bất kỳ để AI tự động bóc tách
            yêu cầu công việc và đối chiếu trực tiếp với Hồ sơ &amp; CV của bạn
            (0–100).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/career/profile">
            <Button variant="outline" size="sm">
              Cập nhật Hồ sơ &amp; CV
            </Button>
          </Link>
          <Link href="/skills/assessment">
            <Button variant="outline" size="sm">
              Đánh giá Kỹ năng (1–5)
            </Button>
          </Link>
        </div>
      </div>

      {/* Target Job URL Paste & Analyzer Card */}
      <Card className="border-2 border-blue-600/80 shadow-xs">
        <CardContent className="p-6">
          <form onSubmit={handleFormSubmit} className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="target-job-url-input"
                className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-blue-700"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Link2 className="h-3.5 w-3.5" />
                </span>
                Gắn Link Công việc Mục tiêu để Phân tích Khoảng cách Kỹ năng &amp;
                Độ tương thích:
              </label>

              <button
                type="button"
                onClick={() => setShowJdPasteBox((prev) => !prev)}
                className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-600"
              >
                <FileText className="h-3.5 w-3.5 text-blue-600" />
                {showJdPasteBox
                  ? 'Ẩn ô dán nội dung JD bổ sung'
                  : '+ Dán kèm nội dung JD (Tùy chọn nếu web đích chặn tường lửa)'}
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Input
                  id="target-job-url-input"
                  type="text"
                  value={jobUrlInput}
                  onChange={(e) => {
                    setJobUrlInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Dán link tin tuyển dụng vào đây (VD: https://www.vietnamworks.com/..., https://www.topcv.vn/..., https://ybox.vn/...)"
                  className="h-11 pr-3 text-sm font-medium"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={analyzing || !jobUrlInput.trim()}
                className="shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                {analyzing
                  ? 'Đang bóc tách Link & Chấm điểm...'
                  : 'Phân tích Link & Chấm điểm Tương thích'}
              </Button>
            </div>

            {showJdPasteBox && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Nội dung Mô tả Công việc (JD) bổ sung cho Link trên:
                </label>
                <textarea
                  rows={4}
                  value={customJdText}
                  onChange={(e) => setCustomJdText(e.target.value)}
                  placeholder="Nếu link tuyển dụng thuộc trang có bật Cloudflare chống bot, bạn có thể copy & dán thêm nội dung JD vào đây để AI phân tích chính xác 100%..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                {errorMsg}
              </div>
            )}

            {/* Quick Link Fill Suggestions from Live Store */}
            {jobs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs">
                <span className="font-semibold text-slate-500">
                  Hoặc thử gắn nhanh Link thực tế:
                </span>
                {jobs
                  .filter((j) => Boolean(j.original_url))
                  .slice(0, 4)
                  .map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => {
                        const url = j.original_url!;
                        setJobUrlInput(url);
                        runAnalysisByLinkOrId({ jobUrl: url });
                      }}
                      className="max-w-[240px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700"
                      title={`${j.normalized_title} — ${j.original_url}`}
                    >
                      🔗 {j.normalized_title}
                    </button>
                  ))}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {currentReport && (
        <>
          {/* Transparent Score & Formula Breakdown Card */}
          <Card className="overflow-hidden border-2 border-slate-900">
            <CardHeader className="bg-slate-900 text-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  {activeAnalyzedUrl && (
                    <a
                      href={activeAnalyzedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200 hover:bg-blue-500/30"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span className="max-w-md truncate">
                        {activeAnalyzedUrl}
                      </span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                  <CardTitle className="text-xl font-extrabold text-white">
                    {currentReport.job_title} — {currentReport.company_name}
                  </CardTitle>
                  <CardDescription className="text-slate-300">
                    {currentReport.explanation_summary}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 px-5 py-3 text-right">
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Matching Score
                    </span>
                    <span className="tabular-metric text-3xl font-extrabold text-emerald-400">
                      {currentReport.overall_score}
                    </span>
                    <span className="text-sm font-semibold text-slate-400">
                      /100
                    </span>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              {/* Progress Strip for Overall Compatibility */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">
                    Tiến độ tương thích tổng thể với yêu cầu JD
                  </span>
                  <span className="tabular-metric font-bold text-slate-900">
                    {currentReport.overall_score}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-500"
                    style={{
                      width: `${Math.max(6, Math.min(100, currentReport.overall_score))}%`,
                    }}
                  />
                </div>
              </div>
              {/* 5 Weighted Component Scores */}
              <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500">
                    1. Kỹ năng Bắt buộc (45%)
                  </span>
                  <p className="tabular-metric mt-1 text-xl font-bold text-slate-900">
                    {currentReport.score_breakdown.requiredSkillsScore}%
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500">
                    2. Kỹ năng Ưu tiên (15%)
                  </span>
                  <p className="tabular-metric mt-1 text-xl font-bold text-slate-900">
                    {currentReport.score_breakdown.preferredSkillsScore}%
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500">
                    3. Độ sâu Thành thạo 1–5 (15%)
                  </span>
                  <p className="tabular-metric mt-1 text-xl font-bold text-blue-700">
                    {currentReport.score_breakdown.proficiencyAlignmentScore}%
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500">4. Kinh nghiệm (15%)</span>
                  <p className="tabular-metric mt-1 text-xl font-bold text-slate-900">
                    {currentReport.score_breakdown.experienceAlignmentScore}%
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500">5. Học vấn (10%)</span>
                  <p className="tabular-metric mt-1 text-xl font-bold text-slate-900">
                    {currentReport.score_breakdown.educationAlignmentScore}%
                  </p>
                </div>
              </div>

              {/* Mandatory Transparency Disclaimer */}
              <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <strong>Tuyên bố Minh bạch:</strong>{' '}
                  {currentReport.disclaimer}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Matched Skills vs Missing Skills & Proficiency Gaps */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Matched Skills */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Kỹ năng Đã Đáp ứng (Matched Skills:{' '}
                  {currentReport.matched_skills.length})
                </CardTitle>
                <CardDescription>
                  So sánh mức độ thành thạo hiện tại của bạn với yêu cầu của vị
                  trí (thang 1–5).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {currentReport.matched_skills.length === 0 ? (
                  <p className="text-slate-500">
                    Chưa có kỹ năng nào trong hồ sơ trùng với yêu cầu của vị trí
                    này.
                  </p>
                ) : (
                  currentReport.matched_skills.map((sk) => (
                    <div
                      key={sk.skillId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div>
                        <span className="font-bold text-slate-900">
                          {sk.canonicalName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            sk.proficiencyGap === 0 ? 'emerald' : 'amber'
                          }
                          className="font-mono"
                        >
                          Hồ sơ Lv.{sk.userProficiency}/5 vs Yêu cầu Lv.
                          {sk.requiredProficiency}/5
                        </Badge>
                        {sk.proficiencyGap > 0 && (
                          <span className="font-semibold text-amber-700">
                            Thiếu {sk.proficiencyGap} bậc
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Missing Skills */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-red-800">
                  <XCircle className="h-5 w-5 text-red-600" />
                  Kỹ năng Còn Thiếu (Missing Skills:{' '}
                  {currentReport.missing_skills.length})
                </CardTitle>
                <CardDescription>
                  Các kỹ năng xuất hiện trong JD nhưng chưa có trong Hồ sơ Kỹ
                  năng của bạn.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {currentReport.missing_skills.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-900">
                    Xuất sắc! Bạn không thiếu bất kỳ kỹ năng nào trong danh sách
                    yêu cầu của JD này.
                  </div>
                ) : (
                  currentReport.missing_skills.map((ms) => (
                    <div
                      key={ms.skillId}
                      className="space-y-1.5 rounded-xl border border-red-200 bg-red-50/50 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {ms.canonicalName}
                        </span>
                        <Badge variant="outline" className="font-mono">
                          Cần đạt Lv.{ms.requiredProficiency}/5
                        </Badge>
                      </div>
                      {ms.evidenceQuote && (
                        <p className="text-[11px] text-slate-600">
                          <em>&quot;{ms.evidenceQuote}&quot;</em>
                        </p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Experience Gap, Education Gap, Strengths, Weaknesses & Actionable Recommendations */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Strengths & Weaknesses */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle className="text-base">
                  Điểm mạnh &amp; Điểm hạn chế
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="space-y-2">
                  <p className="font-bold text-emerald-800">
                    Điểm mạnh (Strengths):
                  </p>
                  {currentReport.strengths.map((st, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="text-slate-700">{st}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="font-bold text-amber-800">
                    Khoảng cách cần bù đắp (Weaknesses / Gaps):
                  </p>
                  {currentReport.weaknesses.length === 0 ? (
                    <p className="text-slate-500">
                      Không phát hiện khoảng cách lớn.
                    </p>
                  ) : (
                    currentReport.weaknesses.map((wk, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span className="text-slate-700">{wk}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-slate-500">
                      <Briefcase className="h-3.5 w-3.5" />
                      Kinh nghiệm:
                    </span>
                    <span className="font-semibold text-slate-900">
                      Hồ sơ {currentReport.experience_comparison.userYears} năm
                      vs JD{' '}
                      {currentReport.experience_comparison.requiredMinYears !==
                      null
                        ? `${currentReport.experience_comparison.requiredMinYears} năm`
                        : 'UNSPECIFIED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-slate-500">
                      <GraduationCap className="h-3.5 w-3.5" />
                      Học vấn:
                    </span>
                    <span className="font-semibold text-slate-900">
                      {currentReport.education_comparison.userEducation} vs{' '}
                      {currentReport.education_comparison.requiredEducation ??
                        'UNSPECIFIED'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Actionable Recommendations */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="h-5 w-5 text-blue-600" />
                    Khuyến nghị Hành động Cụ thể (Actionable Recommendations)
                  </CardTitle>
                  <Link href="/roadmap">
                    <Button variant="outline" size="sm">
                      Mở Lộ trình 30/60/90 Ngày
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {currentReport.recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {idx + 1}. {rec.title}
                      </span>
                      <Badge
                        variant={
                          rec.priority === 'CRITICAL'
                            ? 'red'
                            : rec.priority === 'HIGH'
                            ? 'amber'
                            : 'blue'
                        }
                      >
                        Ưu tiên: {rec.priority}
                      </Badge>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {rec.action}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Append-Only Matching History Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-5 w-5 text-blue-600" />
            Lịch sử Đối chiếu Năng lực ({history.length} bản ghi — Append-Only)
          </CardTitle>
          <CardDescription>
            Mọi lần chạy phân tích đều được lưu độc lập theo thời gian để bạn
            theo dõi sự tiến bộ của điểm Matching sau khi nâng cấp kỹ năng.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2.5 font-semibold">Vị trí &amp; Công ty</th>
                  <th className="pb-2.5 font-semibold">Matching Score</th>
                  <th className="pb-2.5 font-semibold">Kỹ năng Khớp / Thiếu</th>
                  <th className="pb-2.5 font-semibold">Thời gian chạy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 10).map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setCurrentReport(item)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="py-2.5 font-semibold text-slate-900">
                      {item.job_title} —{' '}
                      <span className="font-normal text-slate-600">
                        {item.company_name}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <Badge
                        variant={
                          item.overall_score >= 75
                            ? 'emerald'
                            : item.overall_score >= 50
                            ? 'blue'
                            : 'amber'
                        }
                        className="tabular-metric font-mono"
                      >
                        {item.overall_score}/100
                      </Badge>
                    </td>
                    <td className="py-2.5 text-slate-600">
                      <span className="font-semibold text-emerald-700">
                        {item.matched_skills.length} khớp
                      </span>{' '}
                      /{' '}
                      <span className="font-semibold text-red-700">
                        {item.missing_skills.length} thiếu
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {formatRelativeDateVi(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SkillGapAnalysisPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-44 w-full" />
        </div>
      }
    >
      <SkillGapAnalysisContent />
    </Suspense>
  );
}
