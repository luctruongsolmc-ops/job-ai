import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createClient } from '@supabase/supabase-js';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

async function main() {
  const all = [];
  let offset = 0;
  while (true) {
    let rows = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data, error } = await sb.rpc('fetch_market_jobs_page_fast', {
        p_offset: offset,
        p_limit: 500,
      });
      if (!error && Array.isArray(data)) {
        rows = data;
        break;
      }
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
    if (!rows || rows.length === 0) break;
    for (const r of rows) {
      if (r.payload && r.payload.id) all.push(r.payload);
    }
    offset += rows.length;
    if (rows.length < 500) break;
  }

  const nowIso = new Date().toISOString();
  const state = { jobs: all, batches: [], history: [], lastUpdatedAt: nowIso };
  const serialized = JSON.stringify(state);
  const dataDir = path.resolve(process.cwd(), '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'jobintel-store.json'), serialized, 'utf-8');
  const gz = zlib.gzipSync(Buffer.from(serialized, 'utf-8'), { level: 9 });
  fs.writeFileSync(path.join(dataDir, 'jobintel-store.json.gz'), gz);
  console.log(`Refreshed snapshot: ${all.length} jobs, ${(gz.length / 1024 / 1024).toFixed(2)} MB gz`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
