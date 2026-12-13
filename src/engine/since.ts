// "Time since" items: each check is one occurrence (a haircut, a migraine). How
// long it has been, the usual gap, and the longest run without one.
import { addDays, type DayKey, daysBetween } from './day';
import type { Check, Item, Run } from './tracker';

export interface SinceStats {
  /** Day of the last occurrence; null if there's none yet. */
  last: DayKey | null;
  lastAt: number | null;
  /** Whole days since the last occurrence (or, with none, since tracking started). */
  days: number;
  count: number;
  countThisYear: number;
  /** Average days between occurrences (needs two). */
  usualGap: number | null;
  shortestGap: Run | null;
  longestGap: Run | null;
  /** Do: days left until the reminder day (negative = overdue). null without a reminder. */
  dueIn: number | null;
  /** Avoid: the current run without it, and the longest one ever (the current run counts). */
  run: Run;
  record: Run;
  /** 0–1 for the ring: toward the due day / the usual gap (do), or toward the record (avoid). */
  progress: number;
  /** Past the reminder day (do). */
  overdue: boolean;
}

export function sinceStats(item: Pick<Item, 'aim' | 'target' | 'startDay'>, checks: Check[], today: DayKey): SinceStats {
  const days = [...new Set(checks.map((c) => c.day))].filter((d) => d <= today).sort();
  const last = days.length ? days[days.length - 1] : null;
  const lastAt = checks.length ? Math.max(...checks.map((c) => c.at)) : null;
  const since = daysBetween(last ?? item.startDay, today);

  const gaps: Run[] = [];
  for (let i = 1; i < days.length; i++) gaps.push({ length: daysBetween(days[i - 1], days[i]), from: days[i - 1], to: days[i] });
  const usualGap = gaps.length ? Math.round(gaps.reduce((s, g) => s + g.length, 0) / gaps.length) : null;
  const pick = (better: (a: Run, b: Run) => boolean) => gaps.reduce<Run | null>((m, g) => (!m || better(g, m) ? g : m), null);

  // Runs without it: from the start to the first one, between them, and from the last to today.
  const run: Run = { length: since, from: last ?? item.startDay, to: today };
  const first = days[0];
  const runs = [...gaps, run, ...(first && first > item.startDay ? [{ length: daysBetween(item.startDay, first), from: item.startDay, to: first }] : [])];
  const record = runs.reduce((m, r) => (r.length > m.length ? r : m), run);

  const dueIn = item.aim === 'do' && item.target > 0 && last ? item.target - since : null;
  const span = item.aim === 'avoid' ? Math.max(record.length, 1) : item.target > 0 ? item.target : (usualGap ?? 30);
  const year = today.slice(0, 4);

  return {
    last,
    lastAt,
    days: since,
    count: days.length,
    countThisYear: days.filter((d) => d.startsWith(year)).length,
    usualGap,
    shortestGap: pick((a, b) => a.length < b.length),
    longestGap: pick((a, b) => a.length > b.length),
    dueIn,
    run,
    record,
    progress: Math.max(0, Math.min(1, since / span)),
    overdue: dueIn !== null && dueIn < 0,
  };
}

/** The day a "do" item's reminder falls on, or null. */
export function sinceDueDay(item: Pick<Item, 'aim' | 'target'>, last: DayKey | null): DayKey | null {
  return item.aim === 'do' && item.target > 0 && last ? addDays(last, item.target) : null;
}

/** "18 days", "1 day", "Today". */
export function daysText(n: number): string {
  if (n <= 0) return 'Today';
  return `${n} day${n === 1 ? '' : 's'}`;
}

/** Bigger units for long spans: "3 weeks", "5 months", "1 year 2 months". */
export function spanText(n: number): string {
  if (n < 14) return daysText(n);
  if (n < 60) return `${Math.round(n / 7)} weeks`;
  if (n < 365) return `${Math.round(n / 30.4)} months`;
  const y = Math.floor(n / 365);
  const m = Math.round((n - y * 365) / 30.4);
  return `${y} year${y === 1 ? '' : 's'}${m ? ` ${m} month${m === 1 ? '' : 's'}` : ''}`;
}
