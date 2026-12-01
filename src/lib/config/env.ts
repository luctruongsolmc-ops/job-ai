import { z } from 'zod';

// ============================================================================
// ENVIRONMENT CONFIGURATION & VALIDATION
// Never hardcodes API keys; provides safe typed access to environment variables
// ============================================================================

const PublicEnvSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().default('JOBINTEL AI'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url()
    .default('https://fefzklazqgxmachvcfwa.supabase.co'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
});

export function getPublicEnv() {
  const parsed = PublicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    return {
      NEXT_PUBLIC_APP_NAME: 'JOBINTEL AI',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SUPABASE_URL:
        process.env.NEXT_PUBLIC_SUPABASE_URL ??
        'https://fefzklazqgxmachvcfwa.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    };
  }

  return parsed.data;
}

export function getServerConfig() {
  return {
    ...getPublicEnv(),
    supabaseProjectId: process.env.SUPABASE_PROJECT_ID ?? 'fefzklazqgxmachvcfwa',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    resumeBucketName: process.env.SUPABASE_STORAGE_RESUME_BUCKET ?? 'resumes',
    aiProvider: (process.env.AI_PROVIDER ?? 'gemini') as
      | 'gemini'
      | 'openai'
      | 'deterministic-fallback',
    aiModelName: process.env.AI_MODEL_NAME ?? 'gemini-2.5-flash',
    aiPromptVersion: process.env.AI_PROMPT_VERSION ?? 'v1.0.0',
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    openaiApiKey: process.env.OPENAI_API_KEY ?? '',
    firecrawlApiKey: process.env.FIRECRAWL_API_KEY ?? '',
    minSalarySampleSize: Number(process.env.MIN_SALARY_SAMPLE_SIZE ?? 5),
    usdToVndRate: Number(process.env.USD_TO_VND_EXCHANGE_RATE ?? 25400),
    maxResumeUploadBytes: Number(process.env.MAX_RESUME_UPLOAD_BYTES ?? 5242880),
  };
}
