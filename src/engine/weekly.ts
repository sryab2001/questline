// The numbers behind the weekly summary: per item, how the last 7 full days went
// against the 7 before. The app computes everything; the AI only puts it into words.
import { addDays, type DayKey } from './day';
import { type Check, completionBetween, type Item, scheduleText, streaks, totalsByDay } from './tracker';

export interface WeeklyItem {
  name: string;
  list: string;
  schedule: string;
  note?: string;
  /** e.g. "6/7 days kept (86%)" */
  thisWeek: string;
  previousWeek: string;
  change: string;
  streak: string;
  longestStreak: string;
  /** Count items: checks per day on average, and the usual first / last check time. */
  checksPerDay?: number;
  usualFirstCheck?: string;
  usualLastCheck?: string;
  /** Limit items: average minutes per day. */
  averageMinutes?: number;
}

export interface WeeklyInput {
  period: 'week';
  from: DayKey;
  to: DayKey;
  items: WeeklyItem[];
  mood?: { averageMood: number | null; averageEnergy: number | null; daysRated: number };
  playerWriting?: { journal: { day: DayKey; text: string }[] };
}

const pct = (r: number | null) => (r === null ? 'n/a' : `${Math.round(r * 100)}%`);

/** Median of minutes-after-midnight, as "HH:MM". */
function usual(times: number[]) {
  if (!times.length) return undefined;
  const s = [...times].sort((a, b) => a - b);
  const m = s[Math.floor(s.length / 2)];
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function weeklyInput(
  tracked: { item: Item; checks: Check[]; list: string }[],
  today: DayKey,
  journal: { day: DayKey; mood: number; energy: number; text: string }[] = [],
  includeWriting = false,
): WeeklyInput {
  const to = addDays(today, -1);
  const from = addDays(to, -6);
  const prevTo = addDays(from, -1);

  const items = tracked
    .filter((t) => !t.item.archived && t.item.startDay <= to)
    .map(({ item, checks, list }): WeeklyItem => {
      const totals = totalsByDay(checks);
      const now = completionBetween(item, totals, today, from, to);
      const before = completionBetween(item, totals, today, addDays(prevTo, -6), prevTo);
      const unit = item.period === 'week' && item.kind === 'count' ? 'weeks' : 'days';
      const st = streaks(item, totals, today);
      const d = now.rate !== null && before.rate !== null ? Math.round((now.rate - before.rate) * 100) : null;
      const inWeek = checks.filter((c) => c.day >= from && c.day <= to);
      const out: WeeklyItem = {
        name: item.name,
        list,
        schedule: scheduleText(item),
        ...(item.note ? { note: item.note } : {}),
        thisWeek: `${now.kept}/${now.total} ${unit} kept (${pct(now.rate)})`,
        previousWeek: before.total ? `${before.kept}/${before.total} ${unit} kept (${pct(before.rate)})` : 'not tracked yet',
        change: d === null ? 'no earlier week to compare' : d === 0 ? 'same as the week before' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} points from the week before`,
        streak: `${st.current} ${st.unit}${st.current === 1 ? '' : 's'}`,
        longestStreak: st.longest ? `${st.longest.length} ${st.unit}s (${st.longest.from} to ${st.longest.to})` : 'none yet',
      };
      if (item.kind === 'limit') {
        const read = inWeek.map((c) => c.amount);
        if (read.length) out.averageMinutes = Math.round(read.reduce((a, b) => a + b, 0) / read.length);
      } else {
        out.checksPerDay = Math.round((inWeek.reduce((n, c) => n + c.amount, 0) / 7) * 10) / 10;
        const byDay = new Map<DayKey, number[]>();
        for (const c of inWeek) {
          const t = new Date(c.at);
          byDay.set(c.day, [...(byDay.get(c.day) ?? []), t.getHours() * 60 + t.getMinutes()]);
        }
        const firsts = [...byDay.values()].map((v) => Math.min(...v));
        const lasts = [...byDay.values()].map((v) => Math.max(...v));
        out.usualFirstCheck = usual(firsts);
        if (item.target > 1) out.usualLastCheck = usual(lasts);
      }
      return out;
    });

  const week = journal.filter((j) => j.day >= from && j.day <= to);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const moods = week.map((j) => j.mood).filter(Boolean);
  const energies = week.map((j) => j.energy).filter(Boolean);
  return {
    period: 'week',
    from,
    to,
    items,
    ...(moods.length || energies.length ? { mood: { averageMood: avg(moods), averageEnergy: avg(energies), daysRated: Math.max(moods.length, energies.length) } } : {}),
    ...(includeWriting && week.some((j) => j.text.trim())
      ? { playerWriting: { journal: week.filter((j) => j.text.trim()).map((j) => ({ day: j.day, text: j.text.trim().slice(0, 600) })) } }
      : {}),
  };
}
