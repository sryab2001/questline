import { describe, expect, it } from 'vitest';

import { addDays } from './day';
import { planReminders } from './reminders';
import { sinceStats } from './since';
import { safeLink, type Topic, topicStats } from './topics';
import { type Check, completion, dayStatus, type Item, parseReminders, scheduleText, streaks, summarize, totalsByDay, weekStart } from './tracker';

const item = (over: Partial<Item> = {}): Item => ({
  id: 'i1',
  name: 'Eye drops',
  note: '1 drop',
  kind: 'count',
  target: 1,
  aim: 'do',
  color: 'blue',
  icon: '',
  period: 'day',
  days: 'daily',
  reminders: { times: [], every: null, after: null },
  startDay: '2026-12-01',
  archived: false,
  ...over,
});

const checks = (perDay: Record<string, number>, itemId = 'i1'): Check[] =>
  Object.entries(perDay).flatMap(([day, n]) => Array.from({ length: n }, (_, k) => ({ itemId, day, at: Date.parse(`${day}T09:00:00`) + k * 3_600_000, amount: 1 })));

describe('day status', () => {
  const med = item({ target: 10 });
  it('separates done, partial, missed, pending and off days', () => {
    expect(dayStatus(med, '2026-12-02', 10, '2026-12-05')).toBe('done');
    expect(dayStatus(med, '2026-12-02', 4, '2026-12-05')).toBe('partial');
    expect(dayStatus(med, '2026-12-02', undefined, '2026-12-05')).toBe('missed');
    expect(dayStatus(med, '2026-12-05', 4, '2026-12-05')).toBe('pending');
    expect(dayStatus(med, '2026-11-30', 0, '2026-12-05')).toBe('off'); // before it started
    const mwf = item({ days: '1,3,5' });
    expect(dayStatus(mwf, '2026-12-01', 0, '2026-12-05')).toBe('off'); // a Tuesday
  });

  it('judges a screen-time limit by minutes, and a day without a reading counts neither way', () => {
    const phone = item({ kind: 'limit', target: 180 });
    expect(dayStatus(phone, '2026-12-02', 150, '2026-12-05')).toBe('done');
    expect(dayStatus(phone, '2026-12-02', 200, '2026-12-05')).toBe('missed');
    expect(dayStatus(phone, '2026-12-02', undefined, '2026-12-05')).toBe('none');
  });
});

describe('streaks', () => {
  it('counts the current run, keeps the longest with its dates, and today does not break it', () => {
    const med = item({ target: 2 });
    const t = totalsByDay(checks({ '2026-12-01': 2, '2026-12-02': 2, '2026-12-03': 2, '2026-12-04': 1, '2026-12-05': 2, '2026-12-06': 2, '2026-12-07': 0 }));
    const s = streaks(med, t, '2026-12-07');
    expect(s).toMatchObject({ unit: 'day', current: 2, currentFrom: '2026-12-05', longest: { length: 3, from: '2026-12-01', to: '2026-12-03' } });
    // Once today is done it counts.
    t.set('2026-12-07', 2);
    expect(streaks(med, t, '2026-12-07').current).toBe(3);
  });

  it('skips days that are not scheduled', () => {
    const mwf = item({ days: '1,3,5' }); // Mon 30 Nov is before start; Wed 2, Fri 4, Mon 7
    const t = totalsByDay(checks({ '2026-12-02': 1, '2026-12-04': 1, '2026-12-07': 1 }));
    expect(streaks(mwf, t, '2026-12-08')).toMatchObject({ current: 3, longest: { from: '2026-12-02', to: '2026-12-07' } });
  });

  it('counts weekly goals in weeks', () => {
    const gym = item({ period: 'week', target: 2, startDay: '2026-11-30' });
    // Week of 30 Nov: 2 sessions; week of 7 Dec: 1; week of 14 Dec: 2 so far.
    const t = totalsByDay(checks({ '2026-12-01': 1, '2026-12-03': 1, '2026-12-08': 1, '2026-12-14': 1, '2026-12-15': 1 }));
    const s = streaks(gym, t, '2026-12-16');
    expect(s).toMatchObject({ unit: 'week', current: 1, currentFrom: '2026-12-14', longest: { length: 1, from: '2026-11-30', to: '2026-12-06' } });
    expect(weekStart('2026-12-16')).toBe('2026-12-14');
  });
});

