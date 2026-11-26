'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  BookmarkCheck,
  Building2,
  MapPin,
  Banknote,
  Trash2,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DataTierBadge } from '@/components/shared/data-tier-badge';
import { EmptyState } from '@/components/shared/feedback-states';
import {
  formatSalaryRange,
  formatRelativeDateVi,
} from '@/lib/utils/formatters';
import type { ApplicationStatus } from '@/types/database';
import type { SavedJobEntry } from '@/modules/jobs/job-service';
import type { EnrichedJobPosting } from '@/modules/ingestion/pipeline';

const STATUS_COLUMNS: Array<{
  status: ApplicationStatus;
  label: string;
  badgeVariant: 'default' | 'blue' | 'amber' | 'emerald' | 'red' | 'navy';
}> = [
  { status: 'SAVED', label: 'Đã lưu (SAVED)', badgeVariant: 'default' },
  { status: 'APPLIED', label: 'Đã nộp CV (APPLIED)', badgeVariant: 'blue' },
  {
    status: 'INTERVIEW',
    label: 'Phỏng vấn (INTERVIEW)',
    badgeVariant: 'amber',
  },
  { status: 'OFFER', label: 'Nhận Offer (OFFER)', badgeVariant: 'emerald' },
  {
    status: 'ACCEPTED',
    label: 'Đã nhận việc (ACCEPTED)',
    badgeVariant: 'navy',
  },
  { status: 'REJECTED', label: 'Từ chối (REJECTED)', badgeVariant: 'red' },
];

interface SavedJobRow {
  saved: SavedJobEntry;
  job: EnrichedJobPosting;
}

export default function SavedJobsPage() {
  const [rows, setRows] = useState<SavedJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const fetchSavedJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/jobs/list/save');
      const json = await res.json();
      if (json.success) {
        setRows(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedJobs();
  }, [fetchSavedJobs]);

  async function handleStatusChange(
    jobId: string,
    newStatus: ApplicationStatus,
    notes: string
  ) {
    await fetch(`/api/jobs/${jobId}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationStatus: newStatus,
        notes,
      }),
    });
    await fetchSavedJobs();
  }

  async function handleRemove(jobId: string) {
    await fetch(`/api/jobs/${jobId}/save`, { method: 'DELETE' });
    await fetchSavedJobs();
  }

  const filteredRows =
    filterStatus === 'ALL'
      ? rows
      : rows.filter((r) => r.saved.application_status === filterStatus);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Việc làm Đã lưu & Theo dõi Ứng tuyển (Saved Jobs)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý danh sách công việc mục tiêu, ghi chú phỏng vấn và theo dõi
            6 trạng thái ứng tuyển.
          </p>
        </div>

        <Link href="/jobs">
          <Button variant="primary" size="sm">
            Khám phá thêm Việc làm
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* Status Summary Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterStatus('ALL')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            filterStatus === 'ALL'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Tất cả ({rows.length})
        </button>
        {STATUS_COLUMNS.map((col) => {
          const count = rows.filter(
            (r) => r.saved.application_status === col.status
          ).length;
          return (
            <button
              key={col.status}
              type="button"
              onClick={() => setFilterStatus(col.status)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterStatus === col.status
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {col.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">
          Đang tải danh sách việc làm đã lưu...
        </div>
      ) : filteredRows.length === 0 ? (
        <EmptyState
          title="Chưa có việc làm nào trong danh sách này"
          description="Bạn có thể lưu các tin tuyển dụng phù hợp từ trang Khám phá Việc làm (Job Explorer) để theo dõi trạng thái ứng tuyển và ghi chú."
        />
      ) : (
        <div className="space-y-4">
          {filteredRows.map(({ saved, job }) => {
            const statusMeta =
              STATUS_COLUMNS.find(
                (c) => c.status === saved.application_status
              ) ?? STATUS_COLUMNS[0]!;

            return (
              <Card key={saved.id} className="premium-card-lift">
                <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusMeta.badgeVariant}>
                        {saved.application_status}
                      </Badge>
                      <span className="text-xs text-slate-400">
                        Cập nhật: {formatRelativeDateVi(saved.status_updated_at)}
                      </span>
                    </div>

                    <Link
                      href={`/jobs/${job.id}`}
                      className="block text-base font-bold text-slate-900 hover:text-blue-600"
                    >
                      {job.normalized_title}
                    </Link>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="flex items-center gap-1 font-semibold">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {job.company_name}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-blue-600" />
                        {job.province_name}
                      </span>
                      <span className="tabular-metric flex items-center gap-1 font-semibold text-emerald-700">
                        <Banknote className="h-3.5 w-3.5" />
                        {formatSalaryRange({
                          isDisclosed: job.is_salary_disclosed,
                          salaryMin: job.salary_min,
                          salaryMax: job.salary_max,
                          currency: job.currency,
                          salaryType: job.salary_type,
                        })}
                      </span>
                    </div>

                    {saved.notes && (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 border border-slate-200/80">
                        <strong>Ghi chú:</strong> {saved.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Đổi trạng thái ứng tuyển"
                      value={saved.application_status}
                      onChange={(e) =>
                        handleStatusChange(
                          job.id,
                          e.target.value as ApplicationStatus,
                          saved.notes
                        )
                      }
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      {STATUS_COLUMNS.map((st) => (
                        <option key={st.status} value={st.status}>
                          {st.status}
                        </option>
                      ))}
                    </select>

                    <Link href={`/jobs/${job.id}`}>
                      <Button variant="outline" size="sm">
                        Chi tiết
                      </Button>
                    </Link>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemove(job.id)}
                      title="Xóa khỏi danh sách đã lưu"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
