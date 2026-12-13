// Screen-time limit items: reads Android's usage totals (on this phone only) for today
// and the past week, and stores one reading per day.
import { getSettings, recordScreenTime, todayKey } from '@/db/actions';
import { loadRecent } from '@/db/queries';
import { addDays, type DayKey } from '@/engine';
import { foregroundMillis, hasUsageAccess } from '@/screen-time';

/** Start of a day on the phone's clock, with the reset hour applied. */
function dayStart(day: DayKey, resetHour: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, resetHour).getTime();
}

let running = false;

export async function syncScreenTime(daysBack = 7) {
  if (running || !hasUsageAccess()) return;
  running = true;
  try {
    const s = await getSettings();
    const today = await todayKey();
    const { items } = await loadRecent(today);
    const limits = items.filter((i) => i.kind === 'limit');
    if (!limits.length) return;
    const now = Date.now();
    for (let i = daysBack; i >= 0; i--) {
      const day = addDays(today, -i);
      const start = dayStart(day, s?.resetHour ?? 0);
      const end = Math.min(now, dayStart(addDays(day, 1), s?.resetHour ?? 0));
      const ms = await foregroundMillis(start, end);
      if (ms < 0) return;
      for (const it of limits) if (day >= it.startDay) await recordScreenTime(it.id, day, ms / 60_000);
    }
  } finally {
    running = false;
  }
}