describe('completion and summary', () => {
  it('rates decided days only, over a window', () => {
    const med = item({ target: 2 });
    const t = totalsByDay(checks({ '2026-12-01': 2, '2026-12-02': 0, '2026-12-03': 2, '2026-12-04': 2 }));
    expect(completion(med, t, '2026-12-05')).toEqual({ kept: 3, total: 4, rate: 0.75 });
    expect(completion(med, t, '2026-12-05', 2)).toEqual({ kept: 1, total: 1, rate: 1 });
  });

  it('summarises today, the week and the last check', () => {
    const med = item({ target: 10 });
    const cs = checks({ '2026-12-07': 3 });
    const s = summarize(med, cs, '2026-12-07');
    expect(s).toMatchObject({ today: 3, progress: 3, goalMet: false, lastAt: Date.parse('2026-12-07T11:00:00') });
    expect(scheduleText(med)).toBe('10× a day, every day');
    expect(scheduleText(item({ period: 'week', target: 2 }))).toBe('2× a week');
    expect(scheduleText(item({ days: '1,3,5' }))).toBe('Mon, Wed, Fri');
  });

  it('reads reminder settings defensively', () => {
    expect(parseReminders('{"times":["09:00","9am"],"after":60,"every":{"minutes":60,"from":"09:00","to":"21:00"}}')).toEqual({
      times: ['09:00'],
      after: 60,
      every: { minutes: 60, from: '09:00', to: '21:00' },
    });
    expect(parseReminders('nonsense')).toEqual({ times: [], every: null, after: null });
  });
});

describe('reminder plan', () => {
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const now = new Date(2026, 11, 7, 14, 40); // 7 Dec, 14:40 local
  const today = local(now);

  it('reminds an hour after the last check, until the goal is met', () => {
    const med = item({ target: 10, reminders: { times: [], every: null, after: 60 } });
    const cs: Check[] = [{ itemId: 'i1', day: today, at: new Date(2026, 11, 7, 14, 30).getTime(), amount: 1 }];
    const plan = planReminders({ items: [med], checks: cs, now, dayOf: local });
    expect(plan).toHaveLength(1);
    expect(new Date(plan[0].at).getHours()).toBe(15);
    expect(plan[0].body).toBe('1 drop · 1/10 today · last at 14:30');

    const full = Array.from({ length: 10 }, (_, k) => ({ ...cs[0], at: cs[0].at - k * 60_000 }));
    expect(planReminders({ items: [med], checks: full, now, dayOf: local })).toHaveLength(0);
  });

  it('plans hourly slots between two times for the next days, skipping past ones and a met goal', () => {
    const blink = item({ id: 'b', name: 'Blink', note: '', reminders: { times: [], every: { minutes: 60, from: '09:00', to: '21:00' }, after: null } });
    const plan = planReminders({ items: [blink], checks: [], now, dayOf: local, horizonDays: 2 });
    // Today 15:00–21:00 (7 slots), tomorrow 09:00–21:00 (13 slots).
    expect(plan).toHaveLength(20);
    expect(new Date(plan[0].at).getHours()).toBe(15);

    const doneToday: Check[] = [{ itemId: 'b', day: today, at: now.getTime() - 1000, amount: 1 }];
    const after = planReminders({ items: [blink], checks: doneToday, now, dayOf: local, horizonDays: 2 });
    expect(after).toHaveLength(13);
    expect(local(new Date(after[0].at))).toBe(addDays(today, 1));
  });

  it('respects weekdays, caps the total, and ignores limit items', () => {
    const mwf = item({ id: 'm', days: '1,3,5', reminders: { times: ['08:00'], every: null, after: null } }); // 7 Dec is a Monday
    const phone = item({ id: 'p', kind: 'limit', target: 180, reminders: { times: ['08:00'] } });
    const plan = planReminders({ items: [mwf, phone], checks: [], now, dayOf: local, horizonDays: 8 });
    expect(plan.map((p) => local(new Date(p.at)))).toEqual(['2026-12-09', '2026-12-11', '2026-12-14']);
    expect(planReminders({ items: [mwf], checks: [], now, dayOf: local, horizonDays: 7, cap: 1 })).toHaveLength(1);
  });
});

