'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Palette,
  Languages,
  UserCheck,
  LogOut,
  Sun,
  Moon,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  User,
  ExternalLink,
} from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export type AppThemeMode = 'light' | 'dark' | 'ocean';
export type AppLanguageMode = 'vi' | 'en';

export const THEME_STORAGE_KEY = 'jobintel_theme';
export const LANG_STORAGE_KEY = 'jobintel_lang';
export const PREFS_CHANGE_EVENT = 'jobintel-prefs-changed';

export function applyThemeToDocument(theme: AppThemeMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
}

export function applyLangToDocument(lang: AppLanguageMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('lang', lang);
}

interface UserPreferencesPanelProps {
  userEmail: string | null;
  userFullName: string | null;
  isAdmin: boolean;
}

export function UserPreferencesPanel({
  userEmail,
  userFullName,
  isAdmin,
}: UserPreferencesPanelProps) {
  const router = useRouter();
  const [theme, setTheme] = useState<AppThemeMode>('light');
  const [lang, setLang] = useState<AppLanguageMode>('vi');
  const [signingOut, setSigningOut] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(
        THEME_STORAGE_KEY
      ) as AppThemeMode | null;
      const savedLang = localStorage.getItem(
        LANG_STORAGE_KEY
      ) as AppLanguageMode | null;

      if (
        savedTheme === 'light' ||
        savedTheme === 'dark' ||
        savedTheme === 'ocean'
      ) {
        setTheme(savedTheme);
        applyThemeToDocument(savedTheme);
      }
      if (savedLang === 'vi' || savedLang === 'en') {
        setLang(savedLang);
        applyLangToDocument(savedLang);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, []);

  function showNotification(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  }

  function handleSelectTheme(nextTheme: AppThemeMode) {
    setTheme(nextTheme);
    applyThemeToDocument(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      window.dispatchEvent(
        new CustomEvent(PREFS_CHANGE_EVENT, {
          detail: { theme: nextTheme, lang },
        })
      );
    } catch {
      // ignore
    }
    const labelMap: Record<AppThemeMode, string> = {
      light:
        lang === 'en'
          ? 'Switched to Standard Light theme'
          : 'Đã chuyển sang Nền Sáng Tiêu chuẩn (Light Mode)',
      dark:
        lang === 'en'
          ? 'Switched to Deep Dark theme'
          : 'Đã chuyển sang Nền Tối Chuyên sâu (Dark Mode)',
      ocean:
        lang === 'en'
          ? 'Switched to Eye-Care Soft Blue theme'
          : 'Đã chuyển sang Nền Xanh Dịu mắt (Eye-Care Mode)',
    };
    showNotification(labelMap[nextTheme]);
  }

  function handleSelectLang(nextLang: AppLanguageMode) {
    setLang(nextLang);
    applyLangToDocument(nextLang);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      window.dispatchEvent(
        new CustomEvent(PREFS_CHANGE_EVENT, {
          detail: { theme, lang: nextLang },
        })
      );
    } catch {
      // ignore
    }
    showNotification(
      nextLang === 'en'
        ? 'Display language updated to English (EN)'
        : 'Đã chuyển ngôn ngữ hiển thị sang Tiếng Việt (VI)'
    );
  }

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

  const isEn = lang === 'en';

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 shadow-2xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* 1. ĐỔI NỀN GIAO DIỆN (THEME / BACKGROUND SWITCHER) */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-blue-600" />
                {isEn ? '1. Theme & Background' : '1. Đổi nền giao diện'}
              </CardTitle>
              <Badge variant="blue">
                {theme === 'light'
                  ? isEn
                    ? 'Light'
                    : 'Sáng'
                  : theme === 'dark'
                    ? isEn
                      ? 'Dark'
                      : 'Tối'
                    : isEn
                      ? 'Eye-Care'
                      : 'Dịu mắt'}
              </Badge>
            </div>
            <CardDescription>
              {isEn
                ? 'Customize background and surface tone across the workspace.'
                : 'Tùy chỉnh màu nền hiển thị cho toàn bộ không gian làm việc.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                theme === 'light'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-amber-500">
                  <Sun className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {isEn ? 'Standard Light' : 'Nền Sáng Tiêu chuẩn'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {isEn
                      ? 'Clean high-contrast slate background'
                      : 'Giao diện sáng rõ, độ tương phản cao'}
                  </p>
                </div>
              </div>
              {theme === 'light' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                theme === 'dark'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-blue-400">
                  <Moon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {isEn ? 'Deep Dark Mode' : 'Nền Tối Chuyên sâu'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {isEn
                      ? 'Low-glare dark slate for night work'
                      : 'Giảm ánh sáng xanh khi làm việc ban đêm'}
                  </p>
                </div>
              </div>
              {theme === 'dark' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTheme('ocean')}
              className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                theme === 'ocean'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200 bg-sky-100/80 text-sky-700">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {isEn ? 'Eye-Care Soft Blue' : 'Nền Xanh Dịu mắt'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {isEn
                      ? 'Soft pastel blue tint for long reading'
                      : 'Tông xanh pastel dịu mắt khi đọc báo cáo dài'}
                  </p>
                </div>
              </div>
              {theme === 'ocean' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              )}
            </button>
          </CardContent>
        </Card>

        {/* 2. ĐỔI NGÔN NGỮ HIỂN THỊ (LANGUAGE SWITCHER) */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-blue-600" />
                {isEn ? '2. Display Language' : '2. Đổi ngôn ngữ'}
              </CardTitle>
              <Badge variant="emerald">
                {lang === 'vi' ? 'Tiếng Việt (VI)' : 'English (EN)'}
              </Badge>
            </div>
            <CardDescription>
              {isEn
                ? 'Choose your preferred interface language for navigation and settings.'
                : 'Lựa chọn ngôn ngữ hiển thị cho thanh điều hướng và giao diện.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <button
              type="button"
              onClick={() => handleSelectLang('vi')}
              className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-all ${
                lang === 'vi'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 font-mono text-xs font-bold text-red-700">
                  VN
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Tiếng Việt (Vietnamese)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Ngôn ngữ mặc định tối ưu cho thị trường Việt Nam
                  </p>
                </div>
              </div>
              {lang === 'vi' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectLang('en')}
              className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-all ${
                lang === 'en'
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 font-mono text-xs font-bold text-blue-700">
                  EN
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    English (International)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Bilingual career analytics &amp; navigation labels
                  </p>
                </div>
              </div>
              {lang === 'en' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
              )}
            </button>

            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-[11px] text-slate-600">
              {isEn
                ? 'Language preference is saved automatically to your browser and synced with the navigation sidebar.'
                : 'Tùy chọn ngôn ngữ được lưu tự động và đồng bộ ngay lập tức với thanh điều hướng bên trái.'}
            </div>
          </CardContent>
        </Card>

        {/* 3. XEM THÔNG TIN TÀI KHOẢN & ĐĂNG XUẤT (ACCOUNT INFO & SIGN OUT) */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-blue-600" />
                {isEn
                  ? '3. Account & Sign Out'
                  : '3. Thông tin tài khoản & Đăng xuất'}
              </CardTitle>
              <Badge variant={isAdmin ? 'emerald' : 'default'}>
                {isAdmin ? 'ADMIN' : 'USER'}
              </Badge>
            </div>
            <CardDescription>
              {isEn
                ? 'View your authenticated identity, permission role, and session controls.'
                : 'Thông tin định danh tài khoản hiện tại, phân quyền và quản lý phiên đăng nhập.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <img
                src="/brand-logo.jpg"
                alt="User Avatar"
                className="h-11 w-11 shrink-0 rounded-full border border-slate-300 bg-white object-contain p-0.5 shadow-2xs"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">
                  {userFullName ||
                    (userEmail
                      ? userEmail.split('@')[0]
                      : isEn
                        ? 'Guest User'
                        : 'Người dùng')}
                </p>
                <p className="truncate font-mono text-xs text-slate-600">
                  {userEmail ||
                    (isEn ? 'Not signed in' : 'Chưa đăng nhập tài khoản')}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">
                  {isEn ? 'Access Role' : 'Vai trò hệ thống'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  {isAdmin ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {isEn
                        ? 'System Administrator (ADMIN)'
                        : 'Quản trị viên Hệ thống (ADMIN)'}
                    </>
                  ) : (
                    <>
                      <User className="h-3.5 w-3.5 text-blue-600" />
                      {isEn ? 'Standard Member (USER)' : 'Thành viên (USER)'}
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">
                  {isEn ? 'Career Profile' : 'Hồ sơ Năng lực & CV'}
                </span>
                <Link
                  href="/career/profile"
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  <span>{isEn ? 'Manage CV' : 'Cập nhật hồ sơ'}</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            {userEmail ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleSignOut}
                disabled={signingOut}
                className="w-full justify-center border-red-200 bg-red-50/60 text-red-700 hover:bg-red-100 hover:text-red-800"
              >
                <LogOut className="h-4 w-4" />
                <span>
                  {signingOut
                    ? isEn
                      ? 'Signing out...'
                      : 'Đang đăng xuất...'
                    : isEn
                      ? 'Sign Out of Account'
                      : 'Đăng xuất tài khoản'}
                </span>
              </Button>
            ) : (
              <Link href="/login" className="block">
                <Button type="button" variant="primary" className="w-full">
                  {isEn ? 'Sign In to Account' : 'Đăng nhập tài khoản'}
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
