// ============================================================================
// SUPABASE CLOUD PERSISTENT JOB STORE & SCHEDULED AUTO-REFRESH — JOBINTEL AI
// Persists all crawled & API-synced job postings in Supabase PostgreSQL
// (`public.market_jobs_store` & `public.market_sync_state`) so data NEVER
// resets to 0 on Vercel cold starts, across serverless instances, or when any
// user opens the app. Supports configurable scheduled auto-refresh intervals.
// ============================================================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerConfig } from '@/lib/config/env';
import {
  loadJobDatabaseState,
  saveJobDatabaseState,
  type EnrichedJobPosting,
  type PersistentJobDatabaseState,
} from '@/modules/ingestion/pipeline';

export interface CloudSyncScheduleState {
  lastSyncedAt: string;
  refreshIntervalMinutes: number;
  autoRefreshEnabled: boolean;
  totalJobsCount: number;
  isDueForRefresh: boolean;
  nextRefreshAt: string;
}

let cachedCloudClient: SupabaseClient | null = null;
let lastCloudHydrateMs = 0;
let activeHydrationPromise: Promise<PersistentJobDatabaseState> | null = null;

function getSupabaseCloudClient(): SupabaseClient | null {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return null;
  }
  const config = getServerConfig();
  const url = config.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    config.supabaseServiceRoleKey || config.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key || key.length < 15) {
    return null;
  }

  if (!cachedCloudClient) {
    cachedCloudClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedCloudClient;
}

/**
 * Reads the global auto-refresh schedule and last sync timestamp from Supabase.
 */
