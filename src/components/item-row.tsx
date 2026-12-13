import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { TrackedItem } from '@/data/tracker';
import { check, undoLastCheck } from '@/db/actions';
import { type DayKey, scheduledOn } from '@/engine';
import { radius, useColors } from '@/theme';
import { Bar, T } from '@/ui';

export const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** One item on a list page: name, progress, last check, and a big check button. */
export function ItemRow({ t, today }: { t: TrackedItem; today: DayKey }) {
  const c = useColors();
  const { item, summary: s } = t;
  const due = scheduledOn(item, today);
  const limit = item.kind === 'limit';
  const progressText = limit
    ? `${s.today} / ${item.target} min`
    : item.target > 1 || item.period === 'week'
      ? `${s.progress}/${item.target}${item.period === 'week' ? ' this week' : ''}`
      : '';
  const sub = [
    item.note,
    !limit && s.lastAt && s.today ? `last ${clock(s.lastAt)}` : '',
    s.streaks.current > 1 ? `${s.streaks.current}-${s.streaks.unit} streak` : '',
    !due ? 'not today' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const over = limit && s.today > item.target;

  const onCheck = async () => {
    await check(item.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const onUndo = async () => {
    if (await undoLastCheck(item.id)) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: radius.card, opacity: due ? 1 : 0.6 }}>
      <Pressable
        onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
        accessibilityRole="button"
        accessibilityHint="Opens details and history"
        style={({ pressed }) => ({ flex: 1, paddingVertical: 14, paddingLeft: 16, paddingRight: 8, gap: 6, borderRadius: radius.card, backgroundColor: pressed ? c.cardPressed : 'transparent' })}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <T variant="heading" style={{ flex: 1, color: s.goalMet && !limit ? c.muted : c.text }} numberOfLines={1}>
            {item.name}
          </T>
          {progressText ? (
            <T variant="label" style={{ color: over ? c.danger : s.goalMet ? c.done : c.muted }}>
              {progressText}
            </T>
          ) : null}
        </View>
        {sub ? (
          <T variant="caption" numberOfLines={1}>
            {sub}
          </T>
        ) : null}
        {item.target > 1 && !limit ? <Bar value={s.progress / item.target} color={s.goalMet ? c.done : c.accent} /> : null}
        {limit ? <Bar value={s.today / item.target} color={over ? c.danger : c.done} /> : null}
      </Pressable>
      {limit ? (
        <View style={{ width: 64, alignItems: 'center' }}>
          <MaterialCommunityIcons name="cellphone" size={24} color={over ? c.danger : c.faint} />
        </View>
      ) : (
        <Pressable
          onPress={onCheck}
          onLongPress={onUndo}
          delayLongPress={400}
          accessibilityRole="button"
          accessibilityLabel={`Check ${item.name}`}
          accessibilityHint="Long-press to undo the last check today"
          style={({ pressed }) => ({ width: 64, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: s.goalMet ? c.done : c.accentSoft,
              borderWidth: s.goalMet ? 0 : 2,
              borderColor: c.accent,
            }}>
            <MaterialCommunityIcons name={s.goalMet ? 'check-bold' : item.target > 1 ? 'plus' : 'check'} size={22} color={s.goalMet ? c.card : c.accent} />
          </View>
        </Pressable>
      )}
    </View>
  );
}
