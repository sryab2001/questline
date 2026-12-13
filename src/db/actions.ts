// Every write the app makes. Each one marks the row dirty (for sync) and then runs
// the after-change effects: replan reminders, redraw the widget, queue a sync.
import { and, desc, eq, isNull } from 'drizzle-orm';

import { dayKey, type DayKey, type ItemKind, type Period, type Reminders } from '@/engine';
import { uuidv7 } from '@/lib/uuid';

import { db } from './client';
import { checks, items, journal, lists, settings } from './schema';

type Effect = () => void;
let effect: Effect = () => {};
/** Registered once at startup (src/effects.ts), to keep this module free of UI imports. */
export function onDataChanged(fn: Effect) {
  effect = fn;
}

const stamps = () => {
  const now = new Date();
  return { createdAt: now, updatedAt: now, dirty: true };
};
const touched = () => ({ updatedAt: new Date(), dirty: true });

// ---------- settings ----------

export type SettingsRow = typeof settings.$inferSelect;

/** Creates the settings row on a fresh install. */
export async function ensureSettings() {
  const [row] = await db.select().from(settings).where(eq(settings.id, 'settings'));
  if (!row) {
    // Clean and dated at 0, so a signed-in device's server copy wins on the first pull.
    await db.insert(settings).values({
      id: 'settings',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      dirty: false,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }
}

/** The starting lists, created from the empty home screen (not on install, so a
 * phone that then signs in doesn't end up with a second "Habits" and "Meds"). */
export async function addStarterLists() {
  const anyList = await db.select({ id: lists.id }).from(lists).where(isNull(lists.deletedAt)).limit(1);
  if (anyList.length) return;
  await db.insert(lists).values([
    { id: uuidv7(), ...stamps(), name: 'Habits', sortOrder: 0 },
    { id: uuidv7(), ...stamps(), name: 'Meds', sortOrder: 1 },
  ]);
  effect();
}

export async function getSettings(): Promise<SettingsRow> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 'settings'));
  return row;
}

export async function updateSettings(patch: Partial<Pick<SettingsRow, 'resetHour' | 'aiReport' | 'aiReadsWriting' | 'playerName' | 'timeZone'>>) {
  await db.update(settings).set({ ...patch, ...touched() }).where(eq(settings.id, 'settings'));
  effect();
}

/** Today's day key, with the reset hour applied. */
export async function todayKey(at = new Date()): Promise<DayKey> {
  const s = await getSettings();
  return dayKey(at, s?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, s?.resetHour ?? 0);
}

// ---------- lists ----------

export type ListRow = typeof lists.$inferSelect;

export async function addList(name: string) {
  const all = await db.select({ sortOrder: lists.sortOrder }).from(lists).where(isNull(lists.deletedAt));
  const id = uuidv7();
  await db.insert(lists).values({ id, ...stamps(), name: name.trim() || 'List', sortOrder: all.length ? Math.max(...all.map((l) => l.sortOrder)) + 1 : 0 });
  effect();
  return id;
}

export async function renameList(id: string, name: string) {
  await db.update(lists).set({ name: name.trim() || 'List', ...touched() }).where(eq(lists.id, id));
  effect();
}

/** Saves a new order (ids first to last). */
export async function reorderLists(ids: string[]) {
  for (const [i, id] of ids.entries()) await db.update(lists).set({ sortOrder: i, ...touched() }).where(eq(lists.id, id));
  effect();
}

/** Deletes a list and everything in it (history included). */
export async function deleteList(id: string) {
  const now = new Date();
  const inside = await db.select({ id: items.id }).from(items).where(and(eq(items.listId, id), isNull(items.deletedAt)));
  for (const it of inside) await deleteItemRows(it.id, now);
  await db.update(lists).set({ deletedAt: now, ...touched() }).where(eq(lists.id, id));
  effect();
}

// ---------- items ----------

export type ItemRow = typeof items.$inferSelect;

export interface ItemInput {
  listId: string;
  name: string;
  note: string;
  kind: ItemKind;
  target: number;
  period: Period;
  days: string;
  reminders: Reminders;
}

