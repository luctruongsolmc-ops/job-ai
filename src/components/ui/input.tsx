import * as React from 'react';
import { cn } from '@/lib/utils/formatters';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'flex h-10 w-full rounded-xl border border-slate-200/90 bg-[#F8FAFC] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus-visible:border-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16]/30 disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
