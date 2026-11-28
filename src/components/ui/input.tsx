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
          'flex h-10 w-full rounded-xl border border-slate-200/95 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.02)] placeholder:text-slate-400 transition-all duration-150 hover:border-slate-300 focus-visible:border-blue-600 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-blue-600/15 disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