export async function getCloudSyncScheduleState(): Promise<CloudSyncScheduleState | null> {
  const client = getSupabaseCloudClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('market_sync_state')
      .select(
        'last_synced_at, refresh_interval_minutes, auto_refresh_enabled, total_jobs_count'
      )
      .eq('key', 'global_market_sync')
      .single();

    if (error || !data) return null;

    const lastSyncedMs = Date.parse(data.last_synced_at) || 0;
    const intervalMin = Math.max(5, Number(data.refresh_interval_minutes) || 30);
    const intervalMs = intervalMin * 60_000;
    const nextRefreshMs = lastSyncedMs + intervalMs;
    const isDueForRefresh =
      Boolean(data.auto_refresh_enabled) && Date.now() >= nextRefreshMs;

    return {
      lastSyncedAt: data.last_synced_at,
      refreshIntervalMinutes: intervalMin,
      autoRefreshEnabled: Boolean(data.auto_refresh_enabled),
      totalJobsCount: Number(data.total_jobs_count) || 0,
      isDueForRefresh,
      nextRefreshAt: new Date(nextRefreshMs).toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Updates the global auto-refresh interval (minutes) and enabled flag in Supabase.
 */
export async function updateCloudSyncSchedule(params: {
  refreshIntervalMinutes: number;
  autoRefreshEnabled: boolean;
}): Promise<CloudSyncScheduleState | null> {
  const client = getSupabaseCloudClient();
  if (!client) return null;

  try {
    await client.rpc('update_market_sync_schedule', {
      p_interval_minutes: params.refreshIntervalMinutes,
      p_auto_refresh_enabled: params.autoRefreshEnabled,
    });
    return await getCloudSyncScheduleState();
  } catch {
    return null;
  }
}

/**
 * Persists a batch of EnrichedJobPosting records directly to Supabase PostgreSQL
 * (`public.market_jobs_store`) in chunks of 150 rows so data is permanently saved
 * across all deployments and serverless instances.
 */
export async function persistJobsToSupabaseCloud(
  jobs: EnrichedJobPosting[],
  syncSummary?: Record<string, unknown>
): Promise<{ persistedCount: number; totalInCloud: number }> {
  const client = getSupabaseCloudClient();
  if (!client || jobs.length === 0) {
    return { persistedCount: 0, totalInCloud: jobs.length };
  }

  let persistedCount = 0;
  let totalInCloud = 0;
  const CHUNK_SIZE = 250;

  for (let i = 0; i < jobs.length; i += CHUNK_SIZE) {
    const chunk = jobs.slice(i, i + CHUNK_SIZE);
    const isLastChunk = i + CHUNK_SIZE >= jobs.length;

    try {
      const { data, error } = await client.rpc('upsert_market_jobs_batch', {
        p_jobs: chunk,
        p_sync_summary: isLastChunk ? (syncSummary ?? null) : null,
      });

      if (!error && data && typeof data === 'object') {
        const resObj = data as { processed?: number; total_jobs?: number };
        persistedCount += Number(resObj.processed) || chunk.length;
        if (typeof resObj.total_jobs === 'number') {
          totalInCloud = resObj.total_jobs;
        }
      }
    } catch {
      // Continue remaining chunks if one chunk hits transient network blip
    }
  }

  lastCloudHydrateMs = Date.now();
  return { persistedCount, totalInCloud };
}

/**
 * Hydrates the in-memory / local store from Supabase PostgreSQL (`public.market_jobs_store`)
 * whenever a Vercel Serverless instance cold-starts or cache is older than 60s.
 * Expanded capacity: up to 50,000+ active jobs using concurrent paginated reads.
 * Merges cloud jobs with any local jobs by `dedup_signature` — NEVER resets data to 0!
 */
export async function ensureJobStoreHydratedFromCloud(options?: {
  force?: boolean;
}): Promise<PersistentJobDatabaseState> {
  const localState = loadJobDatabaseState();

  const client = getSupabaseCloudClient();
  if (!client) {
    return localState;
  }

  const nowMs = Date.now();
  const CACHE_TTL_MS = 60_000;
  if (
    !options?.force &&
    localState.jobs.length > 0 &&
    nowMs - lastCloudHydrateMs < CACHE_TTL_MS
  ) {
    return localState;
  }

  if (activeHydrationPromise) {
    return activeHydrationPromise;
  }

  activeHydrationPromise = (async () => {
    try {
      // Expanded paginated read of active jobs from Supabase PostgreSQL (1,000 rows/page, up to 50,000 jobs)
      const cloudJobs: EnrichedJobPosting[] = [];
      const PAGE_SIZE = 1000;
      const MAX_PAGES = 50;
      const CONCURRENCY = 5;

      for (let startPage = 0; startPage < MAX_PAGES; startPage += CONCURRENCY) {
        const batchPages = Array.from(
          { length: Math.min(CONCURRENCY, MAX_PAGES - startPage) },
          (_, idx) => startPage + idx
        );

        const batchResults = await Promise.all(
          batchPages.map(async (page) => {
            const from = page * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;
            const { data, error } = await client
              .from('market_jobs_store')
              .select('payload')
              .eq('status', 'ACTIVE')
              .order('posted_date', { ascending: false })
              .range(from, to);

            if (error || !data) return [];
            return data;
          })
        );

        let reachedEnd = false;
        for (const rows of batchResults) {
          for (const row of rows) {
            const job = row.payload as EnrichedJobPosting | null;
            if (job && job.id && job.normalized_title) {
              cloudJobs.push(job);
            }
          }
          if (rows.length < PAGE_SIZE) {
            reachedEnd = true;
          }
        }

        if (reachedEnd) {
          break;
        }
      }

      if (cloudJobs.length === 0) {
        // Cloud table is empty (first-time bootstrap): if local disk has jobs, backfill all of them to cloud!
        if (localState.jobs.length > 0) {
          await persistJobsToSupabaseCloud(localState.jobs, {
            reason: 'INITIAL_CLOUD_BACKFILL',
          });
        }
        lastCloudHydrateMs = Date.now();
        return localState;
      }

      // Merge cloud jobs + local jobs without duplicates (Cloud is authoritative persistent truth)
      const mergedMap = new Map<string, EnrichedJobPosting>();
      for (const job of cloudJobs) {
        mergedMap.set(job.dedup_signature || job.id, job);
      }
      for (const job of localState.jobs) {
        const key = job.dedup_signature || job.id;
        if (!mergedMap.has(key)) {
          mergedMap.set(key, job);
        }
      }

      const mergedJobs = Array.from(mergedMap.values()).sort(
        (a, b) => Date.parse(b.posted_date) - Date.parse(a.posted_date)
      );

      const syncMeta = await getCloudSyncScheduleState();
      const hydratedState: PersistentJobDatabaseState = {
        jobs: mergedJobs,
        batches: localState.batches,
        history: localState.history,
        lastUpdatedAt: syncMeta?.lastSyncedAt || new Date().toISOString(),
      };

      saveJobDatabaseState(hydratedState);
      lastCloudHydrateMs = Date.now();
      return hydratedState;
    } catch {
      return localState;
    } finally {
      activeHydrationPromise = null;
    }
  })();

  return activeHydrationPromise;
}
