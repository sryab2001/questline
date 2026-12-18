// Every write the app makes. Each one marks the row dirty (for sync) and then runs
// the after-change effects: replan reminders, redraw the widget, queue a sync.
import { and, desc, eq, isNull } from 'drizzle-orm';

import { type Aim, dayKey, type DayKey, type ItemKind, type Period, type PlanSubject, type Reminders, safeLink } from '@/engine';
import { uuidv7 } from '@/lib/uuid';

import { db } from './client';
import { checks, entries, items, journal, lists, settings, tags, topics } from './schema';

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
 * phone that then signs in doesn't end up with a second "Habits" and "Meds"). Self care
 * comes with a few "time since" items to rename or delete. */
export async function addStarterLists() {
  const anyList = await db.select({ id: lists.id }).from(lists).where(isNull(lists.deletedAt)).limit(1);
  if (anyList.length) return;
  const selfCare = uuidv7();
  await db.insert(lists).values([
    { id: uuidv7(), ...stamps(), name: 'Habits', sortOrder: 0 },
    { id: uuidv7(), ...stamps(), name: 'Meds', sortOrder: 1 },
    { id: selfCare, ...stamps(), name: 'Self care', sortOrder: 2 },
  ]);
  const startDay = await todayKey();
  const starters: [string, number, string, string][] = [
    ['Haircut', 30, 'orange', 'content-cut'],
    ['Change bedsheets', 14, 'teal', 'bed-outline'],
    ['Trim nails', 10, 'pink', 'hand-back-right-outline'],
  ];
  await db.insert(items).values(
    starters.map(([name, target, color, icon], i) => ({
      id: uuidv7(),
      ...stamps(),
      listId: selfCare,
      name,
      kind: 'since' as const,
      aim: 'do' as const,
      target,
      color,
      icon,
      startDay,
      sortOrder: i,
    })),
  );
  effect();
}

/** A phone that only wants a done list: one Log page. */
export async function addStarterLog() {
  const anyList = await db.select({ id: lists.id }).from(lists).where(isNull(lists.deletedAt)).limit(1);
  if (anyList.length) return;
  await addList('Log', 'log');
}

export async function getSettings(): Promise<SettingsRow> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 'settings'));
  return row;
}

