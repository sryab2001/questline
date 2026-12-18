// Family sharing, read live from the server (never copied into this phone's own lists).
import { addDays, type Check, type DayKey, type Item, type ItemSummary, summarize } from '@/engine';
import { toCheck, toItem } from '@/db/queries';
import { PbClient, type PbRecord } from '@/sync/client';
import { getSession, syncNow } from '@/sync/engine';
import { SYNC_TABLES, toLocal } from '@/sync/tables';
import type { CheckRow, ItemRow } from '@/db/actions';

export interface Share {
  id: string;
  listId: string;
  listName: string;
  ownerEmail: string;
  viewerEmail: string;
  /** I shared it (true) or it's shared with me (false). */
  mine: boolean;
}

export interface SharedItem {
  item: Item;
  checks: Check[];
  summary: ItemSummary;
}

/** Days of checks fetched for a shared list (enough for this week and recent streaks). */
export const SHARED_DAYS = 60;

const safeId = (id: string) => id.replace(/[^a-z0-9-]/gi, '');

async function session() {
  const s = await getSession();
  if (!s) throw new Error('Sign in first (Settings → Sync).');
  return { s, client: new PbClient(s.serverUrl, s.token) };
}

async function all(client: PbClient, collection: string, filter: string) {
  const out: PbRecord[] = [];
  for (let page = 1; ; page++) {
    const res = await client.list(collection, page, 500, filter);
    out.push(...res.items);
    if (page >= res.totalPages) return out;
  }
}

export async function loadShares(): Promise<{ mine: Share[]; withMe: Share[] }> {
  const { s, client } = await session();
  const rows = await all(client, 'shares', '');
  const shares = rows.map((r) => ({
    id: r.id,
    listId: String(r.list_id ?? ''),
    listName: String(r.list_name ?? ''),
    ownerEmail: String(r.owner_email ?? ''),
    viewerEmail: String(r.viewer_email ?? ''),
    mine: r.owner === s.userId,
  }));
  return { mine: shares.filter((x) => x.mine), withMe: shares.filter((x) => !x.mine) };
}

/** Shares one of my lists with another account on this server, by email. */
export async function shareList(listId: string, email: string) {
  // The server checks the list is mine, so it must have synced up first.
  await syncNow();
  const { client } = await session();
  await client.create('shares', { list_id: listId, viewer_email: email.trim().toLowerCase() });
}

/** Stops sharing (owner), or leaves a list shared with me (viewer). */
export async function removeShare(id: string) {
  const { client } = await session();
  await client.remove('shares', id);
}

const itemsTable = SYNC_TABLES.find((t) => t.name === 'items')!;
const checksTable = SYNC_TABLES.find((t) => t.name === 'checks')!;

/** A shared list's current items with their recent checks, summarised for `today`. */
export async function loadSharedList(share: Share, today: DayKey): Promise<{ name: string; items: SharedItem[] }> {
  const { client } = await session();
  const [list] = await all(client, 'lists', `id = "${safeId(share.listId)}"`);
  const itemRecs = (await all(client, 'items', `list_id = "${safeId(share.listId)}" && deleted_at = 0 && archived = false`)).sort(
    (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0),
  );
  const items = itemRecs.map((r) => toItem(toLocal(itemsTable, r) as unknown as ItemRow));
  const since = addDays(today, -SHARED_DAYS);
  const checks: Check[] = [];
  // Fetch in small groups so the filter stays short.
  for (let i = 0; i < items.length; i += 15) {
    const ids = items.slice(i, i + 15).map((it) => `item_id = "${safeId(it.id)}"`);
    const recs = await all(client, 'checks', `(${ids.join(' || ')}) && day >= "${since}" && deleted_at = 0`);
    checks.push(...recs.map((r) => toCheck(toLocal(checksTable, r) as unknown as CheckRow)));
  }
  return {
    name: String(list?.name ?? share.listName),
    items: items.map((item) => {
      const mine = checks.filter((c) => c.itemId === item.id);
      return { item, checks: mine, summary: summarize(item, mine, today) };
    }),
  };
}
