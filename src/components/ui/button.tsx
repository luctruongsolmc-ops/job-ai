import * as React from 'react';
import { cn } from '@/lib/utils/formatters';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[#111827] text-white hover:bg-slate-800 active:bg-slate-950 shadow-xs border border-[#111827]',
      secondary:
        'bg-[#84CC16] text-slate-950 hover:bg-[#65A30D] hover:text-white active:bg-[#4D7C0F] shadow-xs border border-[#84CC16] font-semibold',
      outline:
        'bg-white text-slate-700 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-950 hover:border-slate-300 shadow-2xs',
      ghost:
        'bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
      danger:
        'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 border border-red-600',
    };

    const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3.5 text-xs rounded-xl font-semibold',
      md: 'h-10 px-4 py-2 text-sm rounded-xl font-semibold',
      lg: 'h-11 px-6 text-sm rounded-xl font-bold',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
