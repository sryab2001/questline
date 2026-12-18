// Detail for counted items (meds, habits) and screen-time limits.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { TimeInput } from '@/components/time-input';
import { type TrackedItem, useTracker } from '@/data/tracker';
import { check, deleteCheck, refill } from '@/db/actions';
import { completion, hm, minutesOf, planReminders, scheduledOn, stockInfo, stockText, totalsByDay } from '@/engine';
import { useColors } from '@/theme';
import { Button, Card, Divider, Field, IconButton, Ring, Row, Section, Stat, T } from '@/ui';

import { Heatmap } from './charts';
import { ago, clock, colorOf, fmtDay } from './item-look';

const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);

export function CountDetail({ t }: { t: TrackedItem }) {
  const data = useTracker()!;
  const c = useColors();
  const { item, summary: s } = t;
  const color = colorOf(item, c);
  const limit = item.kind === 'limit';
  const totals = totalsByDay(t.checks);
  const today = data.today;
  const unit = s.streaks.unit;
  const plural = (n: number) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const over = limit && s.today > item.target;
  // The next check reminder (not a refill reminder).
  const next = !limit ? planReminders({ items: [item], checks: t.checks, now: data.now, dayOf: data.dayOf, horizonDays: 2, cap: 50 }).filter((r) => !r.kind)[0] : undefined;
  const kept30 = completion(item, totals, today, 30);

  const onCheck = async () => {
    await check(item.id);
    Haptics.notificationAsync(s.progress + 1 === item.target ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };

  const lastText = s.lastAt
    ? s.lastAt > data.now.getTime() - 86_400_000
      ? `Last ${clock(s.lastAt)} · ${ago(s.lastAt, data.now.getTime())}`
      : `Last ${fmtDay(data.dayOf(new Date(s.lastAt)))}`
    : 'Not checked yet';

  return (
    <>
      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 14 }}>
        <Ring size={168} progress={limit ? s.today / item.target : s.progress / item.target} color={over ? c.danger : color} width={14}>
          <T variant="large" style={{ fontSize: 44, lineHeight: 50 }} color={over ? c.danger : undefined}>
            {limit ? s.today : s.progress}
          </T>
          <T variant="caption">{limit ? `of ${item.target} min` : `of ${item.target}${item.period === 'week' ? ' this week' : ' today'}`}</T>
        </Ring>
        {!limit ? (
          <T variant="caption" style={{ textAlign: 'center' }}>
            {lastText}
            {next ? ` · next reminder ${clock(next.at)}` : ''}
          </T>
        ) : (
          <T variant="caption">{over ? `${s.today - item.target} min over today` : 'Screen time today, read from Android'}</T>
        )}
        {!scheduledOn(item, today) ? <T variant="caption">Not scheduled today</T> : null}
        {!limit ? <Button label={s.goalMet ? 'Log another' : 'Check off'} icon="check" color={color} onPress={onCheck} style={{ alignSelf: 'stretch' }} /> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat icon="fire" iconColor={c.warn} label="Current streak" value={plural(s.streaks.current)} sub={s.streaks.currentFrom ? `Since ${fmtDay(s.streaks.currentFrom)}` : 'Starts with the next one'} />
        <Stat
          icon="trophy-outline"
          iconColor={c.warn}
          label="Longest streak"
          value={plural(s.streaks.longest?.length ?? 0)}
          sub={s.streaks.longest ? `${fmtDay(s.streaks.longest.from)} – ${fmtDay(s.streaks.longest.to, true)}` : '–'}
        />
      </View>

      {stockInfo(item) ? <StockCard t={t} color={color} /> : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <T variant="heading" style={{ flex: 1 }}>
            Last 15 weeks
          </T>
          <T variant="caption">{pct(kept30.rate)} kept in 30 days</T>
        </View>
        <Heatmap item={item} totals={totals} today={today} color={over ? c.danger : color} />
        <Divider />
        <Row label="History and stats" first onPress={() => router.push({ pathname: '/history', params: { id: item.id } })} />
      </Card>

      {!limit ? <TodayLog t={t} color={color} /> : null}
    </>
  );
}

function TodayLog({ t, color }: { t: TrackedItem; color: string }) {
  const data = useTracker()!;
  const c = useColors();
  const [adding, setAdding] = useState(false);
  const nowMin = data.now.getHours() * 60 + data.now.getMinutes();
  const [time, setTime] = useState(hm(Math.max(0, nowMin - 60 - (nowMin % 5))));
  const rows = data.checkRows.filter((r) => r.itemId === t.item.id && r.day === data.today).sort((a, b) => b.at - a.at);

  const addMissed = async () => {
    const at = new Date(data.now);
    at.setHours(Math.floor(minutesOf(time) / 60), minutesOf(time) % 60, 0, 0);
    if (at.getTime() > Date.now()) {
      Alert.alert('That time is still ahead', 'Pick a time earlier today.');
      return;
    }
    await check(t.item.id, at.getTime());
    setAdding(false);
  };

  return (
    <Section title="Today">
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {rows.length === 0 ? (
          <T variant="caption" style={{ paddingVertical: 12 }}>
            Nothing logged yet today.
          </T>
        ) : null}
        {rows.map((r, i) => {
          const prev = rows[i + 1];
          const gap = prev ? Math.round((r.at - prev.at) / 60_000) : null;
          return (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
              <MaterialCommunityIcons name="check-circle" size={20} color={color} />
              <T variant="label" style={{ flex: 1 }}>
                {clock(r.at)}
              </T>
              {gap !== null ? <T variant="caption">{gap < 60 ? `${gap} min` : `${Math.floor(gap / 60)} h ${String(gap % 60).padStart(2, '0')}`} after</T> : null}
              <IconButton
                icon="close"
                size={18}
                color={c.faint}
                label={`Remove the check at ${clock(r.at)}`}
                onPress={() =>
                  Alert.alert('Remove this check?', clock(r.at), [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => deleteCheck(r.id) },
                  ])
                }
              />
            </View>
          );
        })}
      </Card>
      {adding ? (
        <Card>
          <TimeInput label="Checked at" value={time} onChange={setTime} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Cancel" variant="secondary" style={{ flex: 1, backgroundColor: c.fill }} onPress={() => setAdding(false)} />
            <Button label="Add" style={{ flex: 1 }} color={color} onPress={addMissed} />
          </View>
        </Card>
      ) : (
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 40, paddingHorizontal: 4, opacity: pressed ? 0.5 : 1 })}>
          <MaterialCommunityIcons name="clock-edit-outline" size={18} color={c.accent} />
          <T variant="label" color={c.accent}>
            Log one I forgot
          </T>
        </Pressable>
      )}
    </Section>
  );
}

