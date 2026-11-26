'use client';

import React, { useState, useEffect } from 'react';
import {
  Upload,
  Database,
  CheckCircle2,
  AlertTriangle,
  CopyCheck,
  FileSpreadsheet,
  RefreshCw,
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
import { Badge } from '@/components/ui/badge';
import { DataTierBadge } from '@/components/shared/data-tier-badge';
import type { DataTier, DataImportBatchRecord } from '@/types/database';
import { formatRelativeDateVi } from '@/lib/utils/formatters';

const SAMPLE_CSV_TEMPLATE = `external_id,title,company,industry,location,work_mode,salary,experience_years,seniority,skills,description,url
CSV-VN-101,"Senior Data Engineer (Spark / Python / SQL)",Viettel Digital Services,Công nghệ thông tin,Cầu Giấy - Hà Nội,HYBRID,35 - 52 triệu VNĐ (GROSS),4,SENIOR,"Python, SQL, PostgreSQL, Docker, AWS, Data Analysis","Thiết kế và vận hành Data Lakehouse quy mô hàng chục Terabyte dữ liệu viễn thông và tài chính số.",https://careers.example.vn/jobs/csv-101
CSV-VN-102,"Chuyên viên Kế toán Trưởng (Chief Accountant - VAS/IFRS)",PNJ Jewelry Group,Tài chính - Ngân hàng,Phú Nhuận - TP.HCM,ONSITE,32 - 45 triệu (GROSS),5,MANAGER,"Kế toán VAS / IFRS, Financial Modeling, Advanced Excel, Quản trị Rủi ro (Risk Management)","Quản lý toàn bộ hoạt động kế toán tài chính, lập báo cáo hợp nhất theo chuẩn VAS và IFRS.",https://careers.example.vn/jobs/csv-102`;

interface ImportStatsResponse {
  totalJobs: number;
  sampleCount: number;
  realCount: number;
  disclosedSalaryCount: number;
  batches: DataImportBatchRecord[];
  lastUpdatedAt: string;
}

interface BatchRunResult {
  batch: DataImportBatchRecord;
  duplicateDetails: Array<{
    rowNumber: number;
    title: string;
    companyName: string;
    matchedJobId: string;
    reason: string;
  }>;
  errors: Array<{ row: number; message: string }>;
}

export function DataIngestionManager() {
  const [stats, setStats] = useState<ImportStatsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [csvText, setCsvText] = useState(SAMPLE_CSV_TEMPLATE);
  const [sourceName, setSourceName] = useState('Doanh nghiệp Việt Nam (CSV)');
  const [dataTier, setDataTier] = useState<DataTier>('VERIFIED');
  const [fileName, setFileName] = useState('vietnam_jobs_batch.csv');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<BatchRunResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function fetchStats() {
    setLoadingStats(true);
    try {
      const res = await fetch('/api/jobs/import');
      const json = await res.json();
      if (json.success) {
        setStats(json.data);
      }
    } catch {
      // Ignore fetch errors on mount
    } finally {
      setLoadingStats(false);
    }
  }

  useEffect(() => {
    fetchStats();
  }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result;
      if (typeof content === 'string') {
        setCsvText(content);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  async function handleRunImport(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setLastResult(null);

    try {
      const res = await fetch('/api/jobs/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'CSV',
          csvText,
          fileName,
          sourceName,
          dataTier,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error?.message || 'Lỗi khi nhập dữ liệu CSV.');
        return;
      }
      setLastResult(json.data);
      await fetchStats();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi kết nối tới API Import.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Data Quality & Inventory Bar */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tổng số Tin tuyển dụng</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-slate-900">
              {loadingStats ? '...' : stats?.totalJobs ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Cập nhật: {formatRelativeDateVi(stats?.lastUpdatedAt)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Dữ liệu Thực (Verified / Cleaned)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-emerald-700">
              {loadingStats ? '...' : stats?.realCount ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DataTierBadge tier="VERIFIED" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Dữ liệu Mẫu khởi tạo (Sample)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-amber-700">
              {loadingStats ? '...' : stats?.sampleCount ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DataTierBadge tier="SAMPLE" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tin có Công bố Lương Hợp lệ</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-blue-700">
              {loadingStats ? '...' : stats?.disclosedSalaryCount ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Đã chuẩn hóa VND/USD & Gross/Net
          </CardContent>
        </Card>
      </div>

      {/* CSV Ingestion & Deduplication Form */}
      <Card className="border-blue-200/90">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-blue-600" />
              Job Data Engine — Nhập & Chuẩn hóa Dữ liệu Tuyển dụng (CSV)
            </CardTitle>
            <Badge variant="blue">
              Pipeline: Validate → Normalize → Deduplicate → Store
            </Badge>
          </div>
          <CardDescription>
            Tự động chuẩn hóa mức lương (VND/USD, Gross/Net, Thỏa thuận → null),
            ánh xạ 63 tỉnh thành Việt Nam, chuẩn hóa từ điển kỹ năng và phát
            hiện tin trùng lặp theo External ID, URL hoặc SHA-256 Content
            Signature.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleRunImport} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="csv-file-upload"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tải tệp CSV lên (.csv)
                </label>
                <Input
                  id="csv-file-upload"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="cursor-pointer text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="source-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tên nguồn dữ liệu
                </label>
                <Input
                  id="source-name"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="VD: TopDev / ITviec / Career Page"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="data-tier-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Phân tầng Chất lượng Dữ liệu (Data Tier)
                </label>
                <select
                  id="data-tier-select"
                  value={dataTier}
                  onChange={(e) => setDataTier(e.target.value as DataTier)}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="VERIFIED">
                    VERIFIED (Dữ liệu thực đã xác minh nguồn)
                  </option>
                  <option value="CLEANED">
                    CLEANED (Dữ liệu đã làm sạch & chuẩn hóa)
                  </option>
                  <option value="SAMPLE">
                    SAMPLE (Dữ liệu mẫu kiểm thử)
                  </option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="csv-textarea"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nội dung CSV (Hỗ trợ tiêu đề cột tiếng Việt hoặc tiếng Anh)
                </label>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV_TEMPLATE)}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Khôi phục mẫu CSV chuẩn
                </button>
              </div>
              <textarea
                id="csv-textarea"
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Nếu chạy lại cùng một nội dung CSV, bộ{' '}
                <strong>Deduplication Engine</strong> sẽ phát hiện trùng lặp và
                không tạo bản ghi rác.
              </p>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Đang xử lý Pipeline...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Chạy Pipeline Import & Chuẩn hóa
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Batch Execution Report */}
          {lastResult && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-sm font-bold text-slate-900">
                    Kết quả Lô Nhập Dữ liệu #{lastResult.batch.id.slice(0, 8)}
                  </span>
                </div>
                <DataTierBadge tier={lastResult.batch.data_tier} />
              </div>

              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <span className="text-slate-500">Tổng số dòng đọc:</span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900">
                    {lastResult.batch.total_rows}
                  </p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200">
                  <span className="text-emerald-800">Đã thêm mới (Inserted):</span>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-700">
                    {lastResult.batch.inserted_rows}
                  </p>
                </div>
                <div className="rounded-lg bg-amber-50 p-3 border border-amber-200">
                  <span className="text-amber-800">Phát hiện trùng (Deduplicated):</span>
                  <p className="mt-1 font-mono text-base font-bold text-amber-700">
                    {lastResult.batch.duplicate_rows}
                  </p>
                </div>
                <div className="rounded-lg bg-red-50 p-3 border border-red-200">
                  <span className="text-red-800">Lỗi định dạng (Failed):</span>
                  <p className="mt-1 font-mono text-base font-bold text-red-700">
                    {lastResult.batch.failed_rows}
                  </p>
                </div>
              </div>

              {lastResult.duplicateDetails.length > 0 && (
                <div className="mt-3 space-y-1.5 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-amber-800">
                    <CopyCheck className="h-3.5 w-3.5" />
                    Chi tiết các bản ghi bị chặn do trùng lặp:
                  </p>
                  {lastResult.duplicateDetails.map((dup) => (
                    <div
                      key={`${dup.rowNumber}-${dup.matchedJobId}`}
                      className="rounded bg-white px-3 py-1.5 font-mono text-[11px] text-slate-700 border border-slate-200"
                    >
                      Dòng {dup.rowNumber}: {dup.title} ({dup.companyName}) —
                      Trùng với ID #{dup.matchedJobId.slice(0, 8)} theo tiêu chí{' '}
                      <strong className="text-amber-700">{dup.reason}</strong>
                    </div>
                  ))}
                </div>
              )}

              {lastResult.errors.length > 0 && (
                <div className="mt-3 space-y-1 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Chi tiết lỗi Validation:
                  </p>
                  {lastResult.errors.map((err) => (
                    <p key={err.row} className="text-red-600">
                      Dòng {err.row}: {err.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Import Batches Table */}
      {stats && stats.batches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Database className="h-4 w-4 text-blue-600" />
              Lịch sử Lô Nhập Dữ liệu (data_import_batches)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Batch ID</th>
                    <th className="px-3 py-2 font-semibold">Tệp / Nguồn</th>
                    <th className="px-3 py-2 font-semibold">Data Tier</th>
                    <th className="px-3 py-2 font-semibold">Tổng dòng</th>
                    <th className="px-3 py-2 font-semibold">Thêm mới</th>
                    <th className="px-3 py-2 font-semibold">Trùng lặp</th>
                    <th className="px-3 py-2 font-semibold">Lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.batches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                        #{b.id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {b.file_name || b.source_id}
                      </td>
                      <td className="px-3 py-2">
                        <DataTierBadge tier={b.data_tier} />
                      </td>
                      <td className="tabular-metric px-3 py-2">{b.total_rows}</td>
                      <td className="tabular-metric px-3 py-2 font-semibold text-emerald-700">
                        +{b.inserted_rows}
                      </td>
                      <td className="tabular-metric px-3 py-2 font-semibold text-amber-700">
                        {b.duplicate_rows}
                      </td>
                      <td className="tabular-metric px-3 py-2 text-red-600">
                        {b.failed_rows}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
