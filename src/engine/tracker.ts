// What a tracked item asks for, how each day went, streaks and completion rates.
// Pure functions over plain data, so they're easy to test.
import { addDays, type DayKey, weekday } from './day';

export type ItemKind = 'count' | 'limit' | 'since' | 'topics';
export type Aim = 'do' | 'avoid';
export type Period = 'day' | 'week';

export interface Reminders {
  /** Fixed times, "HH:MM". */
  times?: string[];
  /** Every N minutes between two times ("blink / look away" hourly, 09:00–21:00). */
  every?: { minutes: number; from: string; to: string } | null;
  /** N minutes after the last check, until the day's goal is met (meds). */
  after?: number | null;
}

export interface Item {
  id: string;
  name: string;
  note: string;
  kind: ItemKind;
  /**
   * count: checks per period. limit: most minutes allowed per day.
   * since: remind after this many days (0 = never). topics: review after this many days (0 = off).
   */
  target: number;
  /** since items: do it regularly, or stay away from it. */
  aim: Aim;
  color: string;
  icon: string;
  period: Period;
  /** "daily" or weekdays "1,3,5" (0 = Sunday). */
  days: string;
  reminders: Reminders;
  startDay: DayKey;
  archived: boolean;
  /** Count items: units left (null/undefined = not tracked), units per check, refill warning in days. */
  stock?: number | null;
  perCheck?: number;
  lowDays?: number;
}

export interface Check {
  itemId: string;
  at: number;
  day: DayKey;
  amount: number;
}

export type DayStatus = 'done' | 'partial' | 'missed' | 'pending' | 'off' | 'none';

export function parseReminders(json: string): Reminders {
  try {
    const r = JSON.parse(json) as Reminders;
    return {
      times: Array.isArray(r.times) ? r.times.filter(isTime) : [],
      every:
        r.every && r.every.minutes >= 5 && isTime(r.every.from) && isTime(r.every.to)
          ? { minutes: Math.round(r.every.minutes), from: r.every.from, to: r.every.to }
          : null,
      after: typeof r.after === 'number' && r.after >= 5 ? Math.round(r.after) : null,
    };
  } catch {
    return { times: [], every: null, after: null };
  }
}

export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** "09:30" → 570. */
export const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export const hm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function weekdaysOf(days: string): number[] | null {
  if (days === 'daily') return null;
  const list = days
    .split(',')
    .map(Number)
    .filter((d) => d >= 0 && d <= 6);
  return list.length ? list : null;
}

/** Whether the item asks for anything on this day. Weekly items run every day of the week. */
export function scheduledOn(item: Pick<Item, 'period' | 'days' | 'startDay'>, day: DayKey): boolean {
  if (day < item.startDay) return false;
  if (item.period === 'week') return true;
  const list = weekdaysOf(item.days);
  return !list || list.includes(weekday(day));
}

/** Monday of the week the day falls in. */
export function weekStart(day: DayKey): DayKey {
  return addDays(day, -((weekday(day) + 6) % 7));
}

/** Sum of amounts per day for one item. */
export function totalsByDay(checks: Check[]): Map<DayKey, number> {
  const m = new Map<DayKey, number>();
  for (const c of checks) m.set(c.day, (m.get(c.day) ?? 0) + c.amount);
  return m;
}

/** How one day went. `total` is checks (or screen-time minutes for a limit item). */
export function dayStatus(item: Item, day: DayKey, total: number | undefined, today: DayKey): DayStatus {
  if (day > today || !scheduledOn(item, day)) return 'off';
  if (item.kind === 'since') return (total ?? 0) > 0 ? 'done' : 'off';
  if (item.kind === 'topics') return (total ?? 0) > 0 ? 'done' : day === today ? 'pending' : 'missed';
  if (item.kind === 'limit') {
    if (total === undefined) return 'none';
    if (total > item.target) return 'missed';
    return day === today ? 'pending' : 'done';
  }
  const n = total ?? 0;
  if (item.period === 'week') return n > 0 ? 'done' : day === today ? 'pending' : 'off';
  if (n >= item.target) return 'done';
  if (day === today) return 'pending';
  return n > 0 ? 'partial' : 'missed';
}

export interface Run {
  length: number;
  from: DayKey;
  to: DayKey;
}

export interface Streaks {
  unit: 'day' | 'week';
  current: number;
  /** Since when the current streak runs. */
  currentFrom: DayKey | null;
  longest: Run | null;
}

/** One unit (scheduled day, or week) and whether it counts. null = doesn't count either way. */
interface Unit {
  from: DayKey;
  to: DayKey;
  kept: boolean | null;
}

