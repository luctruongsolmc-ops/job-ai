import Link from 'next/link';
import { ArrowLeft, Banknote, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InsufficientSampleBadge } from '@/components/shared/data-tier-badge';
import { computeMarketAnalytics } from '@/modules/market/market-analytics';

export default function MarketSalaryIntelligencePage() {
  const analytics = computeMarketAnalytics({});
  const salary = analytics.kpis.salary;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phân tích Mức lương Thị trường (Salary Intelligence)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Chuẩn hóa quy chiếu theo VNĐ/tháng. Không trộn lẫn các tin chưa công
            bố lương (&quot;Thỏa thuận&quot;) vào mẫu số thống kê.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Dashboard
          </Button>
        </Link>
      </div>

      {/* Percentile Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Trung vị (Median - P50)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-emerald-700">
              {salary.status === 'AVAILABLE'
                ? `${salary.medianSalaryMillionVnd} triệu VNĐ`
                : 'Insufficient Data'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Cỡ mẫu hợp lệ: n = {salary.sampleSize}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Trung bình (Mean Salary)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-slate-900">
              {salary.status === 'AVAILABLE'
                ? `${salary.averageSalaryMillionVnd} triệu VNĐ`
                : 'Insufficient Data'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Quy đổi chuẩn VNĐ / tháng
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Phân vị 25% (P25 Lower Quartile)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-blue-700">
              {salary.status === 'AVAILABLE'
                ? `${salary.p25SalaryMillionVnd} triệu VNĐ`
                : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Ngưỡng khởi điểm phổ biến
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Phân vị 75% (P75 Upper Quartile)</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-blue-700">
              {salary.status === 'AVAILABLE'
                ? `${salary.p75SalaryMillionVnd} triệu VNĐ`
                : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Nhóm đãi ngộ cạnh tranh cao
          </CardContent>
        </Card>
      </div>

      {/* Salary by Seniority Level with Per-Group Sample Size Guardrails */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Banknote className="h-5 w-5 text-emerald-600" />
              Mức lương Trung vị theo Cấp bậc Kinh nghiệm (Seniority Benchmark)
            </CardTitle>
            <Badge variant="emerald">Per-Group Sample Guardrail (n &gt;= 2)</Badge>
          </div>
          <CardDescription>
            Các nhóm cấp bậc có cỡ mẫu quá nhỏ (n &lt; 2) sẽ tự động gắn nhãn
            Insufficient Sample thay vì hiển thị số liệu đơn lẻ dễ gây hiểu lầm.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-100">
            {analytics.charts.salaryDistribution.byExperienceLevel.map(
              (row) => (
                <div
                  key={row.seniority}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Badge variant="navy">{row.seniority}</Badge>
                    <span className="text-slate-500">
                      Số tin có công bố lương: <strong>n = {row.sampleSize}</strong>
                    </span>
                  </div>

                  <div>
                    {row.status === 'AVAILABLE' &&
                    row.medianMillionVnd !== null ? (
                      <span className="tabular-metric text-sm font-bold text-emerald-700">
                        Trung vị: {row.medianMillionVnd} triệu VNĐ / tháng
                      </span>
                    ) : (
                      <InsufficientSampleBadge
                        sampleSize={row.sampleSize}
                        minRequired={2}
                      />
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <span>
              <strong>Quy tắc Chuẩn hóa Lương (Module 7 Architecture):</strong>{' '}
              Hệ thống lưu riêng đơn vị gốc (VND/USD), hình thức (GROSS/NET) và
              chu kỳ (Monthly/Annual). Các chỉ số thống kê trên chỉ tổng hợp từ
              các bản ghi có công khai mức lương hợp lệ.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
