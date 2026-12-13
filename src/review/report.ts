// The weekly AI summary is written on your server (server/pb_hooks) from numbers the
// app computes; the app asks for one, reads the latest, and keeps a copy for offline.
import { readMeta, writeMeta } from '@/db/client';
import type { WeeklyInput } from '@/engine';
import { PbClient, PbError } from '@/sync/client';
import { getSession } from '@/sync/engine';

export interface WeeklyReport {
  through: string;
  body: string;
  model: string;
  created: string;
}

const CACHE = 'weekly_summary';

export function cachedReport(): WeeklyReport | null {
  try {
    const raw = readMeta(CACHE);
    return raw ? (JSON.parse(raw) as WeeklyReport) : null;
  } catch {
    return null;
  }
}

async function client() {
  const s = await getSession();
  if (!s) throw new Error('Sign in to your server (Settings → Sync) to use the AI summary.');
  return new PbClient(s.serverUrl, s.token);
}

/** Asks the server to write this week's summary now. */
export async function requestReport(input: WeeklyInput): Promise<WeeklyReport> {
  const pb = await client();
  try {
    const r = await pb.call<WeeklyReport>('POST', '/api/tracker/summary', { input }, 90_000);
    writeMeta(CACHE, JSON.stringify(r));
    return r;
  } catch (e) {
    if (e instanceof PbError && e.status === 404) throw new Error('Your server is older than this app. Upgrade it to use the AI summary.');
    throw e;
  }
}
