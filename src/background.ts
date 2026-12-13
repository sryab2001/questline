// Background work that must be registered before the app renders: notification
// button presses arrive here when the app is in the background or closed.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { handleNotificationResponse } from '@/effects';
import { NOTIFICATION_TASK } from '@/notifications';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) return;
  await handleNotificationResponse(data as unknown as Notifications.NotificationResponse);
});
