'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Clock,
  RefreshCw,
  Database,
  CheckCircle2,
  CalendarClock,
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

const INTERVAL_OPTIONS = [
  { value: 15, label: 'Mỗi 15 phút' },
  { value: 30, label: 'Mỗi 30 phút (Khuyên dùng)' },
  { value: 60, label: 'Mỗi 1 giờ' },
  { value: 180, label: 'Mỗi 3 giờ' },
  { value: 360, label: 'Mỗi 6 giờ' },
  { value: 720, label: 'Mỗi 12 giờ' },
  { value: 1440, label: 'Mỗi 24 giờ (Hàng ngày)' },
];

export function AutoRefreshScheduleCard() {
  const [intervalMinutes, setIntervalMinutes] = useState<number>(30);
  const [autoEnabled, setAutoEnabled] = useState<boolean>(true);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [nextRefreshAt, setNextRefreshAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs/realtime-sync');
      const json = await res.json();
      if (json.success && json.data) {
        setTotalJobs(Number(json.data.totalJobsInDatabase) || 0);
        setLastSyncedAt(json.data.lastUpdatedAt || null);
        if (json.data.schedule) {
          setIntervalMinutes(
            Number(json.data.schedule.refreshIntervalMinutes) || 30
          );
          setAutoEnabled(Boolean(json.data.schedule.autoRefreshEnabled));
          setNextRefreshAt(json.data.schedule.nextRefreshAt || null);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  async function handleSaveSchedule() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/jobs/realtime-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updateSchedule: {
            refreshIntervalMinutes: intervalMinutes,
            autoRefreshEnabled: autoEnabled,
          },
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(
          `Đã lưu cấu hình: Tự động cập nhật tin mới ${
            autoEnabled ? `mỗi ${intervalMinutes} phút` : 'đang TẮT'
          } vào Supabase Cloud.`
        );
        await loadSchedule();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setSyncingNow(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/jobs/realtime-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vietnamWorksPages: 4,
          onlyIfDue: false,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setStatusMsg(
          `Đồng bộ xong! Đã nạp thêm +${json.data.newJobsInserted ?? 0} tin mới (bỏ qua ${json.data.duplicatesSkipped ?? 0} tin trùng). Tổng kho Cloud: ${(
            json.data.totalJobsInDatabase ?? totalJobs
          ).toLocaleString('vi-VN')} việc làm.`
        );
        await loadSchedule();
      }
    } finally {
      setSyncingNow(false);
    }
  }

  const formatTime = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('vi-VN');
  };

  return (
    <Card className="border-blue-200/90">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-blue-600" />
            Lưu trữ Vĩnh viễn Supabase Cloud &amp; Lịch Tự động Cập nhật Tin mới
          </CardTitle>
          <Badge variant="emerald">
            <Database className="h-3 w-3" />
            {totalJobs.toLocaleString('vi-VN')} tin đã lưu bền vững trên Cloud
          </Badge>
        </div>
        <CardDescription>
          Toàn bộ dữ liệu sau khi kéo từ API / Crawl đều được lưu vĩnh viễn vào
          PostgreSQL Cloud (<code>public.market_jobs_store</code>) — không bao
          giờ reset về 0 khi mở lại web hay đổi tài khoản. Hệ thống tự động kéo
          thêm tin mới (chống trùng lặp) theo chu kỳ cài đặt dưới đây.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">Tổng tin tuyển dụng bền vững</span>
            <p className="tabular-metric mt-1 text-lg font-bold text-slate-900">
              {totalJobs.toLocaleString('vi-VN')} tin
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">Lần cập nhật gần nhất</span>
            <p className="tabular-metric mt-1 text-sm font-semibold text-slate-900">
              {formatTime(lastSyncedAt)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">Lần tự refresh kế tiếp</span>
            <p className="tabular-metric mt-1 text-sm font-semibold text-blue-700">
              {autoEnabled ? formatTime(nextRefreshAt) : 'Đang tắt tự động'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <label
              htmlFor="refresh-interval-select"
              className="flex items-center gap-1.5 font-semibold text-slate-700"
            >
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Chu kỳ tự động kéo &amp; cập nhật tin mới
            </label>
            <select
              id="refresh-interval-select"
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Bật tự động refresh
          </label>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSaveSchedule}
            disabled={saving}
          >
            {saving ? 'Đang lưu...' : 'Lưu chu kỳ'}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSyncNow}
            disabled={syncingNow}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`}
            />
            {syncingNow ? 'Đang kéo tin mới...' : 'Cập nhật tin mới ngay'}
          </Button>
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{statusMsg}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
