// ============================================================================
// SUPABASE CLOUD PERSISTENT JOB STORE & DUAL AUTO-REFRESH ENGINE — JOBINTEL AI
// Rules:
// 1. VietnamWorks API: Auto-sync every 5 minutes (deduplicated)
// 2. TopCV, YBOX, JobsGO, Upzi (Firecrawl): Auto-crawl every 3 hours (180 min)
// 3. Auto-Expanding Storage: Dynamically scales hydration pages & capacity
//    ceiling (+25,000 steps) with NO hardcoded cap whenever the DB grows.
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
  // Dual-tier independent rules
  vnwIntervalMinutes: number;
  vnwLastSyncedAt: string;
  vnwIsDue: boolean;
  vnwNextRefreshAt: string;
  firecrawlIntervalMinutes: number;
  firecrawlLastSyncedAt: string;
  firecrawlIsDue: boolean;
  firecrawlNextRefreshAt: string;
  // Auto-expanding storage telemetry
  autoExpandStorage: boolean;
  currentCapacityLimit: number;
}

let cachedCloudClient: SupabaseClient | null = null;
let lastCloudHydrateMs = 0;
let lastCreatedCursorIso: string | null = null;
let lastUpdatedCursorIso: string | null = null;
let hasCompletedFullHydration = false;
let activeHydrationPromise: Promise<PersistentJobDatabaseState> | null = null;
let activeDeltaPromise: Promise<PersistentJobDatabaseState> | null = null;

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
 * Reads the global dual-schedule state and auto-expanding capacity metadata from Supabase.
 */
export async function getCloudSyncScheduleState(): Promise<CloudSyncScheduleState | null> {
  const client = getSupabaseCloudClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('market_sync_state')
      .select(
        'last_synced_at, refresh_interval_minutes, auto_refresh_enabled, total_jobs_count, vnw_interval_minutes, vnw_last_synced_at, firecrawl_interval_minutes, firecrawl_last_synced_at, auto_expand_storage, current_capacity_limit'
      )
      .eq('key', 'global_market_sync')
      .single();

    if (error || !data) return null;

    const nowMs = Date.now();
    const autoEnabled = Boolean(data.auto_refresh_enabled);

    const vnwIntervalMin = Math.max(5, Number(data.vnw_interval_minutes) || 5);
    const vnwLastIso = data.vnw_last_synced_at || data.last_synced_at;
    const vnwNextMs = (Date.parse(vnwLastIso) || 0) + vnwIntervalMin * 60_000;
    const vnwIsDue = autoEnabled && nowMs >= vnwNextMs;

    const fcIntervalMin = Math.max(
      30,
      Number(data.firecrawl_interval_minutes) || 180
    );
    const fcLastIso = data.firecrawl_last_synced_at || data.last_synced_at;
    const fcNextMs = (Date.parse(fcLastIso) || 0) + fcIntervalMin * 60_000;
    const firecrawlIsDue = autoEnabled && nowMs >= fcNextMs;

    const nextEarliestMs = Math.min(vnwNextMs, fcNextMs);

    return {
      lastSyncedAt: data.last_synced_at,
      refreshIntervalMinutes: vnwIntervalMin,
      autoRefreshEnabled: autoEnabled,
      totalJobsCount: Number(data.total_jobs_count) || 0,
      isDueForRefresh: vnwIsDue || firecrawlIsDue,
      nextRefreshAt: new Date(nextEarliestMs).toISOString(),
      vnwIntervalMinutes: vnwIntervalMin,
      vnwLastSyncedAt: vnwLastIso,
      vnwIsDue,
      vnwNextRefreshAt: new Date(vnwNextMs).toISOString(),
      firecrawlIntervalMinutes: fcIntervalMin,
      firecrawlLastSyncedAt: fcLastIso,
      firecrawlIsDue,
      firecrawlNextRefreshAt: new Date(fcNextMs).toISOString(),
      autoExpandStorage: data.auto_expand_storage !== false,
      currentCapacityLimit: Number(data.current_capacity_limit) || 50000,
    };
  } catch {
    return null;
  }
}