/** Units left, days they'll last, and a refill box. */
function StockCard({ t, color }: { t: TrackedItem; color: string }) {
  const c = useColors();
  const info = stockInfo(t.item)!;
  const [amount, setAmount] = useState('');
  const n = Number(amount.replace(',', '.'));
  const ok = amount.trim() !== '' && Number.isFinite(n) && n >= 0;
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <MaterialCommunityIcons name="package-variant-closed" size={20} color={info.low ? c.warn : color} />
        <T variant="heading" style={{ flex: 1 }}>
          Stock
        </T>
        <T variant="label" color={info.low ? c.warn : undefined}>
          {stockText(info)}
        </T>
      </View>
      {info.low ? <T variant="caption" color={c.warn}>Running low: time to get more.</T> : null}
      <Field value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="How many did you get?" accessibilityLabel="Refill amount" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label="Add to stock"
          color={color}
          style={{ flex: 1 }}
          disabled={!ok}
          onPress={async () => {
            await refill(t.item.id, n);
            setAmount('');
          }}
        />
        <Button
          label="Set to this"
          variant="secondary"
          style={{ flex: 1 }}
          disabled={!ok}
          onPress={async () => {
            await refill(t.item.id, n, true);
            setAmount('');
          }}
        />
      </View>
    </Card>
  );
}
