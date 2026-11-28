import Link from 'next/link';
import {
  BarChart3,
  Briefcase,
  Target,
  Database,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { DataTierBadge } from '@/components/shared/data-tier-badge';

const ARCHITECTURE_PILLARS = [
  {
    icon: BarChart3,
    title: 'Market Overview & Salary Guardrails',
    description:
      'Phân tích nhu cầu tuyển dụng theo ngành, tỉnh thành và xu hướng kỹ năng. Tự động ẩn hoặc cảnh báo khi cỡ mẫu lương không đủ ngưỡng thống kê (n < 5).',
    tier: 'VERIFIED' as const,
    href: '/dashboard',
  },
  {
    icon: Sparkles,
    title: 'Zero-Hallucination AI JD Analyzer',
    description:
      'Bóc tách yêu cầu công việc có cấu trúc, phân biệt rõ dữ liệu trích xuất trực tiếp (EXTRACTED kèm câu trích dẫn bằng chứng) và dữ liệu AI suy luận (INFERRED).',
    tier: 'ENRICHED' as const,
    href: '/jobs',
  },
  {
    icon: Target,
    title: 'Explainable Skill Gap & Matching (0–100)',
    description:
      'Đối chiếu hồ sơ năng lực (thang 1–5) với yêu cầu công việc theo công thức trọng số minh bạch. Tuyệt đối không tuyên bố điểm khớp là xác suất trúng tuyển.',
    tier: 'CLEANED' as const,
    href: '/skills/gap-analysis',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Minimalist Glassmorphic Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/brand-logo.jpg"
              alt="JOBINTEL AI Logo"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-2xs"
            />
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900">
                JOBINTEL AI
              </span>
              <span className="ml-2.5 hidden rounded-full border border-blue-200/80 bg-blue-50/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-blue-700 md:inline-block">
                Job Analysis &amp; Market Intelligence
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link href="/dashboard" className="hidden sm:inline-block">
              <Button variant="ghost" size="sm">
                Market Dashboard
              </Button>
            </Link>
            <Link href="/jobs" className="hidden sm:inline-block">
              <Button variant="ghost" size="sm">
                Job Explorer
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="sm" className="rounded-full">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button variant="primary" size="sm" className="rounded-full">
                Bắt đầu ngay
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section (Airy Modern Minimalist Editorial SaaS Design) */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white via-blue-50/35 to-[#F8FAFC] py-20 sm:py-28">
        {/* Soft Ambient Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/4 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-10 bottom-0 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="blue" className="px-3 py-1">
                  AI-Powered Labor Market Intelligence Platform
                </Badge>
                <Badge variant="emerald" className="px-3 py-1">
                  PostgreSQL 17 + Row Level Security
                </Badge>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.14]">
                Understand the market.
                <br />
                Discover your potential.
                <br />
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  Build your career.
                </span>
              </h1>

              <p className="max-w-2xl text-base text-slate-600 leading-relaxed">
                Nền tảng phân tích thị trường lao động ứng dụng AI dành cho ứng
                viên tìm việc, sinh viên mới tốt nghiệp, người chuyển ngành và
                phát triển sự nghiệp tại Việt Nam. Mọi thống kê đều truy xuất
                từ nguồn dữ liệu có kiểm chứng, minh bạch cỡ mẫu và giải thích
                được kết quả.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link href="/dashboard">
                  <Button variant="primary" size="lg" className="rounded-full px-7">
                    Khám phá Market Dashboard
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/jobs">
                  <Button
                    variant="outline"
                    size="lg"
                    className="rounded-full px-6"
                  >
                    <Briefcase aria-hidden="true" className="h-4 w-4 text-blue-600" />
                    Tra cứu Việc làm &amp; Phân tích JD
                  </Button>
                </Link>
              </div>
            </div>

            {/* Right Minimalist Glassmorphic Provenance Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-[0_20px_50px_-15px_rgba(37,99,235,0.1)] backdrop-blur-md sm:p-7">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      DATA PROVENANCE &amp; ARCHITECTURE
                    </p>
                    <h2 className="mt-1 text-base font-bold text-slate-900">
                      Tiêu chuẩn Minh bạch Dữ liệu
                    </h2>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-600/10">
                    <Database aria-hidden="true" className="h-5 w-5" />
                  </span>
                </div>

                <div className="mt-5 space-y-3.5 text-xs">
                  <div className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/75 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-50">
                    <div>
                      <p className="font-bold text-slate-900">
                        Phân tầng Nguồn Dữ liệu
                      </p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        Không bao giờ hiển thị dữ liệu mẫu như dữ liệu thực tế.
                      </p>
                    </div>
                    <DataTierBadge tier="VERIFIED" />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/75 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-50">
                    <div>
                      <p className="font-bold text-slate-900">
                        Bảo vệ Thống kê Lương (Salary Guardrail)
                      </p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        Không trộn Gross/Net, VND/USD. Ẩn Median khi mẫu n &lt; 5.
                      </p>
                    </div>
                    <Badge variant="emerald" className="font-mono text-[11px]">
                      Tabular-Nums
                    </Badge>
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/75 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-50">
                    <div>
                      <p className="font-bold text-slate-900">
                        Kiểm duyệt Hồ sơ CV 2 Bước
                      </p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        AI trích xuất CV vào vùng nháp để ứng viên xác nhận trước
                        khi lưu.
                      </p>
                    </div>
                    <Badge variant="blue" className="font-mono text-[11px]">
                      Review Staging
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-600">
              CORE INTELLIGENCE MODULES
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Kiến trúc Phân tích Thị trường &amp; Sự nghiệp
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Layers aria-hidden="true" className="h-4 w-4 text-blue-600" />
            <span>Modular Monolith • 20 PostgreSQL Tables • Strict Zod Schema</span>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {ARCHITECTURE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Card
                key={pillar.title}
                className="premium-card-lift flex flex-col justify-between"
              >
                <CardHeader>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-600/10">
                      <Icon aria-hidden="true" className="h-5 w-5" />
                    </div>
                    <DataTierBadge tier={pillar.tier} />
                  </div>
                  <CardTitle className="text-lg">{pillar.title}</CardTitle>
                  <CardDescription className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {pillar.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Link
                    href={pillar.href}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 transition-colors hover:text-blue-700"
                  >
                    Truy cập phân hệ
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Target Users Banner */}
        <div className="mt-14 rounded-2xl border border-slate-200/85 bg-white p-6 shadow-[0_1px_3px_0_rgba(15,23,42,0.03),0_4px_16px_-4px_rgba(15,23,42,0.04)] sm:p-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                role: '1. Fresh Graduates',
                desc: 'Sinh viên mới tốt nghiệp cần định hướng kỹ năng cốt lõi và chuẩn hóa CV.',
              },
              {
                role: '2. Job Seekers',
                desc: 'Ứng viên đang tìm việc cần bóc tách yêu cầu JD và so sánh cơ hội minh bạch.',
              },
              {
                role: '3. Career Switchers',
                desc: 'Người chuyển ngành cần xác định kỹ năng chuyển đổi được và kỹ năng thiếu hụt.',
              },
              {
                role: '4. Career Developers',
                desc: 'Người đang đi làm muốn nâng cao năng lực, thăng tiến và đối chiếu chuẩn lương.',
              },
            ].map((target) => (
              <div key={target.role} className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-emerald-600"
                  />
                  <span>{target.role}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {target.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 text-blue-600" />
            <span>JOBINTEL AI — Vietnam Labor Market Intelligence Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-slate-900">
              Market Overview
            </Link>
            <Link href="/jobs" className="hover:text-slate-900">
              Job Explorer
            </Link>
            <Link href="/skills/gap-analysis" className="hover:text-slate-900">
              Skill Gap Analysis
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