function units(item: Item, totals: Map<DayKey, number>, today: DayKey): Unit[] {
  const out: Unit[] = [];
  // A "time since" item has no goal per day; its runs are worked out in since.ts.
  if (item.kind === 'since') return out;
  if (item.period === 'week' && item.kind === 'count') {
    for (let w = weekStart(item.startDay); w <= today; w = addDays(w, 7)) {
      let sum = 0;
      for (let i = 0; i < 7; i++) sum += totals.get(addDays(w, i)) ?? 0;
      const end = addDays(w, 6);
      // The running week counts once it's met; until then it doesn't break anything.
      const kept = sum >= item.target ? true : end >= today ? null : false;
      out.push({ from: w, to: end, kept });
    }
    return out;
  }
  for (let d = item.startDay; d <= today; d = addDays(d, 1)) {
    const s = dayStatus(item, d, totals.get(d), today);
    if (s === 'off') continue;
    const kept = s === 'done' ? true : s === 'pending' || s === 'none' ? null : false;
    // A limit item under its limit so far today is on track; count it.
    out.push({ from: d, to: d, kept: item.kind === 'limit' && s === 'pending' ? true : kept });
  }
  return out;
}

export function streaks(item: Item, totals: Map<DayKey, number>, today: DayKey): Streaks {
  const unit = item.period === 'week' && item.kind === 'count' ? 'week' : 'day';
  let run: Run | null = null;
  let longest: Run | null = null;
  for (const u of units(item, totals, today)) {
    if (u.kept === null) continue;
    if (u.kept) {
      run = run ? { length: run.length + 1, from: run.from, to: u.to } : { length: 1, from: u.from, to: u.to };
      if (!longest || run.length > longest.length) longest = { ...run };
    } else {
      run = null;
    }
  }
  return { unit, current: run?.length ?? 0, currentFrom: run?.from ?? null, longest };
}

/** Share of kept units among those decided, over the last `days` days (or all time). */
export function completion(item: Item, totals: Map<DayKey, number>, today: DayKey, days?: number) {
  return completionBetween(item, totals, today, days ? addDays(today, -(days - 1)) : '', today);
}

/** Kept units (days, or weeks for weekly items) that end between from and to, judged as of today. */
export function completionBetween(item: Item, totals: Map<DayKey, number>, today: DayKey, from: DayKey | '', to: DayKey) {
  let kept = 0;
  let total = 0;
  for (const u of units(item, totals, today)) {
    if (u.to < from || u.to > to || u.kept === null) continue;
    total += 1;
    if (u.kept) kept += 1;
  }
  return { kept, total, rate: total ? kept / total : null };
}

export interface ItemSummary {
  today: number;
  /** This week's total, for weekly items. */
  week: number;
  /** The amount that counts against the target now (today, or this week). */
  progress: number;
  goalMet: boolean;
  lastAt: number | null;
  streaks: Streaks;
}

export function summarize(item: Item, checks: Check[], today: DayKey): ItemSummary {
  const totals = totalsByDay(checks);
  const todayTotal = totals.get(today) ?? 0;
  const ws = weekStart(today);
  let week = 0;
  for (let i = 0; i < 7; i++) week += totals.get(addDays(ws, i)) ?? 0;
  const progress = item.period === 'week' ? week : todayTotal;
  const goalMet =
    item.kind === 'limit' ? todayTotal <= item.target : item.kind === 'count' ? progress >= item.target : item.kind === 'topics' ? todayTotal > 0 : true;
  const lastAt = item.kind !== 'limit' && checks.length ? Math.max(...checks.map((c) => c.at)) : null;
  return { today: todayTotal, week, progress, goalMet, lastAt, streaks: streaks(item, totals, today) };
}

/** Plain-words schedule: "10× a day", "2× a week", "Mon, Wed, Fri". */
export function scheduleText(item: Pick<Item, 'kind' | 'target' | 'period' | 'days'> & { aim?: Aim }): string {
  if (item.kind === 'limit') return `Under ${item.target} min a day`;
  if (item.kind === 'since') {
    if (item.aim === 'avoid') return 'Counting days without it';
    return item.target > 0 ? `About every ${item.target} day${item.target === 1 ? '' : 's'}` : 'Time since the last one';
  }
  if (item.kind === 'topics') return item.target > 0 ? `Review after ${item.target} days` : 'Topics to learn';
  const times = item.target === 1 ? (item.period === 'week' ? 'Once a week' : 'Once') : `${item.target}× a ${item.period}`;
  if (item.period === 'week') return times;
  const list = weekdaysOf(item.days);
  const when = list ? list.map((d) => WEEKDAYS[d]).join(', ') : 'every day';
  return item.target === 1 ? (list ? when : 'Every day') : `${times}, ${when}`;
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
