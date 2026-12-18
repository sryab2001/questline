// Reminders: one-off notifications for the next few days, replanned after every
// change (see engine/reminders). Each has "✓ Done" and "Snooze" buttons.
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { readMeta, writeMeta } from '@/db/client';
import type { PlannedReminder } from '@/engine';

export const CHANNEL_ID = 'reminders';
export const QUIET_CHANNEL = 'quiet';
export const REMINDER_CATEGORY = 'item-reminder';
export const LOG_CATEGORY = 'log-nudge';
export const LOG_ACTION = 'log';
export const DONE_ACTION = 'done';
export const SNOOZE_ACTION = 'snooze';
export const SNOOZE_MINUTES = 15;
export const NOTIFICATION_TASK = 'tracker-notification-task';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let setupDone: Promise<boolean> | null = null;

/** Creates the channels and buttons, and asks for permission once. Resolves to whether we may notify. */
export function setupNotifications(): Promise<boolean> {
  setupDone ??= (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Reminders',
        description: 'Reminders for your habits and meds',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 150, 100, 150],
      });
      await Notifications.setNotificationChannelAsync(QUIET_CHANNEL, {
        name: 'Confirmations',
        description: 'A quiet note after checking something off from a notification',
        importance: Notifications.AndroidImportance.LOW,
      });
      await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY, [
        { identifier: DONE_ACTION, buttonTitle: '✓ Done', options: { opensAppToForeground: false } },
        { identifier: SNOOZE_ACTION, buttonTitle: `Snooze ${SNOOZE_MINUTES} min`, options: { opensAppToForeground: false } },
      ]);
      // The evening Log nudge: type what you did right in the notification.
      await Notifications.setNotificationCategoryAsync(LOG_CATEGORY, [
        {
          identifier: LOG_ACTION,
          buttonTitle: 'Log it',
          textInput: { submitButtonTitle: 'Log', placeholder: 'Cooked, walked 2 km, temple…' },
          options: { opensAppToForeground: false },
        },
      ]);
      // Buttons pressed while the app is in the background or closed run in src/background.ts.
      await Notifications.registerTaskAsync(NOTIFICATION_TASK).catch(() => {});
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  })();
  return setupDone;
}

export async function notificationPermission() {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Android 12+: lets the user allow exact alarms, so reminders fire on the minute instead of "around then". */
export function openExactAlarmSettings() {
  return Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM', [{ key: 'package', value: 'com.questline.app' }]).catch(() =>
    Linking.openSettings(),
  );
}

const reminderId = (r: Pick<PlannedReminder, 'itemId' | 'at'>) => `r-${r.itemId}-${Math.floor(r.at / 60_000)}`;

/** Makes the scheduled reminders match the plan: cancels stale ones, adds missing ones. */
export async function applyReminderPlan(plan: PlannedReminder[]) {
  if (!(await setupNotifications())) return;
  const wanted = new Map(plan.map((r) => [reminderId(r), r]));
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const have = new Set<string>();
  for (const n of scheduled) {
    // Snoozes are the user's own; leave them.
    if (n.identifier.startsWith('snooze-')) continue;
    // Content (e.g. "3/10 today") changes with every check, so replace today's text too.
    if (wanted.has(n.identifier) && n.content.body === wanted.get(n.identifier)!.body) have.add(n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  for (const [id, r] of wanted) {
    if (have.has(id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content:
        r.kind === 'log'
          ? { title: r.title, body: r.body, categoryIdentifier: LOG_CATEGORY, data: { open: 'log' } }
          : r.kind === 'refill'
            ? { title: r.title, body: r.body, data: { itemId: r.itemId.replace(/^refill-/, '') } }
            : { title: r.title, body: r.body, categoryIdentifier: REMINDER_CATEGORY, data: { itemId: r.itemId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at), channelId: CHANNEL_ID },
    });
  }
}

export async function snooze(itemId: string, title: string, body: string) {
  await Notifications.scheduleNotificationAsync({
    identifier: `snooze-${itemId}-${Date.now()}`,
    content: { title, body, categoryIdentifier: REMINDER_CATEGORY, data: { itemId } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: SNOOZE_MINUTES * 60, channelId: CHANNEL_ID },
  });
}

/** Both the background task and the in-app listener may see the same button press; handle it once. */
export function claimResponse(notificationId: string, action: string): boolean {
  const key = `${notificationId}:${action}`;
  let handled: string[] = [];
  try {
    handled = JSON.parse(readMeta('handled_responses') ?? '[]') as string[];
  } catch {}
  if (handled.includes(key)) return false;
  writeMeta('handled_responses', JSON.stringify([...handled.slice(-49), key]));
  return true;
}
