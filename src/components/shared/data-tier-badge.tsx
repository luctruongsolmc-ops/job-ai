import * as React from 'react';
import {
  ShieldCheck,
  FlaskConical,
  Sparkles,
  Database,
  AlertTriangle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { DataTier } from '@/types/database';

export function DataTierBadge({ tier }: { tier: DataTier }) {
  switch (tier) {
    case 'VERIFIED':
      return (
        <Badge
          variant="emerald"
          title="Dữ liệu tuyển dụng thực tế đã được xác minh nguồn gốc"
        >
          <ShieldCheck className="h-3 w-3" />
          VERIFIED DATA
        </Badge>
      );
    case 'ENRICHED':
      return (
        <Badge
          variant="blue"
          title="Dữ liệu đã được làm sạch và bóc tách cấu trúc bởi AI JD Analyzer"
        >
          <Sparkles className="h-3 w-3" />
          AI ENRICHED
        </Badge>
      );
    case 'CLEANED':
      return (
        <Badge
          variant="blue"
          title="Dữ liệu đã qua chuẩn hóa mức lương, tỉnh thành và kỹ năng"
        >
          <Database className="h-3 w-3" />
          CLEANED DATA
        </Badge>
      );
    case 'SAMPLE':
      return (
        <Badge
          variant="amber"
          title="Dữ liệu mẫu phục vụ kiểm thử và trình diễn hệ thống (không phải tin đăng trực tiếp)"
        >
          <FlaskConical className="h-3 w-3" />
          SAMPLE DATA
        </Badge>
      );
    case 'RAW':
    default:
      return (
        <Badge variant="default" title="Dữ liệu nguyên bản mới thu thập">
          RAW DATA
        </Badge>
      );
  }
}

export function InsufficientSampleBadge({
  sampleSize,
  minRequired = 5,
}: {
  sampleSize: number;
  minRequired?: number;
}) {
  return (
    <Badge
      variant="amber"
      title={`Cỡ mẫu hiện tại (n = ${sampleSize}) nhỏ hơn ngưỡng tối thiểu (n >= ${minRequired}) nên hệ thống ẩn chỉ số thống kê để tránh sai lệch`}
    >
      <AlertTriangle className="h-3 w-3" />
      Insufficient Sample (n={sampleSize}/{minRequired})
    </Badge>
  );
}