export async function updateSettings(patch: Partial<Pick<SettingsRow, 'resetHour' | 'aiReport' | 'aiReadsWriting' | 'playerName' | 'timeZone' | 'logNudgeAt'>>) {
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

export async function addList(name: string, kind: 'items' | 'log' = 'items') {
  const all = await db.select({ sortOrder: lists.sortOrder }).from(lists).where(isNull(lists.deletedAt));
  const id = uuidv7();
  await db.insert(lists).values({ id, ...stamps(), name: name.trim() || (kind === 'log' ? 'Log' : 'List'), kind, sortOrder: all.length ? Math.max(...all.map((l) => l.sortOrder)) + 1 : 0 });
  if (kind === 'log') await ensureTags();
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
  await db.update(entries).set({ deletedAt: now, ...touched() }).where(and(eq(entries.listId, id), isNull(entries.deletedAt)));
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
  aim: Aim;
  color: string;
  icon: string;
  period: Period;
  days: string;
  reminders: Reminders;
  /** Count items: units left (null = not tracked), units per check, refill warning in days. */
  stock?: number | null;
  perCheck?: number;
  lowDays?: number;
}

export async function saveItem(id: string | null, input: ItemInput) {
  const values = {
    listId: input.listId,
    name: input.name.trim(),
    note: input.note.trim(),
    kind: input.kind,
    // "Time since" and topics items use 0 for "no reminder" / "no reviews".
    target: Math.max(input.kind === 'since' || input.kind === 'topics' ? 0 : 1, Math.round(input.target)),
    aim: input.aim,
    color: input.color,
    icon: input.icon,
    period: input.kind === 'count' ? input.period : ('day' as const),
    days: input.kind === 'count' && input.period === 'day' ? input.days : 'daily',
    remindersJson: JSON.stringify(input.reminders),
    stock: input.kind === 'count' && input.stock != null && Number.isFinite(input.stock) ? Math.max(0, Math.round(input.stock * 100) / 100) : null,
    perCheck: Math.max(0.01, Math.round((input.perCheck ?? 1) * 100) / 100),
    lowDays: Math.min(60, Math.max(1, Math.round(input.lowDays ?? 5))),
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
  await db.update(topics).set({ deletedAt: now, ...touched() }).where(and(eq(topics.itemId, id), isNull(topics.deletedAt)));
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
  await consumeStock(itemId, -1);
  effect();
}

/** Med stock: a check uses `perCheck` units, taking one back returns them. No-op when stock isn't tracked. */
async function consumeStock(itemId: string, direction: 1 | -1) {
  const [it] = await db.select({ stock: items.stock, perCheck: items.perCheck, kind: items.kind }).from(items).where(eq(items.id, itemId));
  if (!it || it.kind !== 'count' || it.stock === null) return;
  const next = Math.max(0, Math.round((it.stock + direction * it.perCheck) * 100) / 100);
  await db.update(items).set({ stock: next, ...touched() }).where(eq(items.id, itemId));
}

/** Adds units after a refill (or sets the count when `set` is true). */
export async function refill(itemId: string, amount: number, set = false) {
  const [it] = await db.select({ stock: items.stock }).from(items).where(eq(items.id, itemId));
  if (!it || !Number.isFinite(amount)) return;
  const next = Math.max(0, Math.round((set ? amount : (it.stock ?? 0) + amount) * 100) / 100);
  await db.update(items).set({ stock: next, ...touched() }).where(eq(items.id, itemId));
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

/** Takes back the latest check, whatever day it was on ("time since" items). Returns false if there was none. */
export async function undoLatestCheck(itemId: string) {
  const [last] = await db
    .select({ id: checks.id })
    .from(checks)
    .where(and(eq(checks.itemId, itemId), isNull(checks.deletedAt)))
    .orderBy(desc(checks.at))
    .limit(1);
  if (!last) return false;
  await deleteCheck(last.id);
  return true;
}

export async function deleteCheck(id: string) {
  const [row] = await db.select({ itemId: checks.itemId, deletedAt: checks.deletedAt }).from(checks).where(eq(checks.id, id));
  await db.update(checks).set({ deletedAt: new Date(), ...touched() }).where(eq(checks.id, id));
  if (row && !row.deletedAt) await consumeStock(row.itemId, 1);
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

// ---------- topics ----------

export type TopicRow = typeof topics.$inferSelect;

export interface TopicInput {
  section: string;
  title: string;
  link: string;
  note: string;
}

const topicValues = (t: TopicInput) => ({
  section: t.section.trim().slice(0, 200),
  title: t.title.trim().slice(0, 300) || 'Topic',
  link: safeLink(t.link),
  note: t.note.trim().slice(0, 4000),
});

export async function saveTopic(itemId: string, id: string | null, input: TopicInput) {
  if (id) {
    await db.update(topics).set({ ...topicValues(input), ...touched() }).where(eq(topics.id, id));
  } else {
    const all = await db.select({ sortOrder: topics.sortOrder }).from(topics).where(and(eq(topics.itemId, itemId), isNull(topics.deletedAt)));
    await db.insert(topics).values({
      id: uuidv7(),
      ...stamps(),
      itemId,
      ...topicValues(input),
      sortOrder: all.length ? Math.max(...all.map((t) => t.sortOrder)) + 1 : 0,
    });
  }
  effect();
}

export async function deleteTopic(id: string) {
  await db.update(topics).set({ deletedAt: new Date(), ...touched() }).where(eq(topics.id, id));
  effect();
}

/** Marks a topic learned (a study check for the item) or takes that back. */
export async function setTopicDone(topic: TopicRow, done: boolean) {
  if (done) {
    const at = Date.now();
    await db.update(topics).set({ doneAt: at, reviewedAt: null, ...touched() }).where(eq(topics.id, topic.id));
    await db.insert(checks).values({ id: uuidv7(), ...stamps(), itemId: topic.itemId, at, day: await todayKey(new Date(at)), amount: 1 });
  } else {
    await db.update(topics).set({ doneAt: null, reviewedAt: null, ...touched() }).where(eq(topics.id, topic.id));
    if (topic.doneAt) {
      await db
        .update(checks)
        .set({ deletedAt: new Date(), ...touched() })
        .where(and(eq(checks.itemId, topic.itemId), eq(checks.at, topic.doneAt), isNull(checks.deletedAt)));
    }
  }
  effect();
}

/** A review of a learned topic: counts as a study day too. */
export async function reviewTopic(topic: TopicRow) {
  const at = Date.now();
  await db.update(topics).set({ reviewedAt: at, ...touched() }).where(eq(topics.id, topic.id));
  await db.insert(checks).values({ id: uuidv7(), ...stamps(), itemId: topic.itemId, at, day: await todayKey(new Date(at)), amount: 1 });
  effect();
}

/** Adds subjects from a study plan to a list, each as a Topics item. */
export async function importSubjects(listId: string, subjects: PlanSubject[], color: string) {
  const startDay = await todayKey();
  const inList = await db.select({ sortOrder: items.sortOrder }).from(items).where(and(eq(items.listId, listId), isNull(items.deletedAt)));
  let order = inList.length ? Math.max(...inList.map((i) => i.sortOrder)) + 1 : 0;
  for (const s of subjects) {
    const itemId = uuidv7();
    await db.insert(items).values({
      id: itemId,
      ...stamps(),
      listId,
      name: s.name,
      note: '',
      kind: 'topics',
      target: 0,
      color,
      icon: 'school-outline',
      startDay,
      sortOrder: order++,
    });
    let n = 0;
    const rows = s.sections.flatMap((sec) =>
      sec.topics.map((t) => ({ id: uuidv7(), ...stamps(), itemId, ...topicValues({ section: sec.title, title: t.title, link: t.link, note: '' }), sortOrder: n++ })),
    );
    // SQLite caps the variables in one statement; insert in chunks.
    for (let i = 0; i < rows.length; i += 50) await db.insert(topics).values(rows.slice(i, i + 50));
  }
  effect();
}

// ---------- log pages ----------

export type TagRow = typeof tags.$inferSelect;
export type EntryRow = typeof entries.$inferSelect;

const STARTER_TAGS: [string, string][] = [
  ['Home', 'orange'],
  ['Family', 'pink'],
  ['Health', 'green'],
  ['Money', 'purple'],
  ['Work', 'blue'],
  ['Prayer', 'indigo'],
];

/** The first Log page brings a few tags to start with (rename or delete them freely). */
async function ensureTags() {
  const any = await db.select({ id: tags.id }).from(tags).limit(1);
  if (any.length) return;
  await db.insert(tags).values(STARTER_TAGS.map(([name, color], i) => ({ id: uuidv7(), ...stamps(), name, color, sortOrder: i })));
}

export async function saveTag(id: string | null, name: string, color: string) {
  const values = { name: name.trim().slice(0, 100) || 'Tag', color };
  if (id) await db.update(tags).set({ ...values, ...touched() }).where(eq(tags.id, id));
  else {
    const all = await db.select({ sortOrder: tags.sortOrder }).from(tags).where(isNull(tags.deletedAt));
    await db.insert(tags).values({ id: uuidv7(), ...stamps(), ...values, sortOrder: all.length ? Math.max(...all.map((t) => t.sortOrder)) + 1 : 0 });
  }
  effect();
}

/** Deletes a tag; its entries stay, untagged. */
export async function deleteTag(id: string) {
  await db.update(entries).set({ tagId: '', ...touched() }).where(and(eq(entries.tagId, id), isNull(entries.deletedAt)));
  await db.update(tags).set({ deletedAt: new Date(), ...touched() }).where(eq(tags.id, id));
  effect();
}

export interface EntryInput {
  text: string;
  tagId: string;
  amount: number | null;
  unit: string;
  note: string;
  /** When it was done (epoch ms). */
  at: number;
}

const entryValues = async (e: EntryInput) => ({
  text: e.text.trim().slice(0, 300),
  tagId: e.tagId,
  amount: e.amount !== null && Number.isFinite(e.amount) && e.amount !== 0 ? Math.round(e.amount * 100) / 100 : null,
  unit: e.amount ? e.unit.trim().slice(0, 20) : '',
  note: e.note.trim().slice(0, 4000),
  at: e.at,
  day: await todayKey(new Date(e.at)),
});

export async function addEntry(listId: string, input: EntryInput) {
  const id = uuidv7();
  await db.insert(entries).values({ id, ...stamps(), listId, ...(await entryValues(input)) });
  effect();
  return id;
}

export async function updateEntry(id: string, input: EntryInput) {
  await db.update(entries).set({ ...(await entryValues(input)), ...touched() }).where(eq(entries.id, id));
  effect();
}

export async function deleteEntry(id: string) {
  await db.update(entries).set({ deletedAt: new Date(), ...touched() }).where(eq(entries.id, id));
  effect();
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
