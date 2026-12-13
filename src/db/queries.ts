// Reads shared by screens, notifications and the widget.
import { and, asc, eq, gte, isNull } from 'drizzle-orm';

import { addDays, type Check, type DayKey, type Item, parseReminders } from '@/engine';

import { db } from './client';
import { checks, items, journal, lists, settings } from './schema';
import type { CheckRow, ItemRow } from './actions';

export const settingsQuery = () => db.select().from(settings).where(eq(settings.id, 'settings'));
export const listsQuery = () => db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.sortOrder), asc(lists.createdAt));
export const itemsQuery = () => db.select().from(items).where(isNull(items.deletedAt)).orderBy(asc(items.sortOrder), asc(items.createdAt));
export const checksQuery = () => db.select().from(checks).where(isNull(checks.deletedAt)).orderBy(asc(checks.at));
export const journalQuery = () => db.select().from(journal).where(isNull(journal.deletedAt));

export function toItem(r: ItemRow): Item {
  return {
    id: r.id,
    name: r.name,
    note: r.note,
    kind: r.kind,
    target: r.target,
    period: r.period,
    days: r.days,
    reminders: parseReminders(r.remindersJson),
    startDay: r.startDay,
    archived: r.archived,
  };
}

export const toCheck = (r: CheckRow): Check => ({ itemId: r.itemId, at: r.at, day: r.day, amount: r.amount });

/** Active items and the last ~2 weeks of checks: enough for today, this week and reminders. */
export async function loadRecent(today: DayKey) {
  const rows = await db.select().from(items).where(and(isNull(items.deletedAt), eq(items.archived, false))).orderBy(asc(items.sortOrder));
  const recent = await db
    .select()
    .from(checks)
    .where(and(isNull(checks.deletedAt), gte(checks.day, addDays(today, -14))));
  const listRows = await listsQuery();
  return { lists: listRows, items: rows, checks: recent.map(toCheck) };
}
