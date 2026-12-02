'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  MapPin,
  Building2,
  Banknote,
  Briefcase,
  Calendar,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  Filter,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DataTierBadge } from '@/components/shared/data-tier-badge';
import { EmptyState, ErrorState } from '@/components/shared/feedback-states';
import {
  formatSalaryRange,
  formatRelativeDateVi,
} from '@/lib/utils/formatters';
import type {
  JobWithUserContext,
  JobSearchResultEnvelope,
} from '@/modules/jobs/job-service';
import { RealtimePlatformSyncBar } from '@/components/shared/realtime-platform-sync-bar';

const SENIORITY_OPTIONS = [
  { value: '', label: 'Tất cả cấp bậc' },
  { value: 'INTERN', label: 'Thực tập sinh (Intern)' },
  { value: 'FRESHER', label: 'Mới tốt nghiệp (Fresher)' },
  { value: 'JUNIOR', label: 'Junior (1-2 năm)' },
  { value: 'MIDDLE', label: 'Middle (2-4 năm)' },
  { value: 'SENIOR', label: 'Senior (4+ năm)' },
  { value: 'LEAD', label: 'Tech Lead / Team Lead' },
  { value: 'MANAGER', label: 'Manager / Quản lý' },
];

const WORK_MODE_OPTIONS = [
  { value: '', label: 'Tất cả hình thức' },
  { value: 'ONSITE', label: 'Tại văn phòng (Onsite)' },
  { value: 'HYBRID', label: 'Linh hoạt (Hybrid)' },
  { value: 'REMOTE', label: 'Từ xa (Remote)' },
];

const EMPLOYMENT_OPTIONS = [
  { value: '', label: 'Tất cả loại công việc' },
  { value: 'FULL_TIME', label: 'Toàn thời gian (Full-time)' },
  { value: 'PART_TIME', label: 'Bán thời gian (Part-time)' },
  { value: 'CONTRACT', label: 'Hợp đồng (Contract)' },
  { value: 'INTERNSHIP', label: 'Thực tập (Internship)' },
];

