'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  BarChart3,
  ArrowRight,
  AlertCircle,
  Lock,
  Mail,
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
import { LoginSchema } from '@/lib/validation/auth';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { sanitizeInternalRedirectPath } from '@/lib/security/rate-limiter';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // SEC-08: Prevent Open Redirect attacks via external redirectTo query parameter
  const redirectTo = sanitizeInternalRedirectPath(
    searchParams.get('redirectTo'),
    '/dashboard'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleForgotPassword() {
    setFieldErrors({});
    setServerError(null);
    setResetMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setFieldErrors({
        email: 'Vui lòng nhập địa chỉ email để nhận liên kết đặt lại mật khẩu.',
      });
      return;
    }
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.resetPasswordForEmail(email.trim());
    } catch {
      // Do not disclose whether the email exists (Anti-Enumeration)
    }
    setResetMessage(
      'Nếu địa chỉ email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi tới hộp thư của bạn.'
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setServerError(null);

    const parsed = LoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errors[key]) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        // SEC-08: Generic authentication error message to prevent User Enumeration
        setServerError(
          'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại thông tin đăng nhập.'
        );
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setServerError(
        err instanceof Error
          ? `Lỗi kết nối tới máy chủ xác thực (${err.message}). Vui lòng kiểm tra kết nối mạng.`
          : 'Đã xảy ra lỗi không xác định khi đăng nhập.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-slate-200/90 p-1 shadow-[0_8px_30px_rgb(15,23,42,0.06)]">
      <CardHeader className="space-y-2.5 pb-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/90 px-3 py-1 text-xs font-semibold text-blue-700">
            <Lock aria-hidden="true" className="h-3.5 w-3.5" />
            Xác thực Bảo mật RLS
          </span>
          <Link
            href="/"
            className="text-xs font-semibold text-slate-500 transition-colors hover:text-slate-900"
          >
            Trang chủ
          </Link>
        </div>
        <CardTitle className="pt-1 text-2xl font-bold text-slate-900">
          Đăng nhập vào JOBINTEL AI
        </CardTitle>
        <CardDescription className="text-xs text-slate-600">
          Truy cập hồ sơ nghề nghiệp, phân tích JD và báo cáo khoảng cách kỹ
          năng cá nhân hóa.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {serverError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-xs font-semibold text-slate-700"
            >
              Địa chỉ Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@company.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
              />
            </div>
            {fieldErrors.email && (
              <p className="text-xs font-medium text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700"
              >
                Mật khẩu
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Quên mật khẩu?
              </button>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {fieldErrors.password && (
              <p className="text-xs font-medium text-red-600">
                {fieldErrors.password}
              </p>
            )}
            {resetMessage && (
              <p className="rounded-md bg-emerald-50 p-2 text-xs font-medium text-emerald-800">
                {resetMessage}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={loading}
          >
            {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          Chưa có tài khoản JOBINTEL AI?{' '}
          <Link
            href="/register"
            className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            Đăng ký tài khoản mới
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Market Intelligence Panel */}
      <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white lg:col-span-5 lg:flex">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/brand-logo.jpg"
            alt="JOBINTEL AI Logo"
            className="h-10 w-10 rounded-xl border border-slate-700 bg-white object-contain p-0.5"
          />
          <span className="text-lg font-bold tracking-tight">JOBINTEL AI</span>
        </Link>

        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
            <BarChart3 className="h-3.5 w-3.5" />
            AI-Powered Labor Market Intelligence
          </div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Understand the market.
            <br />
            Discover your potential.
            <br />
            <span className="text-blue-400">Build your career.</span>
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Phân tích nhu cầu tuyển dụng thực tế tại Việt Nam, bóc tách JD không
            ảo giác và lượng hóa khoảng cách kỹ năng trên thang điểm minh bạch
            0–100.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-800/50 p-4 text-xs text-slate-300">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
          <span>
            CV và hồ sơ cá nhân được bảo vệ bằng Supabase Row Level Security
            (RLS) và Private Storage Signed URLs.
          </span>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:col-span-7">
        <Suspense fallback={<div className="text-sm text-slate-500">Đang tải biểu mẫu...</div>}>
          <LoginFormContent />
        </Suspense>
      </div>
    </div>
  );
}
