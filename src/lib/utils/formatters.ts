import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatVndCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Thỏa thuận';
  }
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? millions.toString()
      : millions.toFixed(1);
    return `${formatted} triệu VNĐ`;
  }
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatSalaryRange(params: {
  isDisclosed: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: 'VND' | 'USD';
  salaryType?: 'GROSS' | 'NET' | 'UNKNOWN';
}): string {
  if (!params.isDisclosed || (params.salaryMin === null && params.salaryMax === null)) {
    return 'Thỏa thuận (Chưa công bố)';
  }

  const suffix =
    params.salaryType && params.salaryType !== 'UNKNOWN'
      ? ` (${params.salaryType})`
      : '';

  if (params.currency === 'USD') {
    const fmt = (val: number) => `$${val.toLocaleString('en-US')}`;
    if (params.salaryMin !== null && params.salaryMax !== null) {
      return `${fmt(params.salaryMin)} - ${fmt(params.salaryMax)}/tháng${suffix}`;
    }
    if (params.salaryMin !== null) {
      return `Từ ${fmt(params.salaryMin)}/tháng${suffix}`;
    }
    return `Tới ${fmt(params.salaryMax!)}/tháng${suffix}`;
  }

  const fmtVndMillion = (val: number) => {
    const m = val >= 1000 ? val / 1_000_000 : val;
    return Number.isInteger(m) ? `${m}` : m.toFixed(1);
  };

  if (params.salaryMin !== null && params.salaryMax !== null) {
    return `${fmtVndMillion(params.salaryMin)} - ${fmtVndMillion(params.salaryMax)} triệu VNĐ${suffix}`;
  }
  if (params.salaryMin !== null) {
    return `Từ ${fmtVndMillion(params.salaryMin)} triệu VNĐ${suffix}`;
  }
  return `Tới ${fmtVndMillion(params.salaryMax!)} triệu VNĐ${suffix}`;
}

export function formatRelativeDateVi(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Chưa rõ';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}
