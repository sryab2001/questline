import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import type { TrackedItem } from '@/data/tracker';
import { check, undoLastCheck } from '@/db/actions';
import { type DayKey, daysText, scheduledOn, stockInfo } from '@/engine';
import { useColors } from '@/theme';
import { IconBadge, Ring, T } from '@/ui';

import { ago, clock, colorOf, fmtDay, iconOf } from './item-look';

export { clock } from './item-look';

const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

/** One item on a list page: icon, name, a line of detail, and a ring you tap. */
export function ItemRow({ t, today, now }: { t: TrackedItem; today: DayKey; now: Date }) {
  const c = useColors();
  const { item, summary: s } = t;
  const color = colorOf(item, c);
  const due = item.kind === 'count' ? scheduledOn(item, today) : true;
  const open = () => router.push({ pathname: '/item/[id]', params: { id: item.id } });

  let detail: (string | { text: string; color: string })[] = [];
  let ring: { progress: number; color: string; inner: React.ReactNode; label: string; onPress: () => void; onLongPress?: () => void };

  if (item.kind === 'since' && t.since) {
    const st = t.since;
    const avoid = item.aim === 'avoid';
    detail = [
      st.last ? `Last ${fmtDay(st.last)}` : 'Not logged yet',
      st.overdue
        ? { text: `${-st.dueIn!} ${-st.dueIn! === 1 ? 'day' : 'days'} overdue`, color: c.warn }
        : avoid
          ? st.record.length > st.run.length
            ? `Record ${daysText(st.record.length)}`
            : st.last
              ? 'Your record'
              : ''
          : st.dueIn !== null
            ? st.dueIn === 0
              ? { text: 'Due today', color: c.warn }
              : `Due in ${daysText(st.dueIn)}`
            : st.usualGap
              ? `Usually every ${st.usualGap} days`
              : '',
    ];
    const logToday = async () => {
      await check(item.id);
      success();
    };
    ring = {
      progress: st.last || avoid ? st.progress : 0,
      color: st.overdue ? c.warn : color,
      label: avoid ? `Log ${item.name} today; resets the count` : `Log ${item.name} today`,
      inner: (
        <View style={{ alignItems: 'center' }}>
          <T variant="label" style={{ fontSize: st.days > 999 ? 12 : 15, lineHeight: 17 }}>
            {st.last || avoid ? st.days : '–'}
          </T>
          <T variant="small" style={{ fontSize: 9, lineHeight: 10 }}>
            {st.days === 1 ? 'day' : 'days'}
          </T>
        </View>
      ),
      onPress: () => {
        if (st.last === today) {
          Alert.alert(`${item.name} is logged for today`, 'Open it to change the date or remove it.', [
            { text: 'OK', style: 'cancel' },
            { text: 'Open', onPress: open },
          ]);
          return;
        }
        if (avoid && st.days > 0) {
          Alert.alert(`Log ${item.name} today?`, `This ends your run of ${daysText(st.days).toLowerCase()}.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log it', style: 'destructive', onPress: logToday },
          ]);
          return;
        }
        logToday();
      },
      onLongPress: open,
    };
  } else if (item.kind === 'topics' && t.topicStats) {
    const st = t.topicStats;
    detail = [
      st.total ? `${st.done} of ${st.total} topics` : 'No topics yet',
      s.lastAt ? `studied ${ago(s.lastAt, now.getTime())}` : '',
      st.toReview ? { text: `${st.toReview} to review`, color: c.warn } : '',
    ];
    ring = {
      progress: st.total ? st.done / st.total : 0,
      color,
      label: `Open ${item.name}`,
      inner: (
        <T variant="small" color={c.text} style={{ fontSize: 11 }}>
          {st.total ? `${Math.round((st.done / st.total) * 100)}%` : '0%'}
        </T>
      ),
      onPress: open,
    };
  } else if (item.kind === 'limit') {
    const over = s.today > item.target;
    detail = [over ? { text: `${s.today - item.target} min over`, color: c.danger } : `${s.today} of ${item.target} min today`];
    ring = {
      progress: s.today / item.target,
      color: over ? c.danger : color,
      label: `${item.name}: ${s.today} of ${item.target} minutes`,
      inner: <MaterialCommunityIcons name="cellphone" size={18} color={over ? c.danger : c.muted} />,
      onPress: open,
    };
  } else {
    const multi = item.target > 1 || item.period === 'week';
    const st = stockInfo(item);
    const lowStock = st?.low ? st : null;
    detail = [
      item.note,
      multi ? `${s.progress} of ${item.target}${item.period === 'week' ? ' this week' : ''}` : s.goalMet ? 'Done' : '',
      s.lastAt && s.today ? clock(s.lastAt) : '',
      s.streaks.current > 1 ? `${s.streaks.current}-${s.streaks.unit} streak` : '',
      !due ? 'Not today' : '',
      lowStock ? { text: lowStock.out ? 'Out of stock' : `${lowStock.daysLeft ?? 0} days of stock`, color: c.warn } : '',
    ];
    ring = {
      progress: s.progress / item.target,
      color,
      label: s.goalMet ? `${item.name} done; tap to log another` : `Check ${item.name}`,
      inner: s.goalMet ? (
        <MaterialCommunityIcons name="check" size={20} color={color} />
      ) : (
        <MaterialCommunityIcons name="plus" size={20} color={c.text} />
      ),
      onPress: async () => {
        await check(item.id);
        if (s.progress + 1 === item.target) success();
        else tap();
      },
      onLongPress: async () => {
        if (await undoLastCheck(item.id)) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      },
    };
  }

  const parts = detail.filter(Boolean);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 18, opacity: due ? 1 : 0.55 }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityHint="Opens details and history"
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 14,
          paddingLeft: 14,
          paddingRight: 6,
          borderRadius: 18,
          backgroundColor: pressed ? c.cardPressed : 'transparent',
        })}>
        <IconBadge icon={iconOf(item)} color={color} size={38} />
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="label" numberOfLines={1}>
            {item.name}
          </T>
          {parts.length ? (
            <T variant="caption" numberOfLines={1}>
              {parts.map((p, i) => (
                <T key={i} variant="caption" color={typeof p === 'string' ? undefined : p.color}>
                  {i ? ' · ' : ''}
                  {typeof p === 'string' ? p : p.text}
                </T>
              ))}
            </T>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        onPress={ring.onPress}
        onLongPress={ring.onLongPress}
        delayLongPress={400}
        accessibilityRole="button"
        accessibilityLabel={ring.label}
        accessibilityHint={item.kind === 'count' ? 'Long-press to undo the last check today' : undefined}
        style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
        <Ring size={46} progress={ring.progress} color={ring.color} width={4.5}>
          {ring.inner}
        </Ring>
      </Pressable>
    </View>
  );
}
