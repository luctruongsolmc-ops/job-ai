'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Briefcase,
  UserCheck,
  Target,
  BookmarkCheck,
  Settings,
  LogOut,
  LogIn,
  Menu,
  X,
  Activity,
  Search,
  Bell,
  Sparkles,
  ChevronsLeft,
  ChevronsRight,
  Compass,
} from 'lucide-react';
import { cn } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { FloatingCopilotWidget } from '@/components/copilot/floating-copilot-widget';

interface NavItem {
  label: string;
  labelEn: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const MARKET_NAV_ITEMS: NavItem[] = [
  {
    label: 'Tổng quan thị trường',
    labelEn: 'Market Overview',
    href: '/dashboard',
    icon: BarChart3,
  },
  {
    label: 'Khám phá việc làm',
    labelEn: 'Job Explorer',
    href: '/jobs',
    icon: Briefcase,
  },
];

const CAREER_NAV_ITEMS: NavItem[] = [
  {
    label: 'Hồ sơ & CV năng lực',
    labelEn: 'Career Profile & CV',
    href: '/career/profile',
    icon: UserCheck,
  },
  {
    label: 'Phân tích khoảng cách kỹ năng',
    labelEn: 'Skill Gap & Matching',
    href: '/skills/gap-analysis',
    icon: Target,
  },
  {
    label: 'Việc làm đã lưu',
    labelEn: 'Saved Jobs',
    href: '/saved-jobs',
    icon: BookmarkCheck,
  },
  {
    label: 'Lộ trình sự nghiệp',
    labelEn: 'Career Roadmap',
    href: '/roadmap',
    icon: Compass,
  },
];

const SYSTEM_NAV_ITEMS: NavItem[] = [
  {
    label: 'Quản lý dữ liệu & Hệ thống',
    labelEn: 'System & Preferences',
    href: '/settings',
    icon: Settings,
  },
];

export function AppShell({
  children,
  userEmail,
  userFullName,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
  userFullName?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [lang, setLang] = useState<'vi' | 'en'>('vi');

  // Client-side Anti-Clickjacking Frame-Busting Guard + Theme & Language Sync
  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.top && window.top !== window.self) {
      try {
        window.top.location.href = window.self.location.href;
      } catch {
        document.documentElement.style.display = 'none';
      }
    }

    function syncPreferences() {
      try {
        const savedTheme = localStorage.getItem('jobintel_theme');
        if (
          savedTheme === 'light' ||
          savedTheme === 'dark' ||
          savedTheme === 'ocean'
        ) {
          document.documentElement.setAttribute('data-theme', savedTheme);
        }
        const savedLang = localStorage.getItem('jobintel_lang');
        if (savedLang === 'vi' || savedLang === 'en') {
          setLang(savedLang);
          document.documentElement.setAttribute('lang', savedLang);
        }
      } catch {
        // ignore
      }
    }

    syncPreferences();
    window.addEventListener('jobintel-prefs-changed', syncPreferences);
    return () => {
      window.removeEventListener('jobintel-prefs-changed', syncPreferences);
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function handleQuickSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = quickSearchQuery.trim();
    if (!q) {
      router.push('/jobs');
      return;
    }
    router.push(`/jobs?q=${encodeURIComponent(q)}`);
  }

  const renderNavSection = (title: string, items: NavItem[]) => (
    <div className="mb-6">
      {!sidebarCollapsed && (
        <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {title}
        </p>
      )}
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const labelText = lang === 'en' ? item.labelEn : item.label;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              title={sidebarCollapsed ? labelText : undefined}
              className={cn(
                'group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] transition-all duration-150',
                isActive
                  ? 'bg-blue-50/90 font-bold text-blue-700 ring-1 ring-blue-600/15 shadow-[0_1px_2px_rgba(37,99,235,0.06)]'
                  : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-600"
                />
              )}
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    isActive
                      ? 'text-blue-600'
                      : 'text-slate-400 group-hover:text-slate-700'
                  )}
                />
                {!sidebarCollapsed && <span className="truncate">{labelText}</span>}
              </span>
              {!sidebarCollapsed && item.badge && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );

