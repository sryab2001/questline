import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { clock } from '@/components/item-row';
import { TimeInput } from '@/components/time-input';
import { type TrackedItem, useTracker } from '@/data/tracker';
import { check, deleteCheck } from '@/db/actions';
import {
  addDays,
  completion,
  type DayKey,
  type DayStatus,
  dayStatus,
  daysBetween,
  hm,
  minutesOf,
  planReminders,
  scheduledOn,
  scheduleText,
  totalsByDay,
  weekday,
} from '@/engine';
import { radius, useColors } from '@/theme';
import { Button, Card, IconButton, Screen, T } from '@/ui';

const fmtDay = (d: DayKey, withYear = false) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });

const ago = (ms: number, now: number) => {
  const min = Math.round((now - ms) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h ${min % 60} min ago` : `${Math.floor(h / 24)} d ago`;
};

const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useTracker();
  const c = useColors();
  const t = data?.byId.get(id);
  if (!data || !t) return null;
  const { item, summary: s } = t;
  const limit = item.kind === 'limit';
  const totals = totalsByDay(t.checks);
  const today = data.today;
  const unit = s.streaks.unit === 'week' ? 'week' : 'day';
  const plural = (n: number) => `${n} ${unit}${n === 1 ? '' : 's'}`;

  const next = planReminders({ items: [item], checks: t.checks, now: data.now, dayOf: data.dayOf, horizonDays: 2, cap: 1 })[0];
  const todayChecks = t.checks.filter((x) => x.day === today).sort((a, b) => b.at - a.at);
  const daysTracked = Math.max(1, daysBetween(item.startDay, today) + 1);
  const allChecks = t.checks.reduce((n, x) => n + x.amount, 0);

  const onCheck = async () => {
    await check(item.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  return (
    <Screen title={item.name} right={<IconButton icon="pencil-outline" label="Edit" onPress={() => router.push({ pathname: '/edit', params: { id: item.id } })} />}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="caption">{limit ? 'Screen time today' : item.period === 'week' ? 'This week' : 'Today'}</T>
            <T variant="big" style={{ color: limit && s.today > item.target ? c.danger : s.goalMet ? c.done : c.text }}>
              {limit ? `${s.today} min` : `${s.progress}/${item.target}`}
            </T>
            <T variant="caption">{[scheduleText(item), item.note].filter(Boolean).join(' · ')}</T>
          </View>
          {!limit ? (
            <Pressable
              onPress={onCheck}
              accessibilityRole="button"
              accessibilityLabel={`Check ${item.name}`}
              style={({ pressed }) => ({
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: s.goalMet ? c.done : c.accent,
                opacity: pressed ? 0.75 : 1,
              })}>
              <MaterialCommunityIcons name={s.goalMet ? 'check-bold' : 'check'} size={34} color={c.card} />
            </Pressable>
          ) : null}
        </View>
        {!limit ? (
          <T variant="caption">
            {s.lastAt ? `Last checked ${clock(s.lastAt)}${s.lastAt > data.now.getTime() - 86_400_000 ? ` (${ago(s.lastAt, data.now.getTime())})` : `, ${fmtDay(data.dayOf(new Date(s.lastAt)))}`}` : 'Not checked yet'}
            {next ? ` · next reminder ${clock(next.at)}` : ''}
          </T>
        ) : null}
        {!scheduledOn(item, today) ? <T variant="caption">Not scheduled today.</T> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }}>
          <T variant="caption">Current streak</T>
          <T variant="title">{plural(s.streaks.current)}</T>
          <T variant="small">{s.streaks.currentFrom ? `since ${fmtDay(s.streaks.currentFrom)}` : 'starts with the next one'}</T>
        </Card>
        <Card style={{ flex: 1 }}>
          <T variant="caption">Longest streak</T>
          <T variant="title">{plural(s.streaks.longest?.length ?? 0)}</T>
          <T variant="small">{s.streaks.longest ? `${fmtDay(s.streaks.longest.from)} → ${fmtDay(s.streaks.longest.to)}` : '–'}</T>
        </Card>
      </View>

      <Card>
        <T variant="label">Kept</T>
        <View style={{ flexDirection: 'row' }}>
          {[
            ['7 days', completion(item, totals, today, 7)],
            ['30 days', completion(item, totals, today, 30)],
            ['All time', completion(item, totals, today)],
          ].map(([label, r]) => {
            const v = r as ReturnType<typeof completion>;
            return (
              <View key={label as string} style={{ flex: 1, gap: 2 }}>
                <T variant="heading">{pct(v.rate)}</T>
                <T variant="small">
                  {label as string} · {v.kept}/{v.total}
                </T>
              </View>
            );
          })}
        </View>
        {!limit ? (
          <T variant="caption">
            {allChecks} checks in {daysTracked} day{daysTracked === 1 ? '' : 's'} · {Math.round((allChecks / daysTracked) * 10) / 10} a day on average
          </T>
        ) : null}
      </Card>

      <Calendar t={t} today={today} totals={totals} />

      {!limit ? <TodayLog t={t} checks={todayChecks} today={today} /> : null}
    </Screen>
  );
}

function Calendar({ t, today, totals }: { t: TrackedItem; today: DayKey; totals: Map<DayKey, number> }) {
  const c = useColors();
  const [offset, setOffset] = useState(0);
  const base = new Date(`${today}T12:00:00`);
  base.setDate(1);
  base.setMonth(base.getMonth() + offset);
  const first = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-01`;
  const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const lead = (weekday(first) + 6) % 7; // Monday first
  const cells: (DayKey | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  const look: Record<DayStatus, { bg: string; fg: string }> = {
    done: { bg: c.done, fg: c.card },
    partial: { bg: c.partialSoft, fg: c.partial },
    missed: { bg: c.dangerSoft, fg: c.danger },
    pending: { bg: c.accentSoft, fg: c.accent },
    off: { bg: 'transparent', fg: c.faint },
    none: { bg: 'transparent', fg: c.faint },
  };

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T variant="label" style={{ flex: 1 }}>
          {base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </T>
        <IconButton icon="chevron-left" label="Previous month" onPress={() => setOffset(offset - 1)} />
        <IconButton icon="chevron-right" label="Next month" onPress={() => setOffset(Math.min(0, offset + 1))} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <T key={i} variant="small" style={{ flex: 1, textAlign: 'center' }}>
            {d}
          </T>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={{ flexDirection: 'row' }}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
            const st = dayStatus(t.item, d, totals.get(d), today);
            const n = totals.get(d) ?? 0;
            const l = look[st];
            return (
              <View key={i} style={{ flex: 1, aspectRatio: 1, padding: 2 }}>
                <View
                  accessible
                  accessibilityLabel={`${fmtDay(d)}: ${st === 'off' ? 'not scheduled' : st}${n ? `, ${n}` : ''}`}
                  style={{
                    flex: 1,
                    borderRadius: radius.control - 4,
                    backgroundColor: l.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: d === today ? 1.5 : 0,
                    borderColor: c.accent,
                  }}>
                  <T variant="small" style={{ color: l.fg, fontWeight: st === 'done' ? '700' : '500' }}>
                    {Number(d.slice(8))}
                  </T>
                </View>
              </View>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
        {(
          [
            ['done', 'Done'],
            ['partial', 'Partly'],
            ['missed', 'Missed'],
          ] as const
        ).map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: look[k].bg, borderWidth: 1, borderColor: look[k].fg }} />
            <T variant="small">{label}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function TodayLog({ t, checks, today }: { t: TrackedItem; checks: TrackedItem['checks']; today: DayKey }) {
  const data = useTracker()!;
  const c = useColors();
  const [adding, setAdding] = useState(false);
  const nowMin = data.now.getHours() * 60 + data.now.getMinutes();
  const [time, setTime] = useState(hm(Math.max(0, nowMin - 60 - (nowMin % 5))));
  const ids = data.checkRows.filter((r) => r.itemId === t.item.id && r.day === today).sort((a, b) => b.at - a.at);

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
    <Card>
      <T variant="label">Today&apos;s checks</T>
      {checks.length === 0 ? <T variant="caption">None yet.</T> : null}
      {ids.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 36 }}>
          <MaterialCommunityIcons name="check-circle" size={18} color={c.done} />
          <T style={{ flex: 1, marginLeft: 10 }}>{clock(r.at)}</T>
          <IconButton
            icon="close"
            size={20}
            label={`Remove the check at ${clock(r.at)}`}
            onPress={() =>
              Alert.alert('Remove this check?', clock(r.at), [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => deleteCheck(r.id) },
              ])
            }
          />
        </View>
      ))}
      {adding ? (
        <>
          <TimeInput label="Checked at" value={time} onChange={setTime} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Cancel" variant="ghost" style={{ flex: 1 }} onPress={() => setAdding(false)} />
            <Button label="Add" style={{ flex: 1 }} onPress={addMissed} />
          </View>
        </>
      ) : (
        <Button label="Log a check I forgot" variant="ghost" icon="clock-edit-outline" onPress={() => setAdding(true)} />
      )}
    </Card>
  );
}
