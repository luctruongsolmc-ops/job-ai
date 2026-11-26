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
  Database,
  LogOut,
  LogIn,
  Menu,
  X,
  Activity,
  ShieldCheck,
  Bot,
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
    icon: Activity,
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

  const renderNavSection = (title: string, items: NavItem[]) => (
    <div className="mb-6">
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </p>
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isActive ? 'text-white' : 'text-slate-400'
                  )}
                />
                <span>{lang === 'en' ? item.labelEn : item.label}</span>
              </span>
              {item.badge && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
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
    <div className="flex h-full flex-col justify-between bg-slate-900 px-4 py-5 text-slate-100">
      <div>
        {/* Brand Header */}
        <Link
          href="/"
          className="mb-8 flex items-center gap-3 px-2 focus:outline-none"
        >
          <img
            src="/brand-logo.jpg"
            alt="JOBINTEL AI Logo"
            className="h-10 w-10 shrink-0 rounded-xl border border-slate-700 bg-white object-contain p-0.5 shadow-sm"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-white">
                JOBINTEL
              </span>
              <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-300">
                AI
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Job Analysis &amp; Intelligence
            </p>
          </div>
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

      {/* User Footer */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        {userEmail ? (
          <div className="flex items-center justify-between rounded-lg bg-slate-800/40 px-3 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <img
                src="/brand-logo.jpg"
                alt="Avatar"
                className="h-8 w-8 shrink-0 rounded-full border border-slate-600 bg-white object-contain p-0.5"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {userFullName || 'Ứng viên'}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {userEmail}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Đăng xuất"
              className="ml-2 rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            Đăng nhập / Đăng ký
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="app-shell-root min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-800 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-slate-400 hover:text-white"
              aria-label="Đóng menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="lg:pl-64">
        {/* Sticky Glassmorphic Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <Badge variant="blue">
                <Activity className="h-3.5 w-3.5" />
                Vietnam Market Scope
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {userEmail ? (
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand-logo.jpg"
                  alt="User Avatar"
                  className="h-8 w-8 rounded-full border border-slate-200 bg-white object-contain p-0.5 shadow-2xs"
                />
                <span className="hidden text-xs text-slate-600 md:inline-block">
                  Xin chào,{' '}
                  <strong className="font-semibold text-slate-900">
                    {userFullName || userEmail}
                  </strong>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login">
                  <Button variant="outline" size="sm">
                    Đăng nhập
                  </Button>
                </Link>
                <Link href="/register">
                  <Button variant="primary" size="sm">
                    Tạo tài khoản
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
        <FloatingCopilotWidget />
      </div>
    </div>
  );
}