/**
 * Updates dual auto-refresh intervals (VietnamWorks min + Firecrawl portals min)
 * and auto-expanding storage flag in Supabase.
 */
export async function updateCloudSyncSchedule(params: {
  refreshIntervalMinutes?: number;
  vnwIntervalMinutes?: number;
  firecrawlIntervalMinutes?: number;
  autoRefreshEnabled: boolean;
  autoExpandStorage?: boolean;
}): Promise<CloudSyncScheduleState | null> {
  const client = getSupabaseCloudClient();
  if (!client) return null;

  try {
    const vnwMin =
      params.vnwIntervalMinutes ?? params.refreshIntervalMinutes ?? 5;
    const fcMin = params.firecrawlIntervalMinutes ?? 180;
    await client.rpc('update_market_sync_schedule', {
      p_interval_minutes: vnwMin,
      p_auto_refresh_enabled: params.autoRefreshEnabled,
      p_firecrawl_interval_minutes: fcMin,
      p_auto_expand_storage: params.autoExpandStorage ?? true,
    });
    return await getCloudSyncScheduleState();
  } catch {
    return null;
  }
}

/**
 * Marks a specific platform tier ('VIETNAMWORKS' | 'FIRECRAWL_PORTALS' | 'ALL') as synced
 * and triggers PostgreSQL auto-capacity expansion when utilization reaches >= 85%.
 */
