import { describe, it, expect } from 'vitest';
import { LoginSchema, RegisterSchema } from '@/lib/validation/auth';
import {
  formatVndCurrency,
  formatSalaryRange,
  formatRelativeDateVi,
} from '@/lib/utils/formatters';
import fs from 'fs';
import path from 'path';

describe('Phase 1 — Auth Validation & Security Rules', () => {
  it('validates correct login credentials', () => {
    const res = LoginSchema.safeParse({
      email: 'engineer@jobintel.vn',
      password: 'Password123',
    });
    expect(res.success).toBe(true);
  });

  it('rejects invalid email and short password on login', () => {
    const res = LoginSchema.safeParse({
      email: 'invalid-email',
      password: '123',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces password complexity and matching confirmation on register', () => {
    const mismatch = RegisterSchema.safeParse({
      fullName: 'Trương Lực',
      email: 'luc@jobintel.vn',
      password: 'Password123',
      confirmPassword: 'Password999',
    });
    expect(mismatch.success).toBe(false);

    const valid = RegisterSchema.safeParse({
      fullName: 'Trương Lực',
      email: 'luc@jobintel.vn',
      password: 'Password123',
      confirmPassword: 'Password123',
      targetRole: 'AI Engineer',
    });
    expect(valid.success).toBe(true);
  });
});

describe('Phase 1 — Currency & Salary Anti-Fabrication Formatters', () => {
  it('returns "Thỏa thuận" when salary is null or undisclosed (never fabricates zero)', () => {
    expect(formatVndCurrency(null)).toBe('Thỏa thuận');
    expect(
      formatSalaryRange({
        isDisclosed: false,
        salaryMin: null,
        salaryMax: null,
        currency: 'VND',
      })
    ).toBe('Thỏa thuận (Chưa công bố)');
  });

  it('formats VND and USD salary ranges with GROSS/NET distinction', () => {
    expect(
      formatSalaryRange({
        isDisclosed: true,
        salaryMin: 20_000_000,
        salaryMax: 35_000_000,
        currency: 'VND',
        salaryType: 'GROSS',
      })
    ).toBe('20 - 35 triệu VNĐ (GROSS)');

    expect(
      formatSalaryRange({
        isDisclosed: true,
        salaryMin: 1500,
        salaryMax: 2500,
        currency: 'USD',
        salaryType: 'NET',
      })
    ).toBe('$1,500 - $2,500/tháng (NET)');
  });

  it('formats Vietnamese dates safely', () => {
    expect(formatRelativeDateVi(null)).toBe('Chưa rõ');
    expect(formatRelativeDateVi('2026-11-25T10:00:00Z')).toMatch(/25\/11\/2026/);
  });
});

describe('Phase 1 — PostgreSQL 20-Table Migrations & RLS Integrity', () => {
  const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');

  it('contains all 5 foundation migration files', () => {
    const files = fs.readdirSync(migrationsDir).sort();
    expect(files).toEqual([
      '0001_extensions_and_functions.sql',
      '0002_core_taxonomies.sql',
      '0003_companies_and_jobs.sql',
      '0004_user_career_and_matching.sql',
      '0005_rls_and_storage_policies.sql',
    ]);
  });

  it('enforces Row Level Security across all 19 public tables + auth.users link', () => {
    const rlsSql = fs.readFileSync(
      path.join(migrationsDir, '0005_rls_and_storage_policies.sql'),
      'utf-8'
    );

    const requiredRlsTables = [
      'industries',
      'job_categories',
      'skills',
      'skill_aliases',
      'job_sources',
      'data_import_batches',
      'companies',
      'job_postings',
      'job_skills',
      'job_posting_history',
      'job_analyses',
      'user_profiles',
      'resumes',
      'resume_skills',
      'user_skills',
      'job_matches',
      'saved_jobs',
      'career_roadmaps',
      'roadmap_items',
    ];

    for (const tableName of requiredRlsTables) {
      expect(rlsSql).toContain(
        `ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;`
      );
    }

    expect(rlsSql).toContain("INSERT INTO storage.buckets (id, name, public");
  });
});
