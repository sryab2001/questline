// Background work that must be registered before the app renders.
// - Notification button presses arrive here when the app is in the background or closed.
// - A periodic task (Android WorkManager, about hourly when the phone allows) keeps
//   reminders planned ahead, syncs, and checks lists family members share with you.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { handleNotificationResponse, runEffects } from '@/effects';
import { checkFamilyAlerts } from '@/family/alerts';
import { NOTIFICATION_TASK } from '@/notifications';
import { getSession, syncNow } from '@/sync/engine';

export const PERIODIC_TASK = 'tracker-periodic';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) return;
  await handleNotificationResponse(data as unknown as Notifications.NotificationResponse);
});

TaskManager.defineTask(PERIODIC_TASK, async () => {
  try {
    await runEffects();
    if (await getSession()) {
      await syncNow();
      await checkFamilyAlerts();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Registers the periodic task once (it survives restarts); safe to call on every start. */
export async function registerPeriodicTask() {
  try {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
    if (await TaskManager.isTaskRegisteredAsync(PERIODIC_TASK)) return;
    await BackgroundTask.registerTaskAsync(PERIODIC_TASK, { minimumInterval: 60 });
  } catch {}
}
