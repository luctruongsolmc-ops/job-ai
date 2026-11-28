import {
  Database,
  ShieldCheck,
  KeyRound,
  FileCode2,
  CheckCircle2,
} from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getServerConfig } from '@/lib/config/env';
import {
  resolveRequestUserContext,
  isSuperAdminEmail,
} from '@/lib/security/auth-guard';
import { DataIngestionManager } from '@/components/ingestion/data-ingestion-manager';
import { PlatformConnectorHub } from '@/components/ingestion/platform-connector-hub';
import { UserPreferencesPanel } from '@/components/settings/user-preferences-panel';
import { AutoRefreshScheduleCard } from '@/components/settings/auto-refresh-schedule-card';

export const dynamic = 'force-dynamic';

const CORE_TABLES = [
  '1. auth.users (Supabase Auth)',
  '2. public.user_profiles',
  '3. public.companies',
  '4. public.job_sources',
  '5. public.job_postings',
  '6. public.industries',
  '7. public.job_categories',
  '8. public.skills',
  '9. public.skill_aliases',
  '10. public.job_skills',
  '11. public.resumes',
  '12. public.resume_skills',
  '13. public.user_skills',
  '14. public.job_analyses',
  '15. public.job_matches',
  '16. public.saved_jobs',
  '17. public.career_roadmaps',
  '18. public.roadmap_items',
  '19. public.data_import_batches',
  '20. public.job_posting_history',
];

export default async function SettingsPage() {
  const userCtx = await resolveRequestUserContext();
  const isAdmin = isSuperAdminEmail(userCtx.email);
  const config = getServerConfig();
  const hasAiKey = Boolean(config.geminiApiKey || config.openaiApiKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isAdmin
              ? 'Quản lý Dữ liệu Tuyển dụng, Bảo mật & Hệ thống (Admin Console)'
              : 'Cài đặt Giao diện, Ngôn ngữ & Tài khoản Cá nhân'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Quyền Quản trị viên (truongluc10012004@gmail.com): Quản lý toàn bộ Pipeline dữ liệu, kết nối cổng tuyển dụng, cấu hình Supabase, AI Engine và tùy chọn cá nhân.'
              : 'Tùy chỉnh nền giao diện, ngôn ngữ hiển thị và quản lý thông tin tài khoản của bạn.'}
          </p>
        </div>

        <Badge variant={isAdmin ? 'emerald' : 'blue'}>
          <ShieldCheck className="h-3.5 w-3.5" />
          {isAdmin
            ? 'ADMIN: truongluc10012004@gmail.com'
            : 'Chế độ Cài đặt Cá nhân (USER)'}
        </Badge>
      </div>

      {/* 3 Personal Functions available to ALL users: 1. Đổi nền, 2. Đổi ngôn ngữ, 3. Xem thông tin tài khoản & Đăng xuất */}
      <UserPreferencesPanel
        userEmail={userCtx.email}
        userFullName={userCtx.fullName}
        isAdmin={isAdmin}
      />

      {/* ADMIN-ONLY SYSTEM DATA MANAGEMENT CONSOLE (Exclusively visible to truongluc10012004@gmail.com) */}
      {isAdmin && (
        <div className="space-y-6 border-t border-slate-200 pt-6">
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-950">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Khu vực Quản trị Hệ thống &amp; Dữ liệu (Chỉ hiển thị cho tài
                khoản Admin: <code className="font-mono">{userCtx.email}</code>)
              </span>
            </div>
            <Badge variant="emerald">Full System Access</Badge>
          </div>

          {/* Persistent Supabase Cloud Storage & Scheduled Auto-Refresh Config */}
          <AutoRefreshScheduleCard />

          {/* Multi-Platform Recruitment Connector Hub (TopCV, VietnamWorks, YBOX, JobsGO, Upzi) */}
          <PlatformConnectorHub />

          {/* Phase 2: Job Data Engine & CSV Import Management */}
          <DataIngestionManager />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-blue-600" />
                    Kết nối Supabase &amp; PostgreSQL
                  </CardTitle>
                  <Badge variant="emerald">Configured</Badge>
                </div>
                <CardDescription>
                  Thông tin kết nối cơ sở dữ liệu và lưu trữ Private CV Bucket.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">Project ID</span>
                  <code className="font-mono font-semibold text-slate-900">
                    {config.supabaseProjectId}
                  </code>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">
                    Supabase URL
                  </span>
                  <code className="font-mono text-slate-800">
                    {config.NEXT_PUBLIC_SUPABASE_URL}
                  </code>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">
                    Private Storage Bucket
                  </span>
                  <code className="font-mono font-semibold text-blue-700">
                    {config.resumeBucketName} (Signed URLs Only)
                  </code>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">
                    Ngưỡng Cỡ mẫu Lương Tối thiểu
                  </span>
                  <code className="font-mono font-semibold text-slate-900">
                    n &gt;= {config.minSalarySampleSize} tin hợp lệ
                  </code>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-blue-600" />
                    Cấu hình AI Engine &amp; Structured Output
                  </CardTitle>
                  <Badge variant={hasAiKey ? 'emerald' : 'amber'}>
                    {hasAiKey
                      ? 'LLM API Key Ready'
                      : 'Deterministic Adapter Mode'}
                  </Badge>
                </div>
                <CardDescription>
                  Không hardcode API key. Quản lý model qua biến môi trường.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">
                    AI Provider
                  </span>
                  <code className="font-mono font-semibold uppercase text-slate-900">
                    {config.aiProvider}
                  </code>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="font-medium text-slate-600">
                    Configured Model
                  </span>
                  <code className="font-mono text-slate-800">
                    {config.aiModelName} (Prompt {config.aiPromptVersion})
                  </code>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-slate-600 leading-relaxed">
                  <p className="font-semibold text-slate-800">
                    Chế độ Bảo vệ khi thiếu LLM Key (Rule 8):
                  </p>
                  <p className="mt-1">
                    Khi biến <code className="font-mono">GEMINI_API_KEY</code>{' '}
                    hoặc <code className="font-mono">OPENAI_API_KEY</code> chưa
                    được điền trong <code className="font-mono">.env.local</code>
                    , hệ thống sử dụng bộ trích xuất bằng chứng có quy tắc
                    (Deterministic Evidence Adapter) và thông báo rõ trạng thái
                    cho người dùng.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 20 Tables Schema Verification Matrix */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-emerald-600" />
                  Kiến trúc 20 Bảng PostgreSQL &amp; Row Level Security
                </CardTitle>
                <Badge variant="blue">supabase/migrations/0001..0005</Badge>
              </div>
              <CardDescription>
                Toàn bộ 20 bảng cốt lõi đều sử dụng UUID Primary Key, Foreign
                Keys, Indexes và chính sách RLS tách biệt dữ liệu
                Public/Private.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {CORE_TABLES.map((table) => (
                  <div
                    key={table}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate font-mono text-[11px]">
                      {table}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Các file SQL Migration được lưu tại{' '}
                  <code className="font-mono font-semibold">
                    supabase/migrations/0001_extensions_and_functions.sql
                  </code>{' '}
                  đến{' '}
                  <code className="font-mono font-semibold">
                    0005_rls_and_storage_policies.sql
                  </code>
                  .
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
