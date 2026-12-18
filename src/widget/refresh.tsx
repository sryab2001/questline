'use no memo';

import { requestWidgetUpdate, type WidgetInfo } from 'react-native-android-widget';

import { and, asc, eq, gte, isNull } from 'drizzle-orm';

import { todayKey } from '@/db/actions';
import { db } from '@/db/client';
import { loadRecent, toEntry, toItem } from '@/db/queries';
import { entries, lists } from '@/db/schema';
import { addDays, scheduledOn, suggestions, summarize } from '@/engine';

import { TodayWidget, type WidgetChip, type WidgetRow, WidgetError } from './today-widget';

// The provider name is kept from the first version so widgets already on the home screen keep working.
export const WIDGET_NAME = 'DailyQuest';

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Today's checkable items across all lists, in list order. */
export async function widgetRows(): Promise<WidgetRow[]> {
  const today = await todayKey();
  const { lists, items, checks } = await loadRecent(today);
  const order = new Map(lists.map((l, i) => [l.id, i]));
  return items
    .filter((r) => r.kind === 'count' && order.has(r.listId))
    .sort((a, b) => order.get(a.listId)! - order.get(b.listId)! || a.sortOrder - b.sortOrder)
    .map(toItem)
    .filter((it) => scheduledOn(it, today))
    .map((it) => {
      const s = summarize(
        it,
        checks.filter((c) => c.itemId === it.id),
        today,
      );
      return { id: it.id, name: it.name, progress: s.progress, target: it.target, done: s.goalMet, detail: s.lastAt && s.today ? `last ${clock(s.lastAt)}` : it.note };
    });
}

/** One-tap log chips: the first Log page's most-logged things (ones without an amount). */
export async function widgetChips(): Promise<WidgetChip[]> {
  const [page] = await db.select({ id: lists.id }).from(lists).where(and(eq(lists.kind, 'log'), isNull(lists.deletedAt))).orderBy(asc(lists.sortOrder)).limit(1);
  if (!page) return [];
  const today = await todayKey();
  const rows = await db
    .select()
    .from(entries)
    .where(and(eq(entries.listId, page.id), isNull(entries.deletedAt), gte(entries.day, addDays(today, -90))));
  return suggestions(rows.map(toEntry), today, 12)
    .filter((s) => !s.unit)
    .slice(0, 4)
    .map((s) => ({ listId: page.id, text: s.text, tagId: s.tagId }));
}

export async function renderTodayWidget(info: Pick<WidgetInfo, 'height'>) {
  try {
    // Call the component directly so a failure is caught here, not later inside the library.
    return TodayWidget({ rows: await widgetRows(), chips: await widgetChips(), height: info.height });
  } catch (e) {
    return <WidgetError message={e instanceof Error ? e.message : String(e)} />;
  }
}

/** Redraws every widget on the home screen (no-op when there are none). */
export async function refreshWidget() {
  await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: (info) => renderTodayWidget(info) }).catch(() => {});
}
