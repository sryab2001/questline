import { describe, expect, it } from 'vitest';

import type { Check, Item } from './tracker';
import { weeklyInput } from './weekly';

const item = (over: Partial<Item> = {}): Item => ({
  id: 'i1',
  name: 'Eye drops',
  note: '1 drop',
  kind: 'count',
  target: 2,
  period: 'day',
  days: 'daily',
  reminders: { times: [], every: null, after: null },
  startDay: '2026-11-20',
  archived: false,
  ...over,
});

const checks = (perDay: Record<string, number>, itemId = 'i1'): Check[] =>
  Object.entries(perDay).flatMap(([day, n]) => Array.from({ length: n }, (_, k) => ({ itemId, day, at: Date.parse(`${day}T08:00:00`) + k * 10 * 3_600_000, amount: 1 })));

describe('weekly summary input', () => {
  // Today is Sunday 13 Dec, so the week is the 7 full days 6–12 Dec.
  const today = '2026-12-13';
  const thisWeek = { '2026-12-06': 2, '2026-12-07': 2, '2026-12-08': 2, '2026-12-09': 1, '2026-12-10': 2, '2026-12-11': 2, '2026-12-12': 2 };
  const before = { '2026-11-29': 2, '2026-11-30': 2, '2026-12-01': 1, '2026-12-02': 1, '2026-12-03': 2 };

  it('compares the last 7 full days with the 7 before', () => {
    const w = weeklyInput([{ item: item(), checks: checks({ ...before, ...thisWeek }), list: 'Meds' }], today);
    expect(w.from).toBe('2026-12-06');
    expect(w.to).toBe('2026-12-12');
    const it0 = w.items[0];
    expect(it0.thisWeek).toBe('6/7 days kept (86%)');
    expect(it0.previousWeek).toBe('3/7 days kept (43%)');
    expect(it0.change).toBe('up 43 points from the week before');
    expect(it0.streak).toBe('3 days');
    expect(it0.checksPerDay).toBe(1.9);
    expect(it0.usualFirstCheck).toBe('08:00');
    expect(it0.usualLastCheck).toBe('18:00');
  });

  it('leaves out archived and not-yet-started items, and journal text unless allowed', () => {
    const journal = [{ day: '2026-12-10', mood: 4, energy: 3, text: 'Slept late' }];
    const tracked = [
      { item: item(), checks: [], list: 'Meds' },
      { item: item({ id: 'a', archived: true }), checks: [], list: 'Meds' },
      { item: item({ id: 'n', startDay: today }), checks: [], list: 'Habits' },
    ];
    const closed = weeklyInput(tracked, today, journal, false);
    expect(closed.items).toHaveLength(1);
    expect(closed.mood).toEqual({ averageMood: 4, averageEnergy: 3, daysRated: 1 });
    expect(closed.playerWriting).toBeUndefined();
    expect(weeklyInput(tracked, today, journal, true).playerWriting?.journal[0].text).toBe('Slept late');
  });
});
