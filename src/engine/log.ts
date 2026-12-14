// Log pages: a done list. Quick-pick suggestions from what you log often, totals per
// period and per tag, and "when did I last…".
import { addDays, type DayKey, daysBetween } from './day';

export interface LogEntry {
  id: string;
  at: number;
  day: DayKey;
  text: string;
  tagId: string;
  amount: number | null;
  unit: string;
}

/** Entries count as the same thing when their text matches, ignoring case and spaces. */
export const sameKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

export interface Suggestion {
  text: string;
  tagId: string;
  unit: string;
  count: number;
}

/** What you log most (recent use weighs more), for one-tap chips. */
export function suggestions(entries: LogEntry[], today: DayKey, limit = 8): Suggestion[] {
  const since = addDays(today, -90);
  const groups = new Map<string, Suggestion & { score: number; lastAt: number }>();
  for (const e of entries) {
    if (e.day < since || !e.text.trim()) continue;
    const k = sameKey(e.text);
    const weight = 1 + Math.max(0, 30 - daysBetween(e.day, today)) / 30;
    const g = groups.get(k);
    if (!g) groups.set(k, { text: e.text.trim(), tagId: e.tagId, unit: e.unit, count: 1, score: weight, lastAt: e.at });
    else {
      g.count += 1;
      g.score += weight;
      // The latest entry decides the label, tag and unit.
      if (e.at > g.lastAt) Object.assign(g, { text: e.text.trim(), tagId: e.tagId, unit: e.unit, lastAt: e.at });
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.score - a.score || b.lastAt - a.lastAt)
    .slice(0, limit)
    .map(({ text, tagId, unit, count }) => ({ text, tagId, unit, count }));
}

export interface TagTotal {
  tagId: string;
  count: number;
  /** Amount totals per unit ("km" → 18.4). */
  sums: Record<string, number>;
}

export interface PeriodStats {
  total: number;
  /** Count per day, from → to. */
  days: { day: DayKey; count: number }[];
  busiest: { day: DayKey; count: number } | null;
  tags: TagTotal[];
}

export function periodStats(entries: LogEntry[], from: DayKey, to: DayKey): PeriodStats {
  const inRange = entries.filter((e) => e.day >= from && e.day <= to);
  const perDay = new Map<DayKey, number>();
  for (const e of inRange) perDay.set(e.day, (perDay.get(e.day) ?? 0) + 1);
  const days: PeriodStats['days'] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ day: d, count: perDay.get(d) ?? 0 });
  const busiest = days.reduce<PeriodStats['busiest']>((m, d) => (d.count > 0 && (!m || d.count > m.count) ? d : m), null);
  const tags = new Map<string, TagTotal>();
  for (const e of inRange) {
    const t = tags.get(e.tagId) ?? { tagId: e.tagId, count: 0, sums: {} };
    t.count += 1;
    if (e.amount !== null && e.amount !== 0) t.sums[e.unit] = Math.round(((t.sums[e.unit] ?? 0) + e.amount) * 100) / 100;
    tags.set(e.tagId, t);
  }
  return { total: inRange.length, days, busiest, tags: [...tags.values()].sort((a, b) => b.count - a.count) };
}

/** Average entries a day over the `days` days before today (days with none count as 0). */
export function usualPerDay(entries: LogEntry[], today: DayKey, days = 14): number {
  const from = addDays(today, -days);
  const n = entries.filter((e) => e.day >= from && e.day < today).length;
  return Math.round((n / days) * 10) / 10;
}

export interface LastTime {
  text: string;
  last: DayKey;
  count: number;
  usualGap: number | null;
}

/** For each distinct thing matching the query: when it was last done, how often, and the usual gap. */
export function lastTimes(entries: LogEntry[], query: string, limit = 20): LastTime[] {
  const q = sameKey(query);
  if (!q) return [];
  const groups = new Map<string, { text: string; days: Set<DayKey>; lastAt: number }>();
  for (const e of entries) {
    const k = sameKey(e.text);
    if (!k.includes(q)) continue;
    const g = groups.get(k) ?? { text: e.text.trim(), days: new Set<DayKey>(), lastAt: 0 };
    g.days.add(e.day);
    if (e.at > g.lastAt) Object.assign(g, { text: e.text.trim(), lastAt: e.at });
    groups.set(k, g);
  }
  return [...groups.values()]
    .sort((a, b) => b.lastAt - a.lastAt)
    .slice(0, limit)
    .map((g) => {
      const d = [...g.days].sort();
      const gap = d.length > 1 ? Math.round(daysBetween(d[0], d[d.length - 1]) / (d.length - 1)) : null;
      return { text: g.text, last: d[d.length - 1], count: d.length, usualGap: gap };
    });
}

/** Things logged at least `min` times in the range that aren't tracked yet: candidates for a habit. */
export function habitCandidates(entries: LogEntry[], from: DayKey, to: DayKey, tracked: string[], min = 4): { text: string; count: number }[] {
  const have = new Set(tracked.map(sameKey));
  const counts = new Map<string, { text: string; count: number }>();
  for (const e of entries) {
    if (e.day < from || e.day > to) continue;
    const k = sameKey(e.text);
    if (have.has(k)) continue;
    const c = counts.get(k) ?? { text: e.text.trim(), count: 0 };
    c.count += 1;
    counts.set(k, c);
  }
  return [...counts.values()].filter((c) => c.count >= min).sort((a, b) => b.count - a.count);
}

/** "3.2 km", "₹1,240", "45 min". Currency symbols go in front. */
export function amountText(amount: number, unit: string): string {
  const n = Number.isInteger(amount) ? amount.toLocaleString() : amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (!unit) return n;
  return /^[₹$€£¥]$/.test(unit) ? `${unit}${n}` : `${n} ${unit}`;
}

export interface LogWeek {
  thingsDone: number;
  weekBefore: number;
  byTag: { tag: string; count: number; totals: string[] }[];
  mostOften: { text: string; count: number }[];
  busiestDay: { day: DayKey; count: number } | null;
}

/** The week from..to of a done list, for the weekly summary. */
export function logWeek(entries: LogEntry[], from: DayKey, to: DayKey, tagName: (id: string) => string): LogWeek | undefined {
  const p = periodStats(entries, from, to);
  if (!p.total) return undefined;
  const counts = new Map<string, { text: string; count: number }>();
  for (const e of entries) {
    if (e.day < from || e.day > to) continue;
    const c = counts.get(sameKey(e.text)) ?? { text: e.text.trim(), count: 0 };
    c.count += 1;
    counts.set(sameKey(e.text), c);
  }
  return {
    thingsDone: p.total,
    weekBefore: periodStats(entries, addDays(from, -7), addDays(from, -1)).total,
    byTag: p.tags.map((t) => ({ tag: t.tagId ? tagName(t.tagId) : 'No tag', count: t.count, totals: Object.entries(t.sums).map(([u, v]) => amountText(v, u)) })),
    mostOften: [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    busiestDay: p.busiest,
  };
}
