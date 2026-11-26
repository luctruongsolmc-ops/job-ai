import Link from 'next/link';
import { ArrowLeft, MapPin } from 'lucide-react';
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

export default function MarketLocationsPage() {
  const analytics = computeMarketAnalytics({});

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phân bổ Tuyển dụng theo Tỉnh / Thành phố & Hình thức Làm việc
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Thống kê cơ hội nghề nghiệp tại các trung tâm kinh tế và tỷ lệ
            Onsite / Hybrid / Remote.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Dashboard
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {analytics.charts.locationDistribution.map((loc) => (
          <Card key={loc.provinceCode} className="premium-card-lift">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  {loc.provinceName}
                </CardTitle>
                <Badge variant="navy" className="tabular-metric">
                  {loc.sharePercent}%
                </Badge>
              </div>
              <CardDescription>Mã vùng: {loc.provinceCode}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-slate-900">
                <span>Tổng số tin tuyển dụng:</span>
                <span className="tabular-metric text-base">{loc.jobCount}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
                <div>
                  <span className="block text-[10px] text-slate-500">
                    ONSITE
                  </span>
                  <strong className="tabular-metric text-slate-900">
                    {loc.onsiteCount}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    HYBRID
                  </span>
                  <strong className="tabular-metric text-blue-700">
                    {loc.hybridCount}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    REMOTE
                  </span>
                  <strong className="tabular-metric text-emerald-700">
                    {loc.remoteCount}
                  </strong>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
