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
        'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 shadow-[0_1px_2px_rgba(15,23,42,0.08)] border border-blue-600 hover:border-blue-700',
      secondary:
        'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.08)] border border-slate-900',
      outline:
        'bg-white text-slate-700 border border-slate-200/95 hover:bg-slate-50/90 hover:text-slate-900 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
      ghost:
        'bg-transparent text-slate-600 hover:bg-slate-100/90 hover:text-slate-900',
      danger:
        'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 border border-red-600 shadow-[0_1px_2px_rgba(220,38,38,0.12)]',
    };

    const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3.5 text-xs rounded-xl font-semibold',
      md: 'h-10 px-4 py-2 text-sm rounded-xl font-semibold',
      lg: 'h-11 px-6 text-sm rounded-xl font-bold',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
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