  const sidebarContent = (
    <div className="acru-sidebar-surface flex h-full flex-col justify-between bg-white px-4 py-5 text-slate-800">
      <div>
        {/* Brand Header */}
        <Link
          href="/"
          className="mb-7 flex items-center gap-3 px-2 focus:outline-none"
        >
          <img
            src="/brand-logo.jpg"
            alt="JOBINTEL AI Logo"
            className="h-10 w-10 shrink-0 rounded-xl border border-slate-200/90 bg-white object-contain p-0.5 shadow-2xs"
          />
          {!sidebarCollapsed && (
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  JOBINTEL
                </span>
                <span className="rounded-md bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  AI
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-400">
                Labor Market Intelligence
              </p>
            </div>
          )}
        </Link>

        {renderNavSection(
          lang === 'en' ? 'Market Intelligence' : 'Phân tích Thị trường',
          MARKET_NAV_ITEMS
        )}
        {renderNavSection(
          lang === 'en' ? 'Career Development' : 'Phát triển Sự nghiệp',
          CAREER_NAV_ITEMS
        )}
        {renderNavSection(
          lang === 'en' ? 'System & Settings' : 'Hệ thống & Dữ liệu',
          SYSTEM_NAV_ITEMS
        )}
      </div>

      {/* Bottom Quick Insight Callout + Collapse Sidebar */}
      <div className="space-y-3 pt-3">
        {!sidebarCollapsed && (
          <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-br from-blue-50/90 via-indigo-50/40 to-white p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-2xs">
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
              <span className="rounded-full border border-blue-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700">
                AI Matching
              </span>
            </div>
            <p className="text-xs font-bold text-slate-900">
              {lang === 'en'
                ? 'Skill Gap & CV Matching'
                : 'Đối chiếu CV & Khoảng cách Kỹ năng'}
            </p>
            <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
              {lang === 'en'
                ? 'Paste any job link for 0-100 compatibility scoring.'
                : 'Gắn link tuyển dụng bất kỳ để chấm điểm tương thích 0–100.'}
            </p>
            <Link
              href="/skills/gap-analysis"
              className="mt-3 flex w-full items-center justify-center rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-blue-700"
            >
              {lang === 'en' ? 'Analyze Now' : 'Phân tích ngay'}
            </Link>
          </div>
        )}

        {/* User Footer / Collapse Button */}
        <div className="flex items-center justify-between border-t border-slate-200/80 pt-3">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
            title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {sidebarCollapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronsLeft className="h-3.5 w-3.5" />
                <span>
                  {lang === 'en' ? 'Collapse sidebar' : 'Thu gọn thanh bên'}
                </span>
              </>
            )}
          </button>

          {userEmail && !sidebarCollapsed && (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title={lang === 'en' ? 'Sign Out' : 'Đăng xuất'}
              className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-shell-root min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Desktop Fixed Minimalist Light Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200/85 bg-white transition-all duration-200 lg:block',
          sidebarCollapsed ? 'w-20' : 'w-64'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Đóng menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          'transition-all duration-200',
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        )}
      >
        {/* Minimalist Glassmorphic Floating Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)] backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Quick Search Bar */}
            <form
              onSubmit={handleQuickSearchSubmit}
              className="relative hidden w-full max-w-md sm:block"
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400"
              />
              <input
                type="text"
                value={quickSearchQuery}
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Quick search jobs, companies, skills...'
                    : 'Tìm nhanh việc làm, doanh nghiệp, kỹ năng...'
                }
                className="h-9 w-full rounded-full border border-slate-200/90 bg-slate-50/90 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-blue-600/15"
              />
            </form>

            <div className="hidden items-center gap-2 md:flex">
              <Badge variant="blue">
                <Activity aria-hidden="true" className="h-3 w-3" />
                Vietnam Market Scope
              </Badge>
            </div>
          </div>

          {/* Right Action Pills & User Identity Card */}
          <div className="flex items-center gap-2.5">
            <Link
              href="/jobs"
              title={lang === 'en' ? 'Explore live jobs' : 'Khám phá việc làm mới'}
              aria-label={lang === 'en' ? 'Explore live jobs' : 'Khám phá việc làm mới'}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 sm:flex"
            >
              <Bell aria-hidden="true" className="h-4 w-4" />
            </Link>

            <Link
              href="/settings"
              title={lang === 'en' ? 'Settings' : 'Cài đặt'}
              aria-label={lang === 'en' ? 'Settings' : 'Cài đặt'}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 sm:flex"
            >
              <Settings aria-hidden="true" className="h-4 w-4" />
            </Link>

            {userEmail ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/career/profile"
                  className="flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white py-1 pl-1.5 pr-3.5 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50/60"
                >
                  <img
                    src="/brand-logo.jpg"
                    alt="User Avatar"
                    className="h-7 w-7 rounded-full border border-slate-200 bg-white object-contain p-0.5"
                  />
                  <div className="hidden text-left leading-tight md:block">
                    <p className="max-w-[140px] truncate text-xs font-bold text-slate-900">
                      {userFullName || userEmail.split('@')[0]}
                    </p>
                    <p className="max-w-[140px] truncate text-[10px] text-slate-500">
                      {userEmail}
                    </p>
                  </div>
                </Link>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="rounded-full"
                >
                  <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {lang === 'en' ? 'Sign out' : 'Đăng xuất'}
                  </span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login">
                  <Button variant="outline" size="sm" className="rounded-full">
                    <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
                    {lang === 'en' ? 'Sign In' : 'Đăng nhập'}
                  </Button>
                </Link>
                <Link href="/register">
                  <Button variant="primary" size="sm" className="rounded-full">
                    {lang === 'en' ? 'Create Account' : 'Tạo tài khoản'}
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
        <FloatingCopilotWidget />
      </div>
    </div>
  );
}
