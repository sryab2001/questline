// Reads shared by screens, notifications and the widget.
import { and, asc, eq, gte, inArray, isNull, or } from 'drizzle-orm';

import { addDays, type Check, type DayKey, type Item, type LogEntry, parseReminders, type Topic } from '@/engine';

import { db } from './client';
import { checks, entries, items, journal, lists, settings, tags, topics } from './schema';
import type { CheckRow, EntryRow, ItemRow, TopicRow } from './actions';

export const settingsQuery = () => db.select().from(settings).where(eq(settings.id, 'settings'));
export const listsQuery = () => db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.sortOrder), asc(lists.createdAt));
export const itemsQuery = () => db.select().from(items).where(isNull(items.deletedAt)).orderBy(asc(items.sortOrder), asc(items.createdAt));
export const checksQuery = () => db.select().from(checks).where(isNull(checks.deletedAt)).orderBy(asc(checks.at));
export const topicsQuery = () => db.select().from(topics).where(isNull(topics.deletedAt)).orderBy(asc(topics.sortOrder), asc(topics.createdAt));
export const tagsQuery = () => db.select().from(tags).where(isNull(tags.deletedAt)).orderBy(asc(tags.sortOrder), asc(tags.createdAt));
export const entriesQuery = () => db.select().from(entries).where(isNull(entries.deletedAt)).orderBy(asc(entries.at));
export const journalQuery = () => db.select().from(journal).where(isNull(journal.deletedAt));

export function toItem(r: ItemRow): Item {
  return {
    id: r.id,
    name: r.name,
    note: r.note,
    kind: r.kind,
    target: r.target,
    aim: r.aim,
    color: r.color,
    icon: r.icon,
    period: r.period,
    days: r.days,
    reminders: parseReminders(r.remindersJson),
    startDay: r.startDay,
    archived: r.archived,
    stock: r.stock,
    perCheck: r.perCheck,
    lowDays: r.lowDays,
  };
}

export const toTopic = (r: TopicRow): Topic => ({
  id: r.id,
  itemId: r.itemId,
  section: r.section,
  title: r.title,
  link: r.link,
  note: r.note,
  doneAt: r.doneAt,
  reviewedAt: r.reviewedAt,
  sortOrder: r.sortOrder,
});

export const toEntry = (r: EntryRow): LogEntry => ({ id: r.id, at: r.at, day: r.day, text: r.text, tagId: r.tagId, amount: r.amount, unit: r.unit });

export const toCheck = (r: CheckRow): Check => ({ itemId: r.itemId, at: r.at, day: r.day, amount: r.amount });

/** Active items and the last ~2 weeks of checks (all of them for "time since" items): enough for today, this week and reminders. */
export async function loadRecent(today: DayKey) {
  const rows = await db.select().from(items).where(and(isNull(items.deletedAt), eq(items.archived, false))).orderBy(asc(items.sortOrder));
  const sinceIds = rows.filter((r) => r.kind === 'since').map((r) => r.id);
  const recent = await db
    .select()
    .from(checks)
    .where(and(isNull(checks.deletedAt), or(gte(checks.day, addDays(today, -14)), sinceIds.length ? inArray(checks.itemId, sinceIds) : undefined)));
  const listRows = await listsQuery();
  return { lists: listRows, items: rows, checks: recent.map(toCheck) };
}
