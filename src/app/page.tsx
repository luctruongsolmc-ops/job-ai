import Link from 'next/link';
import {
  BarChart3,
  Briefcase,
  Target,
  ShieldCheck,
  Database,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Layers,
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Sticky Glassmorphic Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/brand-logo.jpg"
              alt="JOBINTEL AI Logo"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-2xs"
            />
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                JOBINTEL AI
              </span>
              <span className="ml-2 hidden rounded bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700 sm:inline-block">
                Job Analysis &amp; Market Intelligence
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                Market Dashboard
              </Button>
            </Link>
            <Link href="/jobs">
              <Button variant="ghost" size="sm">
                Job Explorer
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button variant="primary" size="sm">
                Bắt đầu ngay
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section (Premium Data Intelligence Architecture) */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-slate-900 py-16 text-white sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="blue" className="bg-blue-500/20 text-blue-200 border-blue-400/30">
                  AI-Powered Labor Market Intelligence Platform
                </Badge>
                <Badge variant="emerald" className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30">
                  PostgreSQL 17 + Row Level Security
                </Badge>
              </div>

              <h1 className="text-3xl font-bold tracking-tight sm:text-5xl sm:leading-[1.12]">
                Understand the market.
                <br />
                Discover your potential.
                <br />
                <span className="text-blue-400">Build your career.</span>
              </h1>

              <p className="max-w-2xl text-base text-slate-300 leading-relaxed">
                Nền tảng phân tích thị trường lao động ứng dụng AI dành cho ứng
                viên tìm việc, sinh viên mới tốt nghiệp, người chuyển ngành và
                phát triển sự nghiệp tại Việt Nam. Mọi thống kê đều truy xuất
                từ nguồn dữ liệu có kiểm chứng, minh bạch cỡ mẫu và giải thích
                được kết quả.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link href="/dashboard">
                  <Button variant="primary" size="lg">
                    Khám phá Market Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/jobs">
                  <Button
                    variant="outline"
                    size="lg"
                    className="border-slate-700 bg-slate-800/80 text-white hover:bg-slate-800"
                  >
                    <Briefcase className="h-4 w-4" />
                    Tra cứu Việc làm & Phân tích JD
                  </Button>
                </Link>
              </div>
            </div>

            {/* Right Telemetry & Provenance Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-blue-400">
                      DATA PROVENANCE & ARCHITECTURE
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-white">
                      Tiêu chuẩn Minh bạch Dữ liệu
                    </h2>
                  </div>
                  <Database className="h-5 w-5 text-blue-400" />
                </div>

                <div className="mt-4 space-y-3.5 text-xs">
                  <div className="flex items-start justify-between rounded-lg border border-slate-800/90 bg-slate-900/70 p-3">
                    <div>
                      <p className="font-semibold text-slate-200">
                        Phân tầng Nguồn Dữ liệu
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        Không bao giờ hiển thị dữ liệu mẫu như dữ liệu thực tế.
                      </p>
                    </div>
                    <DataTierBadge tier="VERIFIED" />
                  </div>

                  <div className="flex items-start justify-between rounded-lg border border-slate-800/90 bg-slate-900/70 p-3">
                    <div>
                      <p className="font-semibold text-slate-200">
                        Bảo vệ Thống kê Lương (Salary Guardrail)
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        Không trộn Gross/Net, VND/USD. Ẩn Median khi mẫu n &lt; 5.
                      </p>
                    </div>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                      Tabular-Nums
                    </span>
                  </div>

                  <div className="flex items-start justify-between rounded-lg border border-slate-800/90 bg-slate-900/70 p-3">
                    <div>
                      <p className="font-semibold text-slate-200">
                        Kiểm duyệt Hồ sơ CV 2 Bước
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        AI trích xuất CV vào vùng nháp để ứng viên xác nhận trước
                        khi lưu.
                      </p>
                    </div>
                    <span className="rounded bg-blue-500/20 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                      Review Staging
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-600">
              CORE INTELLIGENCE MODULES
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Kiến trúc Phân tích Thị trường & Sự nghiệp
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Layers className="h-4 w-4 text-blue-600" />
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
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <DataTierBadge tier={pillar.tier} />
                  </div>
                  <CardTitle>{pillar.title}</CardTitle>
                  <CardDescription className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {pillar.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Link
                    href={pillar.href}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Truy cập phân hệ
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Target Users Banner */}
        <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="grid gap-6 lg:grid-cols-4">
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
              <div key={target.role} className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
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
    </div>
  );
}
