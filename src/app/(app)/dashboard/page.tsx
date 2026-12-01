'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  CalendarPlus,
  Building2,
  Banknote,
  Award,
  Layers,
  Clock,
  RotateCcw,
  ArrowRight,
  AlertTriangle,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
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
import {
  DataTierBadge,
  InsufficientSampleBadge,
} from '@/components/shared/data-tier-badge';
import { EmptyState, ErrorState } from '@/components/shared/feedback-states';
import { formatRelativeDateVi } from '@/lib/utils/formatters';
import type { MarketOverviewAnalytics } from '@/modules/market/market-analytics';
import {
  SEED_INDUSTRIES,
  SEED_JOB_CATEGORIES,
} from '@/modules/ingestion/seed-data';
import { VIETNAM_PROVINCES } from '@/modules/ingestion/location-normalizer';
import { RealtimePlatformSyncBar } from '@/components/shared/realtime-platform-sync-bar';

const CHART_COLORS = [
  '#2563EB',
  '#0F172A',
  '#059669',
  '#4F46E5',
  '#D97706',
  '#0284C7',
];

export default function MarketOverviewDashboardPage() {
  const [dateRangeDays, setDateRangeDays] = useState<number>(0);
  const [industry, setIndustry] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [province, setProvince] = useState<string>('');
  const [seniority, setSeniority] = useState<string>('');
  const [employmentType, setEmploymentType] = useState<string>('');
  const [sourceCode, setSourceCode] = useState<string>('');
  const [dataTierFilter, setDataTierFilter] = useState<
    'ALL' | 'REAL_ONLY' | 'SAMPLE_ONLY'
  >('ALL');

  const [analytics, setAnalytics] = useState<MarketOverviewAnalytics | null>(
    null
  );
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMarketOverview = useCallback(
    async (signal?: AbortSignal) => {
      setRefreshing(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (dateRangeDays > 0)
          params.set('dateRangeDays', String(dateRangeDays));
        if (industry) params.set('industry', industry);
        if (category) params.set('category', category);
        if (province) params.set('province', province);
        if (seniority) params.set('seniority', seniority);
        if (employmentType) params.set('employmentType', employmentType);
        if (sourceCode) params.set('sourceCode', sourceCode);
        params.set('dataTierFilter', dataTierFilter);

        const res = await fetch(`/api/market/overview?${params.toString()}`, {
          signal,
        });
        const json = await res.json();
        if (signal?.aborted) return;
        if (!json.success) {
          setError(
            json.error?.message || 'Không thể tải dữ liệu phân tích thị trường.'
          );
          return;
        }
        setAnalytics(json.data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối khi truy vấn dữ liệu thị trường.'
        );
      } finally {
        if (!signal?.aborted) {
          setInitialLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      dateRangeDays,
      industry,
      category,
      province,
      seniority,
      employmentType,
      sourceCode,
      dataTierFilter,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchMarketOverview(controller.signal);
    return () => controller.abort();
  }, [fetchMarketOverview]);

  function handleResetFilters() {
    setDateRangeDays(0);
    setIndustry('');
    setCategory('');
    setProvince('');
    setSeniority('');
    setEmploymentType('');
    setSourceCode('');
    setDataTierFilter('ALL');
  }

  return (
    <div className="space-y-6">
      {/* Modern Minimalist Executive Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_3px_0_rgba(15,23,42,0.02)] sm:p-6 lg:flex-row lg:items-center">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-blue-600">
              REAL-TIME MARKET INTELLIGENCE
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Tổng quan Thị trường Lao động
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Phân tích nhu cầu tuyển dụng, phân bổ ngành, địa phương, xu hướng kỹ
            năng và mức lương chuẩn hóa từ cơ sở dữ liệu.
          </p>
        </div>

        {/* Data Freshness Timestamp */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {analytics && (
            <span className="flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/70 px-3.5 py-1.5 text-slate-700">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-blue-600" />
              Cập nhật:{' '}
              <strong className="font-bold text-slate-900">
                {formatRelativeDateVi(analytics.dataFreshness.lastUpdatedAt)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Sub-navigation to Deep-Dive Market Pages */}
      <RealtimePlatformSyncBar
        onSyncCompleted={fetchMarketOverview}
        selectedSourceFilter={sourceCode}
        onSelectSourceFilter={(code) => setSourceCode(code)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white px-5 py-3.5 text-xs shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
        <span className="font-bold text-slate-700">
          Báo cáo phân tích chuyên sâu:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/market/industries">
            <Button variant="outline" size="sm" className="rounded-full">
              Phân tích Ngành nghề
            </Button>
          </Link>
          <Link href="/market/skills">
            <Button variant="outline" size="sm" className="rounded-full">
              Xếp hạng Kỹ năng
            </Button>
          </Link>
          <Link href="/market/locations">
            <Button variant="outline" size="sm" className="rounded-full">
              Bản đồ Địa phương
            </Button>
          </Link>
          <Link href="/market/salary">
            <Button variant="outline" size="sm" className="rounded-full">
              Phân tích Mức lương (Salary Intelligence)
            </Button>
          </Link>
        </div>
      </div>

      {/* 6 Mandatory Dashboard Filters */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            <select
              aria-label="Khoảng thời gian (Date Range)"
              value={dateRangeDays}
              onChange={(e) => setDateRangeDays(Number(e.target.value))}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value={0}>Thời gian: Toàn bộ</option>
              <option value={7}>7 ngày gần nhất</option>
              <option value={14}>14 ngày gần nhất</option>
              <option value={30}>30 ngày gần nhất</option>
              <option value={90}>90 ngày gần nhất</option>
            </select>

            <select
              aria-label="Ngành nghề (Industry)"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Ngành: Tất cả ngành</option>
              {SEED_INDUSTRIES.map((ind) => (
                <option key={ind.slug} value={ind.slug}>
                  {ind.nameVi}
                </option>
              ))}
            </select>

            <select
              aria-label="Nhóm công việc (Job Category)"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Nhóm nghề: Tất cả</option>
              {SEED_JOB_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.labelVi}
                </option>
              ))}
            </select>

            <select
              aria-label="Địa điểm (Location)"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Địa điểm: Tất cả</option>
              {VIETNAM_PROVINCES.slice(0, 6).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
              <option value="REMOTE">Làm việc từ xa (Remote)</option>
            </select>

            <select
              aria-label="Cấp bậc kinh nghiệm (Experience Level)"
              value={seniority}
              onChange={(e) => setSeniority(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="">Cấp bậc: Tất cả</option>
              <option value="FRESHER">Fresher</option>
              <option value="JUNIOR">Junior</option>
              <option value="MIDDLE">Middle</option>
              <option value="SENIOR">Senior</option>
              <option value="LEAD">Lead</option>
              <option value="MANAGER">Manager</option>
            </select>

            <div className="flex items-center gap-2">
              <select
                aria-label="Loại hình công việc (Employment Type)"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-slate-200/95 bg-slate-50/80 px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="">Loại hình: Tất cả</option>
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERNSHIP">Internship</option>
              </select>
              <button
                type="button"
                onClick={handleResetFilters}
                title="Đặt lại bộ lọc"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/95 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {initialLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="p-5 space-y-3">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-3 w-48" />
              </Card>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void fetchMarketOverview()} />
      ) : !analytics || analytics.kpis.totalActiveJobs === 0 ? (
        <EmptyState
          title="Không có dữ liệu khớp với bộ lọc hiện tại"
          description="Tập lọc của bạn hiện trả về 0 tin tuyển dụng. Hãy đặt lại bộ lọc hoặc chuyển sang chế độ 'All Data' / Import thêm dữ liệu CSV."
          actionLabel="Đặt lại toàn bộ bộ lọc"
          onAction={handleResetFilters}
        />
      ) : (
        <div
          className={`space-y-6 transition-opacity duration-150 ${
            refreshing ? 'opacity-70' : 'opacity-100'
          }`}
        >
          {/* 6 MANDATORY KPI CARDS */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* KPI 1: Total Active Jobs */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    1. Tổng số Việc làm Đang tuyển (Total Active Jobs)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Briefcase className="h-4 w-4" />
                  </span>
                </div>
                <CardTitle className="tabular-metric pt-1 text-3xl font-bold text-slate-900">
                  {analytics.kpis.totalActiveJobs.toLocaleString('vi-VN')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs text-slate-500">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-4/5 rounded-full bg-blue-600" />
                </div>
                <div className="flex items-center justify-between">
                  <span>Tổng số tin tuyển dụng đang mở</span>
                  <Link
                    href="/jobs"
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    Xem danh sách →
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* KPI 2: New Jobs This Week */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    2. Việc làm Mới trong Tuần (New Jobs This Week)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CalendarPlus className="h-4 w-4" />
                  </span>
                </div>
                <CardTitle className="tabular-metric pt-1 text-3xl font-bold text-emerald-700">
                  +{analytics.kpis.newJobsThisWeek.toLocaleString('vi-VN')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Tính trong chu kỳ 7 ngày gần nhất của tập dữ liệu
              </CardContent>
            </Card>

            {/* KPI 3: Total Companies Hiring */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    3. Doanh nghiệp Đang tuyển (Total Companies Hiring)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Building2 className="h-4 w-4" />
                  </span>
                </div>
                <CardTitle className="tabular-metric pt-1 text-3xl font-bold text-slate-900">
                  {analytics.kpis.totalCompaniesHiring.toLocaleString('vi-VN')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Số lượng pháp nhân doanh nghiệp duy nhất có tin ACTIVE
              </CardContent>
            </Card>

            {/* KPI 4: Median Salary (Enforcing Sample Size Guardrail n >= 5) */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    4. Mức lương Trung vị (Median Monthly Salary)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Banknote className="h-4 w-4" />
                  </span>
                </div>
                {analytics.kpis.salary.status === 'AVAILABLE' ? (
                  <CardTitle className="tabular-metric pt-1 text-3xl font-bold text-emerald-700">
                    {analytics.kpis.salary.medianSalaryMillionVnd} triệu VNĐ
                  </CardTitle>
                ) : (
                  <CardTitle className="flex items-center gap-1.5 pt-1 text-base font-bold text-amber-800">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Insufficient Data (Chưa đủ cỡ mẫu)
                  </CardTitle>
                )}
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                {analytics.kpis.salary.status === 'AVAILABLE' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-metric font-medium text-slate-600">
                      P25: {analytics.kpis.salary.p25SalaryMillionVnd}M • P75:{' '}
                      {analytics.kpis.salary.p75SalaryMillionVnd}M
                    </span>
                    <Badge variant="emerald">
                      Cỡ mẫu n = {analytics.kpis.salary.sampleSize}
                    </Badge>
                  </div>
                ) : (
                  <InsufficientSampleBadge
                    sampleSize={analytics.kpis.salary.sampleSize}
                    minRequired={analytics.kpis.salary.minRequiredSampleSize}
                  />
                )}
              </CardContent>
            </Card>

            {/* KPI 5: Most Demanded Skills */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    5. Kỹ năng Yêu cầu Cao nhất (Most Demanded Skills)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Award className="h-4 w-4" />
                  </span>
                </div>
                <CardTitle className="truncate pt-1 text-lg font-bold text-slate-900">
                  {analytics.kpis.mostDemandedSkills[0]?.name || 'Chưa có'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1.5">
                  {analytics.kpis.mostDemandedSkills.slice(0, 4).map((sk) => (
                    <Badge key={sk.skillId} variant="blue">
                      {sk.name} ({sk.count})
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* KPI 6: Most Active Industries */}
            <Card className="premium-card-lift">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="font-semibold text-slate-600">
                    6. Ngành Tuyển dụng Sôi động (Most Active Industries)
                  </CardDescription>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Layers className="h-4 w-4" />
                  </span>
                </div>
                <CardTitle className="truncate pt-1 text-lg font-bold text-slate-900">
                  {analytics.kpis.mostActiveIndustries[0]?.nameVi || 'Chưa có'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs text-slate-600">
                <div className="flex h-2 w-full gap-1">
                  <span className="acru-segment-pill h-full flex-[4] rounded-sm bg-blue-600" />
                  <span className="acru-segment-pill h-full flex-[3] rounded-sm bg-indigo-600" />
                  <span className="acru-segment-pill h-full flex-[2] rounded-sm bg-emerald-600" />
                  <span className="acru-segment-pill h-full flex-[2] rounded-sm bg-sky-500" />
                  <span className="acru-segment-pill h-full flex-[2] rounded-sm bg-slate-200" />
                </div>
                <div>
                  Chiếm{' '}
                  <strong className="tabular-metric font-bold text-slate-900">
                    {analytics.kpis.mostActiveIndustries[0]?.sharePercent ?? 0}%
                  </strong>{' '}
                  tổng nhu cầu ({analytics.kpis.mostActiveIndustries[0]?.count ?? 0}{' '}
                  vị trí)
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 6 MANDATORY ANALYTICAL CHARTS */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* CHART 1: Job Posting Trend */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    1. Xu hướng Đăng tin Tuyển dụng (Job Posting Trend)
                  </CardTitle>
                  <Badge variant="outline">
                    n = {analytics.kpis.totalActiveJobs}
                  </Badge>
                </div>
                <CardDescription>
                  Số lượng tin tuyển dụng theo ngày phát hành trong cơ sở dữ
                  liệu.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.charts.jobPostingTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="jobCount"
                        name="Số tin đăng"
                        stroke="#2563EB"
                        fill="#93C5FD"
                        fillOpacity={0.35}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* CHART 2: Job Distribution by Industry */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    2. Phân bổ Việc làm theo Ngành (Industry Distribution)
                  </CardTitle>
                  <Link
                    href="/market/industries"
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Chi tiết →
                  </Link>
                </div>
                <CardDescription>
                  Tỷ trọng nhu cầu tuyển dụng và số doanh nghiệp theo từng nhóm
                  ngành.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.charts.industryDistribution}
                      layout="vertical"
                      margin={{ left: 20, right: 16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="industryName"
                        width={150}
                        tick={{ fontSize: 11, fill: '#0F172A' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="jobCount"
                        name="Số lượng việc làm"
                        radius={[0, 6, 6, 0]}
                        isAnimationActive={false}
                      >
                        {analytics.charts.industryDistribution.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* CHART 3: Top Required Skills */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    3. Top Kỹ năng Được Yêu cầu Nhiều nhất (Top Required Skills)
                  </CardTitle>
                  <Link
                    href="/market/skills"
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Bảng xếp hạng →
                  </Link>
                </div>
                <CardDescription>
                  Đã chuẩn hóa qua từ điển Canonical Skills & Skill Aliases.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.charts.topRequiredSkills.slice(0, 8)}
                      layout="vertical"
                      margin={{ left: 20, right: 16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={140}
                        tick={{ fontSize: 11, fill: '#0F172A' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="jobCount"
                        name="Số tin yêu cầu"
                        fill="#2563EB"
                        radius={[0, 6, 6, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* CHART 4: Salary Distribution (Enforcing Sample Size Guardrail) */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    4. Phân phối Mức lương Tháng (Salary Distribution)
                  </CardTitle>
                  <Link
                    href="/market/salary"
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Salary Intelligence →
                  </Link>
                </div>
                <CardDescription>
                  Chuẩn hóa theo triệu VNĐ/tháng trên các tin có công khai lương
                  (n = {analytics.charts.salaryDistribution.sampleSize}).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {analytics.charts.salaryDistribution.status ===
                'INSUFFICIENT_DATA' ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-6 text-center">
                    <AlertTriangle className="h-8 w-8 text-amber-600" />
                    <h4 className="mt-3 text-sm font-bold text-amber-950">
                      Ẩn Biểu đồ Phân phối Lương do Cỡ mẫu Thấp (n ={' '}
                      {analytics.charts.salaryDistribution.sampleSize}/
                      {
                        analytics.charts.salaryDistribution
                          .minRequiredSampleSize
                      }
                      )
                    </h4>
                    <p className="mt-1 max-w-md text-xs text-amber-800 leading-relaxed">
                      Theo nguyên tắc thống kê của JOBINTEL AI, hệ thống không
                      vẽ biểu đồ phân phối lương khi số lượng tin có công khai
                      lương nhỏ hơn{' '}
                      {
                        analytics.charts.salaryDistribution
                          .minRequiredSampleSize
                      }{' '}
                      để tránh gây hiểu lầm cho người tìm việc.
                    </p>
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analytics.charts.salaryDistribution.buckets}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          dataKey="bucketLabel"
                          tick={{ fontSize: 11, fill: '#0F172A' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#475569' }}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="jobCount"
                          name="Số lượng việc làm"
                          fill="#059669"
                          radius={[6, 6, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* CHART 5: Job Distribution by Location */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    5. Phân bổ Việc làm theo Địa phương (Location Distribution)
                  </CardTitle>
                  <Link
                    href="/market/locations"
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Chi tiết Tỉnh/Thành →
                  </Link>
                </div>
                <CardDescription>
                  So sánh nhu cầu tuyển dụng tại TP.HCM, Hà Nội, Đà Nẵng, Bắc
                  Ninh, Bình Dương & Remote.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.charts.locationDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="provinceName"
                        tick={{ fontSize: 11, fill: '#0F172A' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="jobCount"
                        name="Tổng tin tuyển dụng"
                        fill="#0F172A"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* CHART 6: Experience Level Distribution */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    6. Phân bổ theo Cấp bậc Kinh nghiệm (Experience Level)
                  </CardTitle>
                  <Badge variant="blue">Seniority Breakdown</Badge>
                </div>
                <CardDescription>
                  Cơ cấu nhu cầu từ Fresher / Junior tới Middle, Senior, Lead và
                  Manager.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.charts.experienceLevelDistribution}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="seniority"
                        tick={{ fontSize: 11, fill: '#0F172A' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="jobCount"
                        name="Số vị trí"
                        fill="#4F46E5"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
