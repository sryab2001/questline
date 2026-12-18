// Which reminders to schedule next. Android can't skip a repeating alarm once a goal
// is met, so the app schedules one-off reminders for the next few days and replans
// after every check, edit and app start.
import { addDays, type DayKey, daysBetween } from './day';
import { stockInfo } from './stock';
import { type Check, type Item, minutesOf, scheduledOn, weekStart } from './tracker';

export interface PlannedReminder {
  itemId: string;
  at: number;
  title: string;
  body: string;
  /** 'log': the evening Log nudge (a text box to log from the notification). 'refill': no buttons. */
  kind?: 'log' | 'refill';
}

/**
 * Refill reminders for meds with stock tracked: once a day, at the first reminder time
 * (or 10:00), on days when the units left would last `lowDays` or fewer days.
 */
export function refillReminders(item: Item, now: Date, horizonDays = 4): PlannedReminder[] {
  const s = stockInfo(item);
  if (!s || (!s.low && s.daysLeft !== null && s.daysLeft - horizonDays > (item.lowDays ?? 5))) return [];
  const time = item.reminders.times?.[0] ? minutesOf(item.reminders.times[0]) : 10 * 60;
  const out: PlannedReminder[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const base = new Date(now);
    base.setDate(base.getDate() + i);
    const when = at(base, time).getTime();
    if (when <= now.getTime()) continue;
    const left = s.daysLeft === null ? null : Math.max(0, s.daysLeft - i);
    if (left !== null && left > (item.lowDays ?? 5)) continue;
    out.push({
      itemId: `refill-${item.id}`,
      at: when,
      title: `Refill ${item.name}`,
      body: s.out && i === 0 ? 'Out of stock.' : left !== null ? `About ${left} day${left === 1 ? '' : 's'} left. Time to get more.` : 'Running low.',
      kind: 'refill',
    });
  }
  return out;
}

/** The evening "anything else you did today?" nudge, for the next few days. */
export function planLogNudges(time: string, now: Date, todayCount: number, horizonDays = 4): PlannedReminder[] {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return [];
  const out: PlannedReminder[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const base = new Date(now);
    base.setDate(base.getDate() + i);
    const when = at(base, minutesOf(time)).getTime();
    if (when <= now.getTime()) continue;
    const body =
      i === 0 && todayCount > 0 ? `You've logged ${todayCount} thing${todayCount === 1 ? '' : 's'} today. Anything else?` : 'Note down what you got done today.';
    out.push({ itemId: 'log-nudge', at: when, title: 'What did you do today?', body, kind: 'log' });
  }
  return out;
}

export interface PlanInput {
  items: Item[];
  /** Each item's checks for the current week (enough for today's and the week's progress), plus every check of "time since" items. */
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

/** A "do it regularly" item: one reminder a day at its time, from the day it falls due until it's logged. */
function sinceReminders(item: Item, checks: Check[], now: Date, dayOf: (d: Date) => DayKey, horizonDays: number): PlannedReminder[] {
  if (item.aim !== 'do' || item.target <= 0) return [];
  const days = checks.filter((c) => c.itemId === item.id).map((c) => c.day);
  if (!days.length) return [];
  const last = days.reduce((m, d) => (d > m ? d : m));
  const due = addDays(last, item.target);
  const time = minutesOf(item.reminders.times?.[0] ?? '09:00');
  const out: PlannedReminder[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const base = new Date(now);
    base.setDate(base.getDate() + i);
    const when = at(base, time);
    const day = dayOf(when);
    if (when.getTime() <= now.getTime() || day < due) continue;
    const n = daysBetween(last, day);
    out.push({ itemId: item.id, at: when.getTime(), title: item.name, body: [item.note, `${n} days since the last one`].filter(Boolean).join(' · ') });
  }
  return out;
}

export function planReminders({ items, checks, now, dayOf, horizonDays = 4, cap = 400 }: PlanInput): PlannedReminder[] {
  const nowMs = now.getTime();
  const today = dayOf(now);
  const out: PlannedReminder[] = [];

  for (const item of items) {
    if (item.archived) continue;
    if (item.kind === 'since') {
      out.push(...sinceReminders(item, checks, now, dayOf, horizonDays));
      continue;
    }
    if (item.kind !== 'count') continue;
    out.push(...refillReminders(item, now, horizonDays));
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