describe('time since', () => {
  const since = (over: Partial<Item> = {}) => item({ kind: 'since', target: 30, startDay: '2026-01-01', ...over });
  const occ = (day: string): Check => ({ itemId: 'i1', at: Date.parse(`${day}T10:00:00Z`), day, amount: 1 });

  it('counts days since the last one, the usual gap and when it falls due', () => {
    const s = sinceStats(since(), [occ('2026-10-01'), occ('2026-10-29'), occ('2026-11-28')], '2026-12-13');
    expect(s.last).toBe('2026-11-28');
    expect(s.days).toBe(15);
    expect(s.usualGap).toBe(29);
    expect(s.shortestGap?.length).toBe(28);
    expect(s.longestGap).toMatchObject({ length: 30, from: '2026-10-29', to: '2026-11-28' });
    expect(s.dueIn).toBe(15);
    expect(s.overdue).toBe(false);
    expect(s.progress).toBeCloseTo(0.5);
  });

  it('is overdue past the reminder day', () => {
    const s = sinceStats(since({ target: 10 }), [occ('2026-11-28')], '2026-12-13');
    expect(s.dueIn).toBe(-5);
    expect(s.overdue).toBe(true);
  });

  it('keeps the longest run without it for "avoid" items, the current run included', () => {
    const s = sinceStats(since({ aim: 'avoid' }), [occ('2026-03-01'), occ('2026-03-10'), occ('2026-12-01')], '2026-12-13');
    expect(s.run).toMatchObject({ length: 12, from: '2026-12-01' });
    expect(s.record).toMatchObject({ length: 266, from: '2026-03-10', to: '2026-12-01' });
    expect(s.dueIn).toBeNull();
  });

  it('with nothing logged, counts from the start', () => {
    const s = sinceStats(since({ aim: 'avoid' }), [], '2026-01-11');
    expect(s.days).toBe(10);
    expect(s.record.length).toBe(10);
  });

  it('plans a daily reminder from the due day until it is logged', () => {
    const it = since({ target: 14, reminders: { times: ['18:00'], every: null, after: null } });
    const plan = planReminders({
      items: [it],
      checks: [occ('2026-11-28')],
      now: new Date(2026, 11, 11, 12, 0),
      dayOf: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      horizonDays: 4,
    });
    expect(plan.map((p) => new Date(p.at).getDate())).toEqual([12, 13, 14]);
    expect(plan[0].body).toBe('1 drop · 14 days since the last one');
  });
});

describe('topics', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  const t = (id: string, section: string, doneDaysAgo: number | null): Topic => ({
    id,
    itemId: 'i1',
    section,
    title: id,
    link: '',
    note: '',
    doneAt: doneDaysAgo === null ? null : now - doneDaysAgo * 86_400_000,
    reviewedAt: null,
    sortOrder: Number(id.slice(1)),
  });

  it('groups by section, counts progress and topics due for review', () => {
    const s = topicStats([t('t1', 'Arrays', 10), t('t2', 'Arrays', 2), t('t3', 'Graphs', null), t('t4', 'Graphs', null)], 7, now);
    expect(s.sections.map((x) => [x.name, x.done])).toEqual([
      ['Arrays', 2],
      ['Graphs', 0],
    ]);
    expect(s.done).toBe(2);
    expect(s.toReview).toBe(1);
    expect(s.perWeek).toBe(0.5);
    expect(s.finishAt).toBe(now + 4 * 7 * 86_400_000);
  });

  it('only keeps web links', () => {
    expect(safeLink('https://neetcode.io')).toBe('https://neetcode.io');
    expect(safeLink('intent://evil')).toBe('');
  });
});