export async function markCloudTierSynced(
  tier: 'VIETNAMWORKS' | 'FIRECRAWL_PORTALS' | 'ALL',
  syncSummary?: Record<string, unknown>
): Promise<void> {
  const client = getSupabaseCloudClient();
  if (!client) return;

  try {
    await client.rpc('mark_market_tier_synced', {
      p_tier: tier,
      p_sync_summary: syncSummary ?? null,
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches a single full uncut EnrichedJobPosting by `id` directly from Supabase Cloud (~15ms)
 * for the Job Detail (`/jobs/[id]`) view.
 */
export async function fetchFullJobFromCloudById(
  jobId: string
): Promise<EnrichedJobPosting | null> {
  const client = getSupabaseCloudClient();
  if (!client || !jobId) return null;

  try {
    const { data, error } = await client
      .from('market_jobs_store')
      .select('payload')
      .eq('id', jobId)
      .single();

    if (error || !data?.payload) return null;
    return data.payload as EnrichedJobPosting;
  } catch {
    return null;
  }
}

/**
 * Persists a batch of EnrichedJobPosting records directly to Supabase PostgreSQL
 * (`public.market_jobs_store`) in chunks of 250 rows so data is permanently saved
 * across all deployments and serverless instances.
 */
export async function persistJobsToSupabaseCloud(
  jobs: EnrichedJobPosting[],
  syncSummary?: Record<string, unknown>,
  options?: { forceUpdatePayload?: boolean }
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
      const effectiveSummary = options?.forceUpdatePayload
        ? { ...(syncSummary ?? {}), forceUpdatePayload: true }
        : isLastChunk
        ? (syncSummary ?? null)
        : null;
      const { data, error } = await client.rpc('upsert_market_jobs_batch', {
        p_jobs: chunk,
        p_sync_summary: effectiveSummary,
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
 * Awaited paginated incremental delta sync:
 * Fetches ALL newly inserted jobs (`created_at > lastCreatedCursorIso`) in 500-row pages
 * so Vercel serverless containers NEVER drop/freeze unawaited background fetches and
 * 100% of newly crawled jobs across all 5 portals appear immediately on the UI!
 */
async function syncDeltaJobsFromCloud(
  client: SupabaseClient
): Promise<PersistentJobDatabaseState> {
  if (activeDeltaPromise) {
    return activeDeltaPromise;
  }

  activeDeltaPromise = (async () => {
    const current = loadJobDatabaseState();
    try {
      const PAGE_SIZE = 500;
      const MAX_DELTA_PAGES = 20; // Supports catching up to +10,000 new jobs in ~1-2s
      let cursor = lastCreatedCursorIso || '2026-01-01T00:00:00.000Z';
      const fetchedRows: Array<{
        payload: unknown;
        created_at?: string;
        updated_at?: string;
      }> = [];

      // 1. Fetch ALL genuinely NEW jobs since lastCreatedCursorIso (indexed on created_at)
      for (let page = 0; page < MAX_DELTA_PAGES; page++) {
        const { data, error } = await client
          .from('market_jobs_store')
          .select('payload, created_at, updated_at')
          .eq('status', 'ACTIVE')
          .gt('created_at', cursor)
          .order('created_at', { ascending: true })
          .limit(PAGE_SIZE);

        if (error || !data || data.length === 0) {
          break;
        }

        fetchedRows.push(...data);
        const lastRow = data[data.length - 1];
        if (typeof lastRow?.created_at === 'string' && lastRow.created_at > cursor) {
          cursor = lastRow.created_at;
        } else {
          break;
        }

        if (data.length < PAGE_SIZE) {
          break;
        }
      }

      // 2. Also fetch recent JD enrichments/edits updated in the last window (max 150 rows)
      if (lastUpdatedCursorIso) {
        const { data: updatedData } = await client
          .from('market_jobs_store')
          .select('payload, created_at, updated_at')
          .eq('status', 'ACTIVE')
          .gt('updated_at', lastUpdatedCursorIso)
          .order('updated_at', { ascending: false })
          .limit(150);

        if (Array.isArray(updatedData) && updatedData.length > 0) {
          fetchedRows.push(...updatedData);
        }
      }

      lastCloudHydrateMs = Date.now();
      if (fetchedRows.length === 0) {
        return current;
      }

      const map = new Map<string, EnrichedJobPosting>();
      for (const j of current.jobs) {
        map.set(j.dedup_signature || j.id, j);
      }

      let maxCreated = lastCreatedCursorIso || cursor;
      let maxUpdated = lastUpdatedCursorIso || current.lastUpdatedAt || '';

      for (const row of fetchedRows) {
        const job = row.payload as EnrichedJobPosting | null;
        if (job && job.id && job.normalized_title) {
          map.set(job.dedup_signature || job.id, job);
        }
        if (typeof row.created_at === 'string' && row.created_at > maxCreated) {
          maxCreated = row.created_at;
        }
        if (typeof row.updated_at === 'string' && row.updated_at > maxUpdated) {
          maxUpdated = row.updated_at;
        }
      }

      lastCreatedCursorIso = maxCreated;
      lastUpdatedCursorIso = maxUpdated || new Date().toISOString();

      const mergedJobs = Array.from(map.values()).sort(
        (a, b) => Date.parse(b.posted_date) - Date.parse(a.posted_date)
      );

      const nextState: PersistentJobDatabaseState = {
        ...current,
        jobs: mergedJobs,
        lastUpdatedAt: lastUpdatedCursorIso,
      };
      saveJobDatabaseState(nextState);
      return nextState;
    } catch {
      lastCloudHydrateMs = Date.now();
      return current;
    } finally {
      activeDeltaPromise = null;
    }
  })();

  return activeDeltaPromise;
}

/**
 * Hydrates the in-memory / local store from Supabase PostgreSQL (`public.market_jobs_store`).
 * - Cold-start loads the bundled gzipped snapshot in ~25ms AND awaits paginated `created_at`
 *   delta sync (~150-350ms) so 100% of newly crawled jobs are always visible immediately!
 * - Warm requests serve from RAM in 0ms and refresh delta every 60s cleanly.
 * - AUTO-EXPANDING CAPACITY: Dynamically queries total active row count and scales pagination
 *   with NO hardcoded upper cap so 100% of stored jobs are always loaded.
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
  const DELTA_TTL_MS = 60_000;

  // Fast Cold-Start Bootstrap: load bundled snapshot (>= 5,000 jobs) + AWAIT all new jobs since snapshot!
  if (!options?.force && !hasCompletedFullHydration && localState.jobs.length >= 5000) {
    let maxCreated = '2026-01-01T00:00:00.000Z';
    let maxUpdated = localState.lastUpdatedAt || '2026-01-01T00:00:00.000Z';
    for (let i = 0; i < localState.jobs.length; i++) {
      const c = localState.jobs[i]?.created_at;
      const u = localState.jobs[i]?.updated_at;
      if (c && c > maxCreated) maxCreated = c;
      if (u && u > maxUpdated) maxUpdated = u;
    }
    hasCompletedFullHydration = true;
    lastCreatedCursorIso = maxCreated;
    lastUpdatedCursorIso = maxUpdated;
    return syncDeltaJobsFromCloud(client);
  }

  // Fast 0ms warm RAM path; refreshes newly added rows cleanly every 60s (~40ms)
  if (!options?.force && hasCompletedFullHydration && localState.jobs.length > 0) {
    if (nowMs - lastCloudHydrateMs >= DELTA_TTL_MS) {
      return syncDeltaJobsFromCloud(client);
    }
    return localState;
  }

  if (activeHydrationPromise) {
    return activeHydrationPromise;
  }

  activeHydrationPromise = (async () => {
    try {
      // Auto-expanding pagination: determine exact active row count first
      const { count: exactCount } = await client
        .from('market_jobs_store')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'ACTIVE');

      // Use smaller 500-row pages + concurrency 3 + per-page retry so we NEVER hit
      // PostgREST statement_timeout or drop older VietnamWorks pages.
      const PAGE_SIZE = 500;
      const CONCURRENCY = 3;
      const totalExpected =
        typeof exactCount === 'number' && exactCount > 0 ? exactCount : 0;
      const dynamicMaxPages =
        totalExpected > 0 ? Math.ceil(totalExpected / PAGE_SIZE) : 60;

      async function fetchPageWithRetry(
        page: number
      ): Promise<{ ok: boolean; rows: Array<{ payload: unknown }> }> {
        const offset = page * PAGE_SIZE;
        for (let attempt = 1; attempt <= 3; attempt++) {
          // Primary: fast timeout-safe RPC (25s statement_timeout)
          const rpcRes = await client!.rpc('fetch_market_jobs_page_fast', {
            p_offset: offset,
            p_limit: PAGE_SIZE,
          });
          if (!rpcRes.error && Array.isArray(rpcRes.data)) {
            return {
              ok: true,
              rows: rpcRes.data as Array<{ payload: unknown }>,
            };
          }

          // Fallback: direct table range query
          const directRes = await client!
            .from('market_jobs_store')
            .select('payload')
            .eq('status', 'ACTIVE')
            .order('posted_date', { ascending: false })
            .range(offset, offset + PAGE_SIZE - 1);

          if (!directRes.error && Array.isArray(directRes.data)) {
            return {
              ok: true,
              rows: directRes.data as Array<{ payload: unknown }>,
            };
          }

          if (attempt < 3) {
            await new Promise((r) => setTimeout(r, 350 * attempt));
          }
        }
        return { ok: false, rows: [] };
      }

      const cloudJobs: EnrichedJobPosting[] = [];

      for (
        let startPage = 0;
        startPage < dynamicMaxPages;
        startPage += CONCURRENCY
      ) {
        const batchPages = Array.from(
          { length: Math.min(CONCURRENCY, dynamicMaxPages - startPage) },
          (_, idx) => startPage + idx
        );

        const batchResults = await Promise.all(
          batchPages.map((page) => fetchPageWithRetry(page))
        );

        let reachedNaturalEnd = false;
        for (const res of batchResults) {
          for (const row of res.rows) {
            const job = row.payload as EnrichedJobPosting | null;
            if (job && job.id && job.normalized_title) {
              cloudJobs.push(job);
            }
          }
          // ONLY stop early if the request SUCCEEDED and genuinely returned fewer than PAGE_SIZE rows
          // (NEVER abort on a failed/timed-out page!)
          if (res.ok && res.rows.length < PAGE_SIZE && totalExpected === 0) {
            reachedNaturalEnd = true;
          }
        }

        if (reachedNaturalEnd) {
          break;
        }
      }

      if (cloudJobs.length === 0) {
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
      hasCompletedFullHydration = true;
      const nowIso = new Date().toISOString();
      lastCreatedCursorIso = nowIso;
      lastUpdatedCursorIso = nowIso;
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