export async function saveItem(id: string | null, input: ItemInput) {
  const values = {
    listId: input.listId,
    name: input.name.trim(),
    note: input.note.trim(),
    kind: input.kind,
    target: Math.max(1, Math.round(input.target)),
    period: input.kind === 'limit' ? ('day' as const) : input.period,
    days: input.period === 'week' || input.kind === 'limit' ? 'daily' : input.days,
    remindersJson: JSON.stringify(input.reminders),
  };
  if (id) {
    await db.update(items).set({ ...values, ...touched() }).where(eq(items.id, id));
  } else {
    id = uuidv7();
    const inList = await db.select({ sortOrder: items.sortOrder }).from(items).where(and(eq(items.listId, input.listId), isNull(items.deletedAt)));
    await db.insert(items).values({
      id,
      ...stamps(),
      ...values,
      startDay: await todayKey(),
      sortOrder: inList.length ? Math.max(...inList.map((i) => i.sortOrder)) + 1 : 0,
    });
  }
  effect();
  return id;
}

export async function setArchived(id: string, archived: boolean) {
  await db.update(items).set({ archived, ...touched() }).where(eq(items.id, id));
  effect();
}

export async function reorderItems(ids: string[]) {
  for (const [i, id] of ids.entries()) await db.update(items).set({ sortOrder: i, ...touched() }).where(eq(items.id, id));
  effect();
}

async function deleteItemRows(id: string, now: Date) {
  await db.update(checks).set({ deletedAt: now, ...touched() }).where(and(eq(checks.itemId, id), isNull(checks.deletedAt)));
  await db.update(items).set({ deletedAt: now, ...touched() }).where(eq(items.id, id));
}

export async function deleteItem(id: string) {
  await deleteItemRows(id, new Date());
  effect();
}

// ---------- checks ----------

export type CheckRow = typeof checks.$inferSelect;

/** One check, now (or at a given time, for a missed one). */
export async function check(itemId: string, at = Date.now()) {
  await db.insert(checks).values({ id: uuidv7(), ...stamps(), itemId, at, day: await todayKey(new Date(at)), amount: 1 });
  effect();
}

/** Takes back today's latest check. Returns false if there was none. */
export async function undoLastCheck(itemId: string) {
  const today = await todayKey();
  const [last] = await db
    .select({ id: checks.id })
    .from(checks)
    .where(and(eq(checks.itemId, itemId), eq(checks.day, today), isNull(checks.deletedAt)))
    .orderBy(desc(checks.at))
    .limit(1);
  if (!last) return false;
  await deleteCheck(last.id);
  return true;
}

export async function deleteCheck(id: string) {
  await db.update(checks).set({ deletedAt: new Date(), ...touched() }).where(eq(checks.id, id));
  effect();
}

/** Stores a day's screen-time reading (minutes) for a limit item: one row per day, updated in place. */
export async function recordScreenTime(itemId: string, day: DayKey, minutes: number) {
  const [row] = await db
    .select()
    .from(checks)
    .where(and(eq(checks.itemId, itemId), eq(checks.day, day), isNull(checks.deletedAt)));
  const amount = Math.max(0, Math.round(minutes));
  if (row) {
    if (row.amount === amount) return false;
    await db.update(checks).set({ amount, at: Date.now(), ...touched() }).where(eq(checks.id, row.id));
  } else {
    await db.insert(checks).values({ id: uuidv7(), ...stamps(), itemId, day, at: Date.now(), amount });
  }
  return true;
}

// ---------- journal ----------

export type JournalRow = typeof journal.$inferSelect;

export async function saveJournal(day: DayKey, patch: { text?: string; mood?: number; energy?: number }) {
  const [row] = await db.select().from(journal).where(and(eq(journal.day, day), isNull(journal.deletedAt)));
  if (row) await db.update(journal).set({ ...patch, ...touched() }).where(eq(journal.id, row.id));
  else await db.insert(journal).values({ id: uuidv7(), ...stamps(), day, text: patch.text ?? '', mood: patch.mood ?? 0, energy: patch.energy ?? 0 });
  effect();
}

export async function deleteJournal(id: string) {
  await db.update(journal).set({ deletedAt: new Date(), ...touched() }).where(eq(journal.id, id));
  effect();
}
