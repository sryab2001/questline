import { describe, expect, it } from 'vitest';

import { SYNC_TABLES, toLocal, toRemote } from './tables';

const items = SYNC_TABLES.find((t) => t.name === 'items')!;
const base = { id: 'i1', createdAt: new Date(1), updatedAt: new Date(2), deletedAt: null, dirty: true, listId: 'l1', name: 'Eye drops', note: '', kind: 'count', target: 4 };

describe('stock in sync', () => {
  it('sends "not tracked" as -1 and keeps 0 as 0', () => {
    expect(toRemote(items, { ...base, stock: null }, 'u').stock).toBe(-1);
    expect(toRemote(items, { ...base, stock: 0 }, 'u').stock).toBe(0);
  });

  it('reads -1, a missing field, and 0 correctly', () => {
    const rec = (stock?: number) => ({ id: 'i1', updated: '', updated_at: 2, list_id: 'l1', name: 'x', kind: 'count', ...(stock === undefined ? {} : { stock }) });
    expect(toLocal(items, rec(-1)).stock).toBeNull();
    expect(toLocal(items, rec()).stock).toBeNull();
    expect(toLocal(items, rec(0)).stock).toBe(0);
    expect(toLocal(items, rec(12.5)).stock).toBe(12.5);
  });
});
