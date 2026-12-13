import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { SyncPanel } from '@/components/sync-panel';
import { useTracker } from '@/data/tracker';
import { updateSettings } from '@/db/actions';
import { runEffects } from '@/effects';
import { notificationPermission, openExactAlarmSettings, setupNotifications } from '@/notifications';
import { hasUsageAccess, openUsageAccessSettings, screenTimeAvailable } from '@/screen-time';
import { syncScreenTime } from '@/screen-time-sync';
import { Button, Card, Screen, Stepper, SwitchRow, T } from '@/ui';

export default function Settings() {
  const data = useTracker();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [usage, setUsage] = useState(hasUsageAccess);

  useEffect(() => {
    notificationPermission().then(setAllowed);
  }, []);
  if (!data) return null;
  const s = data.settings;

  return (
    <Screen title="Settings">
      <Card>
        <T variant="label">Notifications</T>
        <T variant="caption">
          {allowed === null ? '' : allowed ? 'Allowed.' : 'Not allowed: reminders cannot show.'} For reminders on the exact minute (meds), also allow
          &quot;Alarms &amp; reminders&quot; for this app.
        </T>
        {allowed === false ? (
          <Button
            label="Allow notifications"
            onPress={async () => {
              const ok = await setupNotifications();
              setAllowed(ok);
              if (!ok) Linking.openSettings();
              else runEffects();
            }}
          />
        ) : null}
        {Platform.OS === 'android' ? <Button label="Allow exact reminders" variant="secondary" onPress={openExactAlarmSettings} /> : null}
      </Card>

      <Card>
        <T variant="label">Day</T>
        <Stepper
          label={`New day starts at ${s.resetHour}:00`}
          value={s.resetHour}
          min={0}
          max={6}
          onChange={(h) => updateSettings({ resetHour: h })}
        />
        <T variant="caption">Checks before this hour count for the day before (for late nights).</T>
      </Card>

      {screenTimeAvailable() ? (
        <Card>
          <T variant="label">Screen time</T>
          <T variant="caption">
            {usage ? 'Usage access is on. Screen-time limit items fill in by themselves.' : 'Screen-time limit items need Usage access (read on this phone only).'}
          </T>
          <Button
            label={usage ? 'Refresh now' : 'Allow usage access'}
            variant="secondary"
            onPress={async () => {
              if (!usage) {
                openUsageAccessSettings();
                return;
              }
              setUsage(hasUsageAccess());
              await syncScreenTime();
            }}
          />
        </Card>
      ) : null}

      <SyncPanel />

      <Card>
        <T variant="label">AI weekly summary</T>
        <SwitchRow
          label="Weekly summary"
          hint="When you open the app on a Sunday, your server writes a short summary of the last 7 days (needs sync)."
          value={s.aiReport}
          onChange={(v) => updateSettings({ aiReport: v })}
        />
        <SwitchRow
          label="Let it read my journal"
          hint="Off: only item names, notes and numbers are sent."
          value={s.aiReadsWriting}
          onChange={(v) => updateSettings({ aiReadsWriting: v })}
        />
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>
        Questline {Constants.expoConfig?.version ?? ''}
      </T>
    </Screen>
  );
}
