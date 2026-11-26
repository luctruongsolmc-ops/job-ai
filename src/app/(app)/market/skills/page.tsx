import Link from 'next/link';
import { ArrowLeft, Award, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { computeMarketAnalytics } from '@/modules/market/market-analytics';

export default function MarketSkillsPage() {
  const analytics = computeMarketAnalytics({});

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bảng xếp hạng Kỹ năng Thị trường (Canonical Skills Demand)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tần suất xuất hiện của các kỹ năng đã chuẩn hóa trên tập tin tuyển
            dụng đang hoạt động (n = {analytics.kpis.totalActiveJobs}).
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Dashboard
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5 text-blue-600" />
            Top Kỹ năng Được Doanh nghiệp Yêu cầu
          </CardTitle>
          <CardDescription>
            Hợp nhất tự động các biến thể tên kỹ năng qua bảng skill_aliases.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {analytics.charts.topRequiredSkills.map((sk, idx) => (
              <div
                key={sk.skillId}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 font-mono text-xs font-bold text-white">
                    #{idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {sk.name}
                      </span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {sk.category}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      Xuất hiện trong {sk.jobCount} tin tuyển dụng (
                      {sk.demandPercent}% thị trường)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-32 rounded-full bg-slate-200 h-2 overflow-hidden">
                    <div
                      className="bg-blue-600 h-full rounded-full"
                      style={{ width: `${Math.min(100, sk.demandPercent)}%` }}
                    />
                  </div>
                  <span className="tabular-metric w-14 text-right font-mono text-xs font-bold text-blue-700">
                    {sk.demandPercent}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
