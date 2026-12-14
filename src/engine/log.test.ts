import { describe, expect, it } from 'vitest';

import { amountText, habitCandidates, lastTimes, type LogEntry, periodStats, suggestions, usualPerDay } from './log';

let n = 0;
const e = (day: string, text: string, over: Partial<LogEntry> = {}): LogEntry => ({
  id: `e${n++}`,
  at: Date.parse(`${day}T10:00:00Z`) + n,
  day,
  text,
  tagId: '',
  amount: null,
  unit: '',
  ...over,
});

describe('log', () => {
  const all = [
    e('2026-12-08', 'Walk', { tagId: 'health', amount: 3, unit: 'km' }),
    e('2026-12-09', 'walk ', { tagId: 'health', amount: 4.2, unit: 'km' }),
    e('2026-12-10', 'Cooked lunch', { tagId: 'home' }),
    e('2026-12-12', 'Walk', { tagId: 'health', amount: 2.5, unit: 'km' }),
    e('2026-12-12', 'Paid EB bill', { tagId: 'money', amount: 1240, unit: '₹' }),
    e('2026-12-13', 'Walk', { tagId: 'health', amount: 4, unit: 'km' }),
    e('2026-12-13', 'Called Chithi', { tagId: 'family' }),
  ];

  it('suggests what you log most, latest spelling first', () => {
    const s = suggestions(all, '2026-12-14');
    expect(s[0]).toEqual({ text: 'Walk', tagId: 'health', unit: 'km', count: 4 });
    expect(s).toHaveLength(4);
  });

  it('totals a period per day and per tag, with amounts per unit', () => {
    const p = periodStats(all, '2026-12-08', '2026-12-14');
    expect(p.total).toBe(7);
    expect(p.days.map((d) => d.count)).toEqual([1, 1, 1, 0, 2, 2, 0]);
    expect(p.busiest).toEqual({ day: '2026-12-12', count: 2 });
    expect(p.tags[0]).toEqual({ tagId: 'health', count: 4, sums: { km: 13.7 } });
    expect(p.tags.find((t) => t.tagId === 'money')?.sums).toEqual({ '₹': 1240 });
  });

  it('averages the days before today', () => {
    expect(usualPerDay(all, '2026-12-14', 7)).toBe(1);
  });

  it('answers "when did I last" with the usual gap', () => {
    expect(lastTimes(all, 'wal')).toEqual([{ text: 'Walk', last: '2026-12-13', count: 4, usualGap: 2 }]);
    expect(lastTimes(all, '  ')).toEqual([]);
  });

  it('offers frequent untracked things as habits', () => {
    expect(habitCandidates(all, '2026-12-08', '2026-12-14', [])).toEqual([{ text: 'Walk', count: 4 }]);
    expect(habitCandidates(all, '2026-12-08', '2026-12-14', ['walk'])).toEqual([]);
  });

  it('writes amounts with their unit', () => {
    expect(amountText(3.25, 'km')).toBe('3.25 km');
    expect(amountText(1240, '₹')).toMatch(/^₹1.?240$/);
    expect(amountText(5, '')).toBe('5');
  });
});

describe('evening log nudge', () => {
  it('plans the next evenings, counting today', async () => {
    const { planLogNudges } = await import('./reminders');
    const now = new Date(2026, 11, 14, 18, 0);
    const plan = planLogNudges('20:30', now, 3, 3);
    expect(plan).toHaveLength(3);
    expect(new Date(plan[0].at).getHours()).toBe(20);
    expect(plan[0].body).toMatch(/3 things today/);
    expect(plan[1].body).toMatch(/Note down/);
    expect(planLogNudges('20:30', new Date(2026, 11, 14, 21, 0), 0, 3)).toHaveLength(2);
    expect(planLogNudges('bad', now, 0)).toEqual([]);
  });
});
