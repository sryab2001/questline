'use no memo';

import { requestWidgetUpdate, type WidgetInfo } from 'react-native-android-widget';

import { todayKey } from '@/db/actions';
import { loadRecent, toItem } from '@/db/queries';
import { scheduledOn, summarize } from '@/engine';

import { TodayWidget, type WidgetRow, WidgetError } from './today-widget';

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

export async function renderTodayWidget(info: Pick<WidgetInfo, 'height'>) {
  try {
    // Call the component directly so a failure is caught here, not later inside the library.
    return TodayWidget({ rows: await widgetRows(), height: info.height });
  } catch (e) {
    return <WidgetError message={e instanceof Error ? e.message : String(e)} />;
  }
}

/** Redraws every widget on the home screen (no-op when there are none). */
export async function refreshWidget() {
  await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: (info) => renderTodayWidget(info) }).catch(() => {});
}
