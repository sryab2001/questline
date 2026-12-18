import { describe, expect, it } from 'vitest';

import { stockInfo, stockText } from './stock';
import type { Item } from './tracker';

const med = (over: Partial<Item> = {}): Item => ({
  id: 'm',
  name: 'Eye drops',
  note: '',
  kind: 'count',
  target: 4,
  aim: 'do',
  color: 'blue',
  icon: '',
  period: 'day',
  days: 'daily',
  reminders: { times: [], every: null, after: null },
  startDay: '2026-12-01',
  archived: false,
  stock: 20,
  perCheck: 1,
  lowDays: 5,
  ...over,
});

describe('med stock', () => {
  it('is off when not tracked', () => {
    expect(stockInfo(med({ stock: null }))).toBeNull();
    expect(stockInfo(med({ kind: 'since' }))).toBeNull();
  });

  it('works out days left at the goal', () => {
    const s = stockInfo(med())!;
    expect(s.daysLeft).toBe(5);
    expect(s.low).toBe(true);
    expect(stockText(s)).toBe('20 left · about 5 days');
    expect(stockInfo(med({ stock: 60 }))!.low).toBe(false);
  });

  it('counts only scheduled weekdays, weekly goals and doses per check', () => {
    expect(stockInfo(med({ target: 1, days: '1,3,5', stock: 6 }))!.daysLeft).toBe(14);
    expect(stockInfo(med({ target: 7, period: 'week', stock: 10 }))!.daysLeft).toBe(10);
    expect(stockInfo(med({ target: 2, perCheck: 2, stock: 8 }))!.daysLeft).toBe(2);
  });

  it('is out when less than one dose is left', () => {
    const s = stockInfo(med({ stock: 0.5 }))!;
    expect(s.out).toBe(true);
    expect(stockText(s)).toBe('Out of stock');
  });
});

describe('refill reminders', () => {
  it('reminds daily once the stock would run low, and not before', async () => {
    const { refillReminders } = await import('./reminders');
    const now = new Date(2026, 11, 18, 8, 0);
    expect(refillReminders(med({ stock: 200 }), now)).toEqual([]);
    const plan = refillReminders(med({ stock: 24, reminders: { times: ['09:00'], every: null, after: null } }), now);
    // 24 units at 4 a day = 6 days; low from 5 days left, so from tomorrow.
    expect(plan.map((p) => new Date(p.at).getDate())).toEqual([19, 20, 21]);
    expect(plan[0]).toMatchObject({ itemId: 'refill-m', title: 'Refill Eye drops', body: 'About 5 days left. Time to get more.', kind: 'refill' });
    expect(new Date(plan[0].at).getHours()).toBe(9);
  });
});
