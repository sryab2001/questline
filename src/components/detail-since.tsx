// Detail for "time since" items: how long it's been, the usual gap, records and a timeline.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { type TrackedItem, useTracker } from '@/data/tracker';
import { check, deleteCheck } from '@/db/actions';
import { type DayKey, daysBetween, daysText, sinceDueDay, spanText } from '@/engine';
import { useColors } from '@/theme';
import { Button, Card, IconButton, Ring, Row, Section, Stat, T } from '@/ui';

import { DayPickerSheet } from './charts';
import { colorOf, fmtDay } from './item-look';

const longDay = (d: DayKey) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function SinceDetail({ t }: { t: TrackedItem }) {
  const data = useTracker()!;
  const c = useColors();
  const [picking, setPicking] = useState(false);
  const { item } = t;
  const st = t.since!;
  const avoid = item.aim === 'avoid';
  const color = st.overdue ? c.warn : colorOf(item, c);
  const today = data.today;

  const log = async (day: DayKey) => {
    const at = day === today ? Date.now() : new Date(`${day}T12:00:00`).getTime();
    await check(item.id, at);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  const logToday = () => {
    if (avoid && st.days > 0) {
      Alert.alert(`Log ${item.name} today?`, `This ends your run of ${daysText(st.days).toLowerCase()}.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log it', style: 'destructive', onPress: () => log(today) },
      ]);
    } else log(today);
  };

  const rows = data.checkRows.filter((r) => r.itemId === item.id).sort((a, b) => b.at - a.at);
  const due = sinceDueDay(item, st.last);
  const headline = st.last || avoid ? st.days : null;

  return (
    <>
      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 14 }}>
        <Ring size={168} progress={headline === null ? 0 : st.progress} color={color} width={14}>
          <T variant="large" style={{ fontSize: 44, lineHeight: 50 }}>
            {headline ?? '–'}
          </T>
          <T variant="caption">{avoid ? `${headline === 1 ? 'day' : 'days'} without` : headline === null ? 'not logged yet' : `${headline === 1 ? 'day' : 'days'} since`}</T>
        </Ring>
        <T variant="caption" style={{ textAlign: 'center' }}>
          {st.last ? `Last ${longDay(st.last)}` : avoid ? `Counting since ${fmtDay(item.startDay, true)}` : 'Log the last time to start counting'}
          {st.overdue ? ` · ${-st.dueIn!} ${-st.dueIn! === 1 ? 'day' : 'days'} overdue` : due && st.dueIn! >= 0 ? ` · due ${st.dueIn === 0 ? 'today' : fmtDay(due)}` : ''}
        </T>
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          <Button label="Log today" icon="check" color={colorOf(item, c)} onPress={logToday} style={{ flex: 1 }} />
          <Button label="Another day" variant="secondary" style={{ flex: 1, backgroundColor: c.fill }} onPress={() => setPicking(true)} />
        </View>
      </Card>

      {avoid ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat icon="timer-outline" label="This run" value={spanText(st.run.length)} sub={`Since ${fmtDay(st.run.from, true)}`} />
          <Stat
            icon="trophy-outline"
            iconColor={c.warn}
            label="Longest run"
            value={spanText(st.record.length)}
            sub={st.record.from === st.run.from ? 'That’s this one' : `${fmtDay(st.record.from)} – ${fmtDay(st.record.to, true)}`}
          />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat icon="sync" label="Usually every" value={st.usualGap ? daysText(st.usualGap) : '–'} sub={st.usualGap ? `Over ${st.count - 1} ${st.count - 1 === 1 ? 'gap' : 'gaps'}` : 'Needs two to tell'} />
          <Stat icon="calendar-range" label="This year" value={`${st.countThisYear}×`} sub={`${st.count} in all`} />
        </View>
      )}

      {!avoid && st.shortestGap && st.longestGap && st.count > 2 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat label="Shortest gap" value={daysText(st.shortestGap.length)} sub={`${fmtDay(st.shortestGap.from)} – ${fmtDay(st.shortestGap.to)}`} />
          <Stat label="Longest gap" value={daysText(st.longestGap.length)} sub={`${fmtDay(st.longestGap.from)} – ${fmtDay(st.longestGap.to)}`} />
        </View>
      ) : null}

      <Section title="Timeline">
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          {rows.length === 0 ? (
            <T variant="caption" style={{ paddingVertical: 12 }}>
              Nothing logged yet. Use Another day to add the last time.
            </T>
          ) : null}
          {rows.map((r, i) => {
            const prev = rows[i + 1];
            const gap = prev ? daysBetween(prev.day, r.day) : null;
            return (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
                <MaterialCommunityIcons name="circle" size={10} color={i === 0 ? colorOf(item, c) : c.faint} />
                <View style={{ flex: 1 }}>
                  <T variant="label">{longDay(r.day)}</T>
                  {gap !== null ? <T variant="caption">{daysText(gap)} after the one before</T> : <T variant="caption">The first one logged</T>}
                </View>
                <IconButton
                  icon="close"
                  size={18}
                  color={c.faint}
                  label={`Remove ${fmtDay(r.day)}`}
                  onPress={() =>
                    Alert.alert('Remove this one?', longDay(r.day), [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Remove', style: 'destructive', onPress: () => deleteCheck(r.id) },
                    ])
                  }
                />
              </View>
            );
          })}
        </Card>
      </Section>

      <Card style={{ paddingVertical: 4 }}>
        <Row label="Calendar" first onPress={() => router.push({ pathname: '/history', params: { id: item.id } })} />
      </Card>

      <DayPickerSheet
        visible={picking}
        today={today}
        color={colorOf(item, c)}
        title={`When was ${item.name.toLowerCase()}?`}
        onClose={() => setPicking(false)}
        onPick={async (d) => {
          setPicking(false);
          await log(d);
        }}
      />
    </>
  );
}
