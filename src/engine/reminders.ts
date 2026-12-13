// Which reminders to schedule next. Android can't skip a repeating alarm once a goal
// is met, so the app schedules one-off reminders for the next few days and replans
// after every check, edit and app start.
import type { DayKey } from './day';
import { type Check, type Item, minutesOf, scheduledOn, weekStart } from './tracker';

export interface PlannedReminder {
  itemId: string;
  at: number;
  title: string;
  body: string;
}

export interface PlanInput {
  items: Item[];
  /** Each item's checks for the current week (enough for today's and the week's progress). */
  checks: Check[];
  now: Date;
  /** Day key of an instant (reset hour applied). */
  dayOf: (d: Date) => DayKey;
  horizonDays?: number;
  /** Android allows ~500 alarms per app; stay well under it. */
  cap?: number;
}

const at = (base: Date, minutes: number) => {
  const d = new Date(base);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
};

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function planReminders({ items, checks, now, dayOf, horizonDays = 4, cap = 400 }: PlanInput): PlannedReminder[] {
  const nowMs = now.getTime();
  const today = dayOf(now);
  const out: PlannedReminder[] = [];

  for (const item of items) {
    if (item.archived || item.kind !== 'count') continue;
    const r = item.reminders;
    const mine = checks.filter((c) => c.itemId === item.id);
    const progressOn = (day: DayKey) =>
      item.period === 'week'
        ? mine.filter((c) => weekStart(c.day) === weekStart(day) && c.day <= day).reduce((s, c) => s + c.amount, 0)
        : mine.filter((c) => c.day === day).reduce((s, c) => s + c.amount, 0);
    const todayChecks = mine.filter((c) => c.day === today);
    const lastToday = todayChecks.length ? Math.max(...todayChecks.map((c) => c.at)) : null;
    const afterDue = r.after && lastToday !== null ? lastToday + r.after * 60_000 : null;
    const seen = new Set<number>();

    const add = (when: number, kind: 'time' | 'every' | 'after') => {
      if (when <= nowMs) return;
      const day = dayOf(new Date(when));
      if (!scheduledOn(item, day)) return;
      // Only today's progress is known; future days start from zero (a week carries over).
      const done = day === today || item.period === 'week' ? progressOn(day) : 0;
      if (done >= item.target) return;
      // An "every" slot inside the after-last-check wait is redundant.
      if (kind === 'every' && afterDue && day === today && when < afterDue) return;
      const minute = Math.floor(when / 60_000);
      if (seen.has(minute)) return;
      seen.add(minute);
      const progress = item.period === 'week' ? `${done}/${item.target} this week` : day === today ? `${done}/${item.target} today` : '';
      const last = day === today && lastToday ? `last at ${clock(lastToday)}` : '';
      out.push({
        itemId: item.id,
        at: when,
        title: item.name,
        body: [item.note, progress, last].filter(Boolean).join(' · ') || 'Time for this one.',
      });
    };

    if (afterDue) add(afterDue, 'after');
    for (let i = 0; i < horizonDays; i++) {
      const base = new Date(now);
      base.setDate(base.getDate() + i);
      for (const t of r.times ?? []) add(at(base, minutesOf(t)).getTime(), 'time');
      if (r.every) {
        const from = minutesOf(r.every.from);
        const to = minutesOf(r.every.to);
        for (let m = from; m <= to; m += r.every.minutes) add(at(base, m).getTime(), 'every');
      }
    }
  }

  return out.sort((a, b) => a.at - b.at).slice(0, cap);
}