export default function JobExplorerPage() {
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('');
  const [province, setProvince] = useState('');
  const [seniority, setSeniority] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [skill, setSkill] = useState('');
  const [sourceCode, setSourceCode] = useState('');
  const [salaryMinMillion, setSalaryMinMillion] = useState<number>(0);
  const [postedWithinDays, setPostedWithinDays] = useState<number>(0);
  const [dataTierFilter, setDataTierFilter] = useState<
    'ALL' | 'REAL_ONLY' | 'SAMPLE_ONLY'
  >('ALL');
  const [sortBy, setSortBy] = useState<
    'posted_date' | 'relevance' | 'salary_desc'
  >('posted_date');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<JobWithUserContext[]>([]);
  const [meta, setMeta] = useState<{
    pagination: JobSearchResultEnvelope['pagination'];
    facets: JobSearchResultEnvelope['facets'];
    dataFreshness: string;
  } | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Sync `?q=` from Topbar quick search on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlQ = new URLSearchParams(window.location.search).get('q');
      if (urlQ) {
        setSearchInput(urlQ);
        setQ(urlQ);
      }
    }
  }, []);

  // Debounce search typing by 260ms so typing stays 60fps without spamming API
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ((prev) => {
        if (prev !== searchInput) {
          setPage(1);
        }
        return searchInput;
      });
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchJobs = useCallback(
    async (signal?: AbortSignal) => {
      setRefreshing(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (industry) params.set('industry', industry);
        if (province) params.set('province', province);
        if (seniority) params.set('seniority', seniority);
        if (workMode) params.set('workMode', workMode);
        if (employmentType) params.set('employmentType', employmentType);
        if (skill) params.set('skill', skill);
        if (sourceCode) params.set('sourceCode', sourceCode);
        if (salaryMinMillion > 0)
          params.set('salaryMinMillion', String(salaryMinMillion));
        if (postedWithinDays > 0)
          params.set('postedWithinDays', String(postedWithinDays));
        params.set('dataTierFilter', dataTierFilter);
        params.set('sortBy', sortBy);
        params.set('page', String(page));
        params.set('limit', '9');

        const res = await fetch(`/api/jobs?${params.toString()}`, { signal });
        const json = await res.json();
        if (signal?.aborted) return;
        if (!json.success) {
          setError(json.error?.message || 'Không thể tải danh sách việc làm.');
          return;
        }
        setItems(json.data);
        setMeta(json.meta);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối khi truy vấn danh sách việc làm.'
        );
      } finally {
        if (!signal?.aborted) {
          setInitialLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      q,
      industry,
      province,
      seniority,
      workMode,
      employmentType,
      skill,
      sourceCode,
      salaryMinMillion,
      postedWithinDays,
      dataTierFilter,
      sortBy,
      page,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchJobs(controller.signal);
    return () => controller.abort();
  }, [fetchJobs]);

  function handleResetFilters() {
    setSearchInput('');
    setQ('');
    setIndustry('');
    setProvince('');
    setSeniority('');
    setWorkMode('');
    setEmploymentType('');
    setSkill('');
    setSourceCode('');
    setSalaryMinMillion(0);
    setPostedWithinDays(0);
    setDataTierFilter('ALL');
    setSortBy('posted_date');
    setPage(1);
  }

  async function handleToggleSave(job: JobWithUserContext) {
    const nextSaved = !job.is_saved;
    setSavingId(job.id);
    // Optimistic 0ms UI update — no full list refetch freeze!
    setItems((prev) =>
      prev.map((item) =>
        item.id === job.id ? { ...item, is_saved: nextSaved } : item
      )
    );
    try {
      const res = nextSaved
        ? await fetch(`/api/jobs/${job.id}/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ applicationStatus: 'SAVED' }),
          })
        : await fetch(`/api/jobs/${job.id}/save`, { method: 'DELETE' });
      if (!res.ok) {
        // Revert if unauthorized or failed
        setItems((prev) =>
          prev.map((item) =>
            item.id === job.id ? { ...item, is_saved: job.is_saved } : item
          )
        );
      }
    } catch {
      setItems((prev) =>
        prev.map((item) =>
          item.id === job.id ? { ...item, is_saved: job.is_saved } : item
        )
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Khám phá Việc làm (Job Explorer)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tìm kiếm theo chức danh, doanh nghiệp, kỹ năng chuẩn hóa và đối
            chiếu trực tiếp với nguồn dữ liệu tuyển dụng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {meta && (
            <span className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Cập nhật: <strong>{formatRelativeDateVi(meta.dataFreshness)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Realtime Multi-Platform Sync Bar (TopCV, VietnamWorks, YBOX, JobsGO, Upzi) */}
      <RealtimePlatformSyncBar
        onSyncCompleted={fetchJobs}
        selectedSourceFilter={sourceCode}
        onSelectSourceFilter={(code) => {
          setSourceCode(code);
          setPage(1);
        }}
      />

      {/* Multi-Dimensional Search & Filter Control Panel */}
      <Card className="border-slate-200/90">
        <CardContent className="space-y-4 p-5">
          {/* Top Search & Sort Row */}
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-9">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Tìm theo chức danh (VD: Data Analyst), công ty, hoặc kỹ năng (React, SQL, VAS)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10"
              />
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Sắp xếp kết quả"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(
                    e.target.value as 'posted_date' | 'relevance' | 'salary_desc'
                  );
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="posted_date">Sắp xếp: Mới đăng gần nhất</option>
                <option value="relevance">Sắp xếp: Độ liên quan từ khóa</option>
                <option value="salary_desc">Sắp xếp: Mức lương cao nhất</option>
              </select>
            </div>
          </div>

          {/* Detailed Filters Grid */}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            <select
              aria-label="Lọc theo ngành"
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Tất cả ngành nghề</option>
              {meta?.facets.industries.map((ind) => (
                <option key={ind.slug} value={ind.slug}>
                  {ind.nameVi} ({ind.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo địa điểm"
              value={province}
              onChange={(e) => {
                setProvince(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Tất cả Tỉnh / Thành phố</option>
              {meta?.facets.provinces.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} ({p.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo cấp bậc kinh nghiệm"
              value={seniority}
              onChange={(e) => {
                setSeniority(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              {SENIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo mức lương tối thiểu"
              value={salaryMinMillion}
              onChange={(e) => {
                setSalaryMinMillion(Number(e.target.value));
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value={0}>Mức lương: Tất cả</option>
              <option value={15}>Từ 15 triệu VNĐ/tháng</option>
              <option value={25}>Từ 25 triệu VNĐ/tháng</option>
              <option value={35}>Từ 35 triệu VNĐ/tháng</option>
              <option value={45}>Từ 45 triệu VNĐ/tháng</option>
            </select>

            <select
              aria-label="Lọc theo hình thức làm việc"
              value={workMode}
              onChange={(e) => {
                setWorkMode(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              {WORK_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo loại công việc"
              value={employmentType}
              onChange={(e) => {
                setEmploymentType(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              {EMPLOYMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Skill Chips & Reset Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Filter aria-hidden="true" className="h-3.5 w-3.5" />
                Kỹ năng phổ biến:
              </span>
              {meta?.facets.skills.slice(0, 8).map((sk) => {
                const active = skill === sk.slug;
                return (
                  <button
                    key={sk.slug}
                    type="button"
                    onClick={() => {
                      setSkill(active ? '' : sk.slug);
                      setPage(1);
                    }}
                    className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                        : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {sk.name} ({sk.count})
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Đặt lại bộ lọc
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Results Summary Bar */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span className="flex items-center gap-2">
          <span>
            Tìm thấy{' '}
            <strong className="tabular-metric font-bold text-slate-900">
              {(meta?.pagination.total ?? 0).toLocaleString('vi-VN')}
            </strong>{' '}
            tin tuyển dụng phù hợp
          </span>
          {refreshing && !initialLoading && (
            <span className="font-medium text-blue-600">• Đang lọc...</span>
          )}
        </span>
        <Link
          href="/saved-jobs"
          className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline"
        >
          <BookmarkCheck className="h-4 w-4" />
          Xem danh sách việc làm đã lưu
        </Link>
      </div>

      {/* Loading / Error / Empty / Job Cards Grid */}
      {initialLoading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-5 space-y-4">
              <div className="flex justify-between">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-6 w-16" />
              </div>
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void fetchJobs()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy tin tuyển dụng phù hợp"
          description="Bộ lọc hiện tại không khớp với bản ghi nào trong cơ sở dữ liệu. Hãy thử nới rộng điều kiện tìm kiếm hoặc đặt lại bộ lọc."
          actionLabel="Đặt lại toàn bộ bộ lọc"
          onAction={handleResetFilters}
        />
      ) : (
        <div
          className={`grid gap-5 transition-opacity duration-150 md:grid-cols-2 lg:grid-cols-3 ${
            refreshing ? 'opacity-65' : 'opacity-100'
          }`}
        >
          {items.map((job) => (
            <Card
              key={job.id}
              className="premium-card-lift flex flex-col justify-between"
            >
              <CardHeader className="space-y-3.5 pb-3">
                {/* Top Status & Save Button Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="blue" className="text-[11px]">
                    {job.industry_name_vi}
                  </Badge>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {job.status}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => handleToggleSave(job)}
                      disabled={savingId === job.id}
                      title={
                        job.is_saved
                          ? 'Bỏ lưu việc làm này'
                          : 'Lưu việc làm yêu thích'
                      }
                      className={`rounded-xl border p-1.5 transition-colors ${
                        job.is_saved
                          ? 'border-blue-200 bg-blue-50 text-blue-600'
                          : 'border-slate-200/90 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-700'
                      }`}
                    >
                      {job.is_saved ? (
                        <BookmarkCheck className="h-4 w-4" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Job Title & Company */}
                <div className="flex items-start gap-3">
                  <div
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-xs font-extrabold uppercase text-blue-600"
                  >
                    {(job.company_name || 'J').slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="group block focus:outline-none"
                    >
                      <CardTitle className="line-clamp-2 text-base font-bold text-slate-900 transition-colors group-hover:text-blue-600">
                        {job.normalized_title}
                      </CardTitle>
                    </Link>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{job.company_name}</span>
                    </p>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3.5 pb-4">
                {/* Highlighted Salary Pill */}
                <div className="flex items-center justify-between rounded-xl border border-emerald-200/75 bg-emerald-50/50 px-3.5 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-emerald-800">
                    <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                    Mức lương:
                  </span>
                  <span className="tabular-metric font-bold text-emerald-700">
                    {formatSalaryRange({
                      isDisclosed: job.is_salary_disclosed,
                      salaryMin: job.salary_min,
                      salaryMax: job.salary_max,
                      currency: job.currency,
                      salaryType: job.salary_type,
                    })}
                  </span>
                </div>

                {/* Metadata Grid: Location, Experience, Posted Date */}
                <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/75 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-blue-600" />
                      Địa điểm:
                    </span>
                    <span className="font-semibold text-slate-800">
                      {job.province_name || 'UNSPECIFIED'} (
                      {job.work_mode || 'UNSPECIFIED'})
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                      Kinh nghiệm:
                    </span>
                    <span className="font-medium text-slate-800">
                      {job.seniority_level || 'UNSPECIFIED'} •{' '}
                      {job.experience_min_years === null
                        ? 'UNSPECIFIED'
                        : job.experience_min_years === 0
                        ? 'Không yêu cầu (0 năm)'
                        : `Từ ${job.experience_min_years} năm`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Ngày đăng:
                    </span>
                    <span className="tabular-metric text-slate-600">
                      {formatRelativeDateVi(job.posted_date)} •{' '}
                      {job.employment_type || 'UNSPECIFIED'}
                    </span>
                  </div>
                </div>

                {/* Required Skills Badges */}
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                    Kỹ năng yêu cầu ({job.skills.length}):
                  </p>
                  {job.skills.length === 0 ? (
                    <Badge
                      variant="outline"
                      className="font-mono text-[11px] text-slate-500"
                    >
                      UNSPECIFIED
                    </Badge>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {job.skills.slice(0, 5).map((sk) => (
                        <Badge key={sk.skillId} variant="blue">
                          {sk.canonicalName}
                        </Badge>
                      ))}
                      {job.skills.length > 5 && (
                        <Badge variant="default">
                          +{job.skills.length - 5}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>

              <CardFooter className="flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                  <span>{job.source_name}</span>
                  {job.original_url && (
                    <a
                      href={job.original_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-blue-600 hover:underline"
                    >
                      Gốc
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <Link href={`/jobs/${job.id}`}>
                  <Button variant="outline" size="sm" className="rounded-full">
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                    Chi tiết &amp; Phân tích JD
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Server-Backed Pagination Bar */}
      {meta && meta.pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs text-slate-600">
            Trang{' '}
            <strong className="font-semibold text-slate-900">
              {meta.pagination.page}
            </strong>{' '}
            / {meta.pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(meta.pagination.totalPages, p + 1))
              }
            >
              Tiếp
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
