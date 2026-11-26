import React from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let userEmail: string | null = null;
  let userFullName: string | null = null;

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      userEmail = user.email ?? null;
      userFullName =
        (user.user_metadata?.full_name as string | undefined) ?? null;
    }
  } catch {
    // Allow guest browsing for public market & job explorer pages
  }

  return (
    <AppShell userEmail={userEmail} userFullName={userFullName}>
      {children}
    </AppShell>
  );
}
