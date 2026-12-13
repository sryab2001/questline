import { useEffect } from 'react';

import { toTopic } from '@/db/queries';
import { weeklyInput } from '@/engine';
import { cachedReport, requestReport } from '@/review/report';
import { useSyncStatus } from '@/sync/status';

import type { TrackerData } from './tracker';

export function buildWeeklyInput(data: TrackerData) {
  const listName = new Map(data.lists.map((l) => [l.id, l.name]));
  const tracked = [...data.byId.values()]
    .filter((t) => listName.has(t.row.listId))
    .map((t) => ({ item: t.item, checks: t.checks, list: listName.get(t.row.listId)!, topics: t.topics?.map(toTopic) }));
  return weeklyInput(tracked, data.today, data.journal, data.settings.aiReadsWriting);
}

let autoTried = '';

/** On Sundays, with the summary switched on and sync set up, writes the week's summary once. */
export function useAutoSummary(data: TrackerData | null) {
  const signedIn = useSyncStatus().signedIn;
  const today = data?.today;
  const on = data?.settings.aiReport;
  useEffect(() => {
    if (!data || !today || !on || !signedIn) return;
    if (new Date(`${today}T12:00:00`).getDay() !== 0 || autoTried === today) return;
    const input = buildWeeklyInput(data);
    if (!input.items.length || cachedReport()?.through === input.to) return;
    autoTried = today;
    requestReport(input).catch(() => {});
    // Run once per day and setting change, not on every data update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, on, signedIn]);
}
