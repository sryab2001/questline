// Live app data for every screen: lists, items, checks, journal and settings from
// the database, plus each item's summary for today. Re-renders on any write.
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import type { CheckRow, EntryRow, ItemRow, JournalRow, ListRow, SettingsRow, TagRow, TopicRow } from '@/db/actions';
import { checksQuery, entriesQuery, itemsQuery, journalQuery, listsQuery, settingsQuery, tagsQuery, toCheck, toItem, topicsQuery, toTopic } from '@/db/queries';
import {
  type Check,
  dayKey,
  type DayKey,
  type Item,
  type ItemSummary,
  type SinceStats,
  sinceStats,
  summarize,
  type TopicStats,
  topicStats,
} from '@/engine';

export interface TrackedItem {
  row: ItemRow;
  item: Item;
  checks: Check[];
  summary: ItemSummary;
  /** "Time since" items. */
  since?: SinceStats;
  /** Topics items: their topic rows and progress. */
  topics?: TopicRow[];
  topicStats?: TopicStats;
}

export interface TrackerData {
  settings: SettingsRow;
  today: DayKey;
  now: Date;
  lists: ListRow[];
  /** Active and archived items, keyed by id. */
  byId: Map<string, TrackedItem>;
  /** Items per list, in order (archived ones excluded). */
  inList: (listId: string) => TrackedItem[];
  checkRows: CheckRow[];
  journal: JournalRow[];
  tags: TagRow[];
  tagById: Map<string, TagRow>;
  /** Log entries of a Log page, oldest first. */
  entriesIn: (listId: string) => EntryRow[];
  dayOf: (d: Date) => DayKey;
}

const Ctx = createContext<TrackerData | null>(null);

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function TrackerProvider({ children }: { children: ReactNode }) {
  const { data: settingsRows } = useLiveQuery(settingsQuery());
  const { data: lists } = useLiveQuery(listsQuery());
  const { data: itemRows } = useLiveQuery(itemsQuery());
  const { data: checkRows } = useLiveQuery(checksQuery());
  const { data: journal } = useLiveQuery(journalQuery());
  const { data: topicRows } = useLiveQuery(topicsQuery());
  const { data: tagRows } = useLiveQuery(tagsQuery());
  const { data: entryRows } = useLiveQuery(entriesQuery());
  const now = useNow();

  const value = useMemo<TrackerData | null>(() => {
    const settings = settingsRows[0];
    if (!settings) return null;
    const dayOf = (d: Date) => dayKey(d, settings.timeZone, settings.resetHour);
    const today = dayOf(now);
    const checksBy = new Map<string, Check[]>();
    for (const r of checkRows) {
      const list = checksBy.get(r.itemId) ?? [];
      list.push(toCheck(r));
      checksBy.set(r.itemId, list);
    }
    const topicsBy = new Map<string, TopicRow[]>();
    for (const r of topicRows) {
      const list = topicsBy.get(r.itemId) ?? [];
      list.push(r);
      topicsBy.set(r.itemId, list);
    }
    const byId = new Map<string, TrackedItem>();
    for (const row of itemRows) {
      const item = toItem(row);
      const checks = checksBy.get(row.id) ?? [];
      const t: TrackedItem = { row, item, checks, summary: summarize(item, checks, today) };
      if (item.kind === 'since') t.since = sinceStats(item, checks, today);
      if (item.kind === 'topics') {
        t.topics = topicsBy.get(row.id) ?? [];
        t.topicStats = topicStats(t.topics.map(toTopic), item.target, now.getTime());
      }
      byId.set(row.id, t);
    }
    const all = [...byId.values()];
    return {
      settings,
      today,
      now,
      lists,
      byId,
      inList: (listId) => all.filter((t) => t.row.listId === listId && !t.row.archived),
      checkRows,
      journal: [...journal].sort((a, b) => (a.day < b.day ? 1 : -1)),
      tags: tagRows,
      tagById: new Map(tagRows.map((t) => [t.id, t])),
      entriesIn: (listId) => entryRows.filter((e) => e.listId === listId),
      dayOf,
    };
  }, [settingsRows, lists, itemRows, checkRows, journal, topicRows, tagRows, entryRows, now]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The app's data, or null while the first query is loading. */
export function useTracker() {
  return useContext(Ctx);
}
