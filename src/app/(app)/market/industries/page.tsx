import Link from 'next/link';
import { ArrowLeft, Layers, Building2, Briefcase } from 'lucide-react';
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

export default function MarketIndustriesPage() {
  const analytics = computeMarketAnalytics({});

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phân tích Nhu cầu Tuyển dụng theo Ngành nghề
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Thống kê số lượng vị trí đang mở, số doanh nghiệp tham gia tuyển
            dụng và tỷ trọng thị phần từng ngành.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Dashboard
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {analytics.charts.industryDistribution.map((ind) => (
          <Card key={ind.industrySlug} className="premium-card-lift">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-600" />
                  {ind.industryName}
                </CardTitle>
                <Badge variant="blue" className="tabular-metric">
                  {ind.sharePercent}% thị phần
                </Badge>
              </div>
              <CardDescription>Slug: {ind.industrySlug}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-xs text-slate-700">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Briefcase className="h-3.5 w-3.5 text-blue-600" />
                  {ind.jobCount} việc làm
                </span>
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  {ind.companyCount} doanh nghiệp
                </span>
              </div>
              <Link
                href={`/jobs?industry=${ind.industrySlug}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                Lọc tin ngành này →
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
