'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Clock,
  RefreshCw,
  Database,
  CheckCircle2,
  CalendarClock,
  HardDrive,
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

const VNW_INTERVAL_OPTIONS = [
  { value: 5, label: 'Mỗi 5 phút (Quy tắc mặc định)' },
  { value: 10, label: 'Mỗi 10 phút' },
  { value: 15, label: 'Mỗi 15 phút' },
  { value: 30, label: 'Mỗi 30 phút' },
  { value: 60, label: 'Mỗi 1 giờ' },
];

const FIRECRAWL_INTERVAL_OPTIONS = [
  { value: 60, label: 'Mỗi 1 giờ' },
  { value: 120, label: 'Mỗi 2 giờ' },
  { value: 180, label: 'Mỗi 3 giờ (Quy tắc mặc định)' },
  { value: 360, label: 'Mỗi 6 giờ' },
  { value: 720, label: 'Mỗi 12 giờ' },
];

export function AutoRefreshScheduleCard() {
  const [vnwIntervalMinutes, setVnwIntervalMinutes] = useState<number>(5);
  const [firecrawlIntervalMinutes, setFirecrawlIntervalMinutes] =
    useState<number>(180);
  const [autoEnabled, setAutoEnabled] = useState<boolean>(true);
  const [autoExpandStorage, setAutoExpandStorage] = useState<boolean>(true);
  const [capacityLimit, setCapacityLimit] = useState<number>(50000);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [vnwNextAt, setVnwNextAt] = useState<string | null>(null);
  const [fcNextAt, setFcNextAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs/realtime-sync');
      const json = await res.json();
      if (json.success && json.data) {
        setTotalJobs(Number(json.data.totalJobsInDatabase) || 0);
        if (json.data.schedule) {
          setVnwIntervalMinutes(
            Number(json.data.schedule.vnwIntervalMinutes) || 5
          );
          setFirecrawlIntervalMinutes(
            Number(json.data.schedule.firecrawlIntervalMinutes) || 180
          );
          setAutoEnabled(Boolean(json.data.schedule.autoRefreshEnabled));
          setAutoExpandStorage(json.data.schedule.autoExpandStorage !== false);
          setCapacityLimit(
            Number(json.data.schedule.currentCapacityLimit) || 50000
          );
          setVnwNextAt(json.data.schedule.vnwNextRefreshAt || null);
          setFcNextAt(json.data.schedule.firecrawlNextRefreshAt || null);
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
            vnwIntervalMinutes,
            firecrawlIntervalMinutes,
            autoRefreshEnabled: autoEnabled,
            autoExpandStorage,
          },
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(
          `Đã lưu quy tắc đồng bộ: VietnamWorks mỗi ${vnwIntervalMinutes} phút • TopCV/YBOX/JobsGO/Upzi mỗi ${Math.round(
            firecrawlIntervalMinutes / 60
          )} giờ • Tự động mở rộng kho lưu trữ: ${autoExpandStorage ? 'BẬT' : 'TẮT'}.`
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
          vietnamWorksPages: 2,
          onlyIfDue: false,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setStatusMsg(
          `Đồng bộ xong! Đã nạp thêm +${json.data.newJobsInserted ?? 0} tin mới (chặn ${json.data.duplicatesSkipped ?? 0} tin trùng). Tổng kho Cloud: ${(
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
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  };

  return (
    <Card className="border-blue-200/90">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-blue-600" />
            Quy tắc Tự động Cào Dữ liệu 2 Tầng &amp; Tự động Mở rộng Kho Lưu trữ
          </CardTitle>
          <Badge variant="emerald">
            <Database className="h-3 w-3" />
            {totalJobs.toLocaleString('vi-VN')} / {capacityLimit.toLocaleString('vi-VN')}+ tin (Auto-Expand)
          </Badge>
        </div>
        <CardDescription>
          • <strong>VietnamWorks API:</strong> Tự động kéo tin mới mỗi{' '}
          <strong>{vnwIntervalMinutes} phút</strong>. •{' '}
          <strong>TopCV, YBOX, JobsGO, Upzi (Firecrawl):</strong> Tự động cào tin
          mới mỗi <strong>{Math.round(firecrawlIntervalMinutes / 60)} giờ</strong>{' '}
          (tự lọc trùng). • <strong>Auto-Expand:</strong> Tự động mở rộng thêm
          +25.000 sức chứa mỗi khi dữ liệu đạt 85% ngưỡng hiện tại.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">Tổng tin bền vững</span>
            <p className="tabular-metric mt-1 text-lg font-bold text-slate-900">
              {totalJobs.toLocaleString('vi-VN')} tin
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">VietnamWorks kế tiếp</span>
            <p className="tabular-metric mt-1 text-sm font-semibold text-blue-700">
              {autoEnabled ? formatTime(vnwNextAt) : 'Đang tắt'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-slate-500">TopCV/YBOX/JobsGO/Upzi kế tiếp</span>
            <p className="tabular-metric mt-1 text-sm font-semibold text-emerald-700">
              {autoEnabled ? formatTime(fcNextAt) : 'Đang tắt'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="flex items-center gap-1 text-slate-500">
              <HardDrive className="h-3 w-3 text-blue-600" />
              Sức chứa Cloud hiện tại
            </span>
            <p className="tabular-metric mt-1 text-sm font-bold text-slate-900">
              {capacityLimit.toLocaleString('vi-VN')} tin (Auto +25k)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="min-w-[190px] flex-1 space-y-1.5">
            <label
              htmlFor="vnw-interval-select"
              className="flex items-center gap-1.5 font-semibold text-slate-700"
            >
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              VietnamWorks API
            </label>
            <select
              id="vnw-interval-select"
              value={vnwIntervalMinutes}
              onChange={(e) => setVnwIntervalMinutes(Number(e.target.value))}
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {VNW_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[210px] flex-1 space-y-1.5">
            <label
              htmlFor="fc-interval-select"
              className="flex items-center gap-1.5 font-semibold text-slate-700"
            >
              <Clock className="h-3.5 w-3.5 text-emerald-600" />
              TopCV, YBOX, JobsGO, Upzi
            </label>
            <select
              id="fc-interval-select"
              value={firecrawlIntervalMinutes}
              onChange={(e) =>
                setFirecrawlIntervalMinutes(Number(e.target.value))
              }
              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {FIRECRAWL_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={autoExpandStorage}
              onChange={(e) => setAutoExpandStorage(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Tự mở rộng DB
          </label>

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Bật tự động
          </label>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSaveSchedule}
            disabled={saving}
          >
            {saving ? 'Đang lưu...' : 'Lưu quy tắc'}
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
            {syncingNow ? 'Đang kéo tin mới...' : 'Đồng bộ ngay'}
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
