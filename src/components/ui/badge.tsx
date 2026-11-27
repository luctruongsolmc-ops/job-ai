import * as React from 'react';
import { cn } from '@/lib/utils/formatters';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'default'
    | 'navy'
    | 'blue'
    | 'emerald'
    | 'amber'
    | 'red'
    | 'outline';
}

export function Badge({
  className,
  variant = 'default',
  ...props
}: BadgeProps) {
  const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-slate-100 text-slate-700 border-slate-200/80',
    navy: 'bg-[#111827] text-white border-[#111827]',
    blue: 'bg-slate-100/90 text-slate-800 border-slate-200/90',
    emerald: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
    red: 'bg-red-50 text-red-700 border-red-200/80',
    outline: 'bg-white text-slate-600 border-slate-200/90',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
