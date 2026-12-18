import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, useColorScheme, View } from 'react-native';

import { TrackerProvider } from '@/data/tracker';
import { ensureSettings } from '@/db/actions';
import { db } from '@/db/client';
import { registerPeriodicTask } from '@/background';
import { checkFamilyAlerts } from '@/family/alerts';
import { AppLock } from '@/lock/app-lock';
import { handleNotificationResponse, notificationData, runEffects } from '@/effects';
import { syncScreenTime } from '@/screen-time-sync';
import { initSync, syncNow } from '@/sync/engine';
import { useColors } from '@/theme';
import { T } from '@/ui';

import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

const SYNC_EVERY_MS = 5 * 60_000;

/** Work to do when the app opens or comes back to the front. */
async function onForeground() {
  await syncScreenTime().catch(() => {});
  await runEffects();
  syncNow().catch(() => {});
  checkFamilyAlerts().catch(() => {});
}

export default function RootLayout() {
  const c = useColors();
  const scheme = useColorScheme();
  const { success: migrated, error: migrationError } = useMigrations(db, migrations);
  const [ready, setReady] = useState(false);
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const fontsDone = fontsLoaded || !!fontError;

  useEffect(() => {
    if (!migrated) return;
    ensureSettings()
      .then(initSync)
      .then(() => setReady(true))
      .then(onForeground);
  }, [migrated]);

  useEffect(() => {
    if ((ready && fontsDone) || migrationError) SplashScreen.hideAsync();
  }, [ready, fontsDone, migrationError]);

  useEffect(() => {
    if (!ready) return;
    registerPeriodicTask();
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') onForeground();
    });
    const timer = setInterval(() => syncNow().catch(() => {}), SYNC_EVERY_MS);
    // Notification buttons pressed while the app is open; a plain tap opens the item.
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      if (r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
        const { itemId, open } = notificationData(r);
        // The evening Log nudge opens "Add to log".
        if (open === 'log') router.push('/entry');
        else if (open === 'family') router.push('/family');
        else if (typeof itemId === 'string') router.push({ pathname: '/item/[id]', params: { id: itemId } });
      } else {
        handleNotificationResponse(r);
      }
    });
    return () => {
      app.remove();
      clearInterval(timer);
      sub.remove();
    };
  }, [ready]);

  if (migrationError) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 }}>
        <T variant="heading" color={c.danger}>
          Database error
        </T>
        <T variant="caption">{migrationError.message}</T>
      </View>
    );
  }
  if (!ready || !fontsDone) return null;

  return (
    <TrackerProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AppLock>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }} />
      </AppLock>
    </TrackerProvider>
  );
}
