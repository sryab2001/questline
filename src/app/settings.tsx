import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { SyncPanel } from '@/components/sync-panel';
import { TimeInput } from '@/components/time-input';
import { useTracker } from '@/data/tracker';
import { updateSettings } from '@/db/actions';
import { runEffects } from '@/effects';
import { notificationPermission, openExactAlarmSettings, setupNotifications } from '@/notifications';
import { hasUsageAccess, openUsageAccessSettings, screenTimeAvailable } from '@/screen-time';
import { syncScreenTime } from '@/screen-time-sync';
import { useColors } from '@/theme';
import { Card, Row, Screen, Section, Stepper, SwitchRow, T } from '@/ui';

export default function Settings() {
  const data = useTracker();
  const c = useColors();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [usage, setUsage] = useState(hasUsageAccess);

  useEffect(() => {
    notificationPermission().then(setAllowed);
  }, []);
  if (!data) return null;
  const s = data.settings;

  return (
    <Screen title="Settings" back="Today">
      <Section title="Lists">
        <Card style={{ paddingVertical: 4 }}>
          <Row label="Lists and order" icon="format-list-bulleted" iconColor={c.accent} first onPress={() => router.push('/lists')} />
          <Row label="Import a study plan" icon="file-import-outline" iconColor={c.accent} onPress={() => router.push('/import')} />
        </Card>
      </Section>

      <Section title="Notifications">
        <Card style={{ paddingVertical: 4 }}>
          {allowed === false ? (
            <Row
              label="Allow notifications"
              icon="bell-outline"
              iconColor={c.danger}
              first
              onPress={async () => {
                const ok = await setupNotifications();
                setAllowed(ok);
                if (!ok) Linking.openSettings();
                else runEffects();
              }}
            />
          ) : (
            <Row label="Notifications" icon="bell-outline" iconColor={c.done} value={allowed ? 'On' : ''} first chevron={false} />
          )}
          {Platform.OS === 'android' ? <Row label="Exact reminders" icon="alarm" iconColor={c.warn} value="Alarms & reminders" onPress={openExactAlarmSettings} /> : null}
        </Card>
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          For meds on the exact minute, allow &quot;Alarms &amp; reminders&quot; for this app.
        </T>
      </Section>

      {data.lists.some((l) => l.kind === 'log') ? (
        <Section title="Log">
          <Card style={{ gap: 12 }}>
            <SwitchRow
              label="Evening nudge"
              hint="“What did you do today?”, with how many things you've logged. A tap opens Add to log."
              value={!!s.logNudgeAt}
              onChange={(v) => updateSettings({ logNudgeAt: v ? '20:30' : '' })}
            />
            {s.logNudgeAt ? <TimeInput label="At" value={s.logNudgeAt} onChange={(v) => updateSettings({ logNudgeAt: v })} /> : null}
          </Card>
          <Card style={{ paddingVertical: 4 }}>
            <Row label="Tags" icon="tag-outline" iconColor={c.accent} first onPress={() => router.push('/tags')} />
          </Card>
        </Section>
      ) : null}

      <Section title="Day">
        <Card>
          <Stepper label={`New day at ${s.resetHour}:00`} value={s.resetHour} min={0} max={6} onChange={(h) => updateSettings({ resetHour: h })} />
        </Card>
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          Checks before this hour count for the day before (for late nights).
        </T>
      </Section>

      {screenTimeAvailable() ? (
        <Section title="Screen time">
          <Card style={{ paddingVertical: 4 }}>
            <Row
              label={usage ? 'Refresh screen time' : 'Allow usage access'}
              icon="cellphone"
              iconColor={usage ? c.done : c.warn}
              first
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
          <T variant="caption" style={{ paddingHorizontal: 4 }}>
            {usage ? 'Screen-time limit items fill in by themselves.' : 'Screen-time limit items need Usage access. It is read on this phone only.'}
          </T>
        </Section>
      ) : null}

      <SyncPanel />

      <Section title="AI weekly summary">
        <Card>
          <SwitchRow
            label="Weekly summary"
            hint="On Sundays your server writes a short summary of the last 7 days (needs sync)."
            value={s.aiReport}
            onChange={(v) => updateSettings({ aiReport: v })}
          />
          <SwitchRow label="Let it read my journal" hint="Off: only names, notes and numbers are sent." value={s.aiReadsWriting} onChange={(v) => updateSettings({ aiReadsWriting: v })} />
        </Card>
      </Section>

      <T variant="small" style={{ textAlign: 'center' }}>
        Questline {Constants.expoConfig?.version ?? ''}
      </T>
    </Screen>
  );
}
