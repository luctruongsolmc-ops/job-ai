'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  UserPlus,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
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
import { RegisterSchema } from '@/lib/validation/auth';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setServerError(null);
    setSuccessMessage(null);

    const parsed = RegisterSchema.safeParse({
      fullName,
      email,
      targetRole,
      password,
      confirmPassword,
    });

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

      // Primary: Instant Registration via SECURITY DEFINER RPC (bypasses Supabase Free Tier 3-emails/hour SMTP rate limit)
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'register_user_instant',
        {
          p_email: parsed.data.email,
          p_password: parsed.data.password,
          p_full_name: parsed.data.fullName,
          p_target_role: parsed.data.targetRole || null,
        }
      );

      if (!rpcError && rpcResult && typeof rpcResult === 'object') {
        const resultObj = rpcResult as {
          success?: boolean;
          code?: string;
          message?: string;
        };

        if (resultObj.success) {
          const { error: signInErr } = await supabase.auth.signInWithPassword({
            email: parsed.data.email,
            password: parsed.data.password,
          });
          if (!signInErr) {
            router.push('/dashboard');
            router.refresh();
            return;
          }
          setSuccessMessage(
            'Tài khoản đã được khởi tạo thành công! Bạn có thể đăng nhập ngay bây giờ.'
          );
          return;
        }

        if (resultObj.code === 'EMAIL_ALREADY_REGISTERED') {
          // Try signing in directly if the user typed their existing password
          const { error: signInErr } = await supabase.auth.signInWithPassword({
            email: parsed.data.email,
            password: parsed.data.password,
          });
          if (!signInErr) {
            router.push('/dashboard');
            router.refresh();
            return;
          }
          setServerError(
            resultObj.message ||
              'Email này đã có tài khoản. Vui lòng chuyển sang trang Đăng nhập.'
          );
          return;
        }

        if (resultObj.message) {
          setServerError(resultObj.message);
          return;
        }
      }

      // Fallback: Standard Supabase Auth signUp if RPC is unavailable
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
            target_role: parsed.data.targetRole || null,
          },
        },
      });

      if (error) {
        setServerError(
          'Không thể khởi tạo tài khoản với thông tin đã cung cấp. Vui lòng kiểm tra lại định dạng email và mật khẩu.'
        );
        return;
      }

      if (data.session) {
        router.push('/dashboard');
        router.refresh();
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (!signInErr) {
          router.push('/dashboard');
          router.refresh();
          return;
        }
        setSuccessMessage(
          'Tài khoản đã được khởi tạo! Vui lòng đăng nhập ngay.'
        );
      }
    } catch (err) {
      setServerError(
        err instanceof Error
          ? `Lỗi kết nối tới máy chủ xác thực (${err.message}).`
          : 'Đã xảy ra lỗi không xác định khi đăng ký.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 sm:px-6">
      <Card className="w-full max-w-lg border-slate-200/90 p-1 shadow-[0_8px_30px_rgb(15,23,42,0.06)]">
        <CardHeader className="space-y-2.5 pb-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700">
              <UserPlus aria-hidden="true" className="h-3.5 w-3.5" />
              Khởi tạo Hồ sơ Nghề nghiệp
            </span>
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 transition-colors hover:text-slate-900"
            >
              Trang chủ
            </Link>
          </div>
          <CardTitle className="pt-1 text-2xl font-bold text-slate-900">
            Tạo tài khoản JOBINTEL AI
          </CardTitle>
          <CardDescription className="text-xs text-slate-600">
            Thiết lập hồ sơ cá nhân để đối chiếu năng lực với nhu cầu tuyển
            dụng thực tế tại Việt Nam.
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

          {successMessage && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">{successMessage}</p>
                <Link
                  href="/login"
                  className="mt-1 inline-block font-semibold text-blue-700 underline"
                >
                  Chuyển tới trang Đăng nhập
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="fullName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Họ và tên *
                </label>
                <Input
                  id="fullName"
                  placeholder="Nguyễn Văn A"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                {fieldErrors.fullName && (
                  <p className="text-xs font-medium text-red-600">
                    {fieldErrors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="targetRole"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Vị trí nghề nghiệp mục tiêu
                </label>
                <Input
                  id="targetRole"
                  placeholder="VD: Data Analyst, Backend Engineer"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700"
              >
                Địa chỉ Email *
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@company.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {fieldErrors.email && (
                <p className="text-xs font-medium text-red-600">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Mật khẩu (tối thiểu 8 ký tự) *
                </label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {fieldErrors.password && (
                  <p className="text-xs font-medium text-red-600">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirmPassword"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Xác nhận mật khẩu *
                </label>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                {fieldErrors.confirmPassword && (
                  <p className="text-xs font-medium text-red-600">
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-slate-100 p-3 text-[11px] text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Hồ sơ và CV của bạn được cách ly riêng tư qua Row Level
                Security. AI không bao giờ tự động cập nhật hồ sơ nếu chưa có
                xác nhận của bạn.
              </span>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={loading}
            >
              {loading ? 'Đang khởi tạo...' : 'Đăng ký tài khoản'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
            Đã có tài khoản?{' '}
            <Link
              href="/login"
              className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              Đăng nhập ngay
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
