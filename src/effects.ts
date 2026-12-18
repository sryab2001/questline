// What happens after any data change: replan reminders, redraw the widget, and
// sync a moment later. Debounced, so a burst of writes costs one run.
import { and, eq, isNull } from 'drizzle-orm';
import * as Notifications from 'expo-notifications';

import { check, getSettings, onDataChanged, todayKey } from '@/db/actions';
import { db } from '@/db/client';
import { loadRecent, toItem } from '@/db/queries';
import { entries, lists } from '@/db/schema';
import { dayKey, planLogNudges, planReminders } from '@/engine';
import { notificationData } from '@/notifications/data';
import { applyReminderPlan, claimResponse, DONE_ACTION, QUIET_CHANNEL, SNOOZE_ACTION, snooze } from '@/notifications';
import { getSession, syncNow } from '@/sync/engine';
import { refreshWidget } from '@/widget/refresh';

let timer: ReturnType<typeof setTimeout> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;

export async function replanReminders() {
  const s = await getSettings();
  const tz = s?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = await todayKey();
  const { items, checks } = await loadRecent(today);
  const now = new Date();
  const plan = planReminders({ items: items.map(toItem), checks, now, dayOf: (d) => dayKey(d, tz, s?.resetHour ?? 0) });
  if (s?.logNudgeAt) {
    const logPages = await db.select({ id: lists.id }).from(lists).where(and(eq(lists.kind, 'log'), isNull(lists.deletedAt))).limit(1);
    if (logPages.length) {
      const todays = await db.select({ id: entries.id }).from(entries).where(and(eq(entries.day, today), isNull(entries.deletedAt)));
      plan.push(...planLogNudges(s.logNudgeAt, now, todays.length));
    }
  }
  await applyReminderPlan(plan);
}

/** Runs the effects now (awaited), e.g. at startup or from a background task. */
export async function runEffects() {
  await Promise.all([replanReminders().catch(() => {}), refreshWidget()]);
}

onDataChanged(() => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    runEffects();
  }, 300);
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    syncTimer = null;
    if (await getSession()) syncNow();
  }, 4000);
});

/** A notification button was pressed (in the app, or in the background). */
export async function handleNotificationResponse(r: Notifications.NotificationResponse) {
  const id = r.notification.request.identifier;
  const action = r.actionIdentifier;
  if (action !== DONE_ACTION && action !== SNOOZE_ACTION) return;
  const itemId = String(notificationData(r).itemId ?? '');
  // Without an item there's nothing to do; leave the notification up rather than lose it.
  if (!itemId) return;
  if (!claimResponse(id, action)) return;
  const title = r.notification.request.content.title ?? 'Reminder';
  const body = r.notification.request.content.body ?? '';
  if (action === SNOOZE_ACTION) {
    await snooze(itemId, title, body);
    await Notifications.dismissNotificationAsync(id).catch(() => {});
    return;
  }
  await check(itemId);
  await Notifications.dismissNotificationAsync(id).catch(() => {});
  // The headless task may end before the debounce fires: run the effects now.
  await runEffects().catch(() => {});
  await Notifications.scheduleNotificationAsync({
    content: { title: `✓ ${title}`, body: 'Checked off.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: QUIET_CHANNEL },
  }).catch(() => {});
}

export { notificationData };
