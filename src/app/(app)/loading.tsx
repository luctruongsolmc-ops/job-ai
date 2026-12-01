import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function AppRouteLoading() {
  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6">
        <Skeleton className="h-3.5 w-44" />
        <Skeleton className="mt-2.5 h-8 w-80" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Card key={idx} className="space-y-3 p-5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-3 w-48" />
          </Card>
        ))}
      </div>
    </div>
  );
}
