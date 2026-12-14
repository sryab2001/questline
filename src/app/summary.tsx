import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { buildWeeklyInput } from '@/data/summary';
import { useTracker } from '@/data/tracker';
import { cachedReport, requestReport, type WeeklyReport } from '@/review/report';
import { useSyncStatus } from '@/sync/status';
import { useColors } from '@/theme';
import { Button, Card, Screen, T } from '@/ui';

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The last 7 days per item, and an optional AI-written summary of them. */
export default function Summary() {
  const data = useTracker();
  const c = useColors();
  const sync = useSyncStatus();
  const [report, setReport] = useState<WeeklyReport | null>(cachedReport);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const input = buildWeeklyInput(data);

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      setReport(await requestReport(input));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Last 7 days" back="Today">
      <T variant="caption">
        {fmt(input.from)} – {fmt(input.to)}
      </T>
      {input.items.length === 0 && !input.log ? <T variant="caption">Nothing tracked for a full day yet.</T> : null}
      {input.log ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T variant="heading" style={{ flex: 1 }}>
              Things done
            </T>
            <T variant="small">Log</T>
          </View>
          <T>
            {input.log.thingsDone} this week, {input.log.weekBefore} the week before
          </T>
          <T variant="caption">{input.log.byTag.map((t) => [t.tag, ...t.totals, `${t.count}×`].join(' ')).join(' · ')}</T>
        </Card>
      ) : null}
      {input.items.map((it) => (
        <Card key={`${it.list}-${it.name}`}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T variant="heading" style={{ flex: 1 }}>
              {it.name}
            </T>
            <T variant="small">{it.list}</T>
          </View>
          <T>{it.thisWeek}</T>
          <T variant="caption">
            {it.progress ? `${it.progress} · ` : ''}
            {it.daysSinceLast !== undefined ? `${it.daysSinceLast} days since the last · ` : ''}
            {it.change}
            {it.streak !== 'n/a' ? ` · streak ${it.streak}` : ''}
            {it.checksPerDay !== undefined ? ` · ${it.checksPerDay} checks a day` : ''}
            {it.averageMinutes !== undefined ? ` · ${it.averageMinutes} min a day` : ''}
            {it.usualFirstCheck ? ` · usually from ${it.usualFirstCheck}${it.usualLastCheck ? ` to ${it.usualLastCheck}` : ''}` : ''}
          </T>
        </Card>
      ))}

      <Card>
        <T variant="label">AI summary</T>
        {report ? (
          <>
            <T style={{ lineHeight: 22 }}>{report.body}</T>
            <T variant="small">
              Through {fmt(report.through)} · {report.model}
            </T>
          </>
        ) : (
          <T variant="caption">Your server can turn these numbers into a short summary with two suggestions for next week.</T>
        )}
        {error ? <T style={{ color: c.danger }}>{error}</T> : null}
        {sync.signedIn ? (
          busy ? (
            <ActivityIndicator color={c.accent} />
          ) : (
            <Button label={report ? 'Write a new one' : 'Write the summary'} onPress={ask} disabled={input.items.length === 0 && !input.log} />
          )
        ) : (
          <Button label="Set up sync first" variant="ghost" onPress={() => router.push('/settings')} />
        )}
        <T variant="small">
          Sends item names, notes and these numbers{data.settings.aiReadsWriting ? ', plus your journal text' : ''} to the AI service on your server. Never medical
          advice.
        </T>
      </Card>
    </Screen>
  );
}
