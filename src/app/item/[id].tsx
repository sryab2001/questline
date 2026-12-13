import { router, useLocalSearchParams } from 'expo-router';
import { Pressable } from 'react-native';

import { CountDetail } from '@/components/detail-count';
import { SinceDetail } from '@/components/detail-since';
import { TopicsDetail } from '@/components/detail-topics';
import { useTracker } from '@/data/tracker';
import { scheduleText } from '@/engine';
import { useColors } from '@/theme';
import { Screen, T } from '@/ui';

/** One item: its progress, streaks or gaps, and history. */
export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useTracker();
  const c = useColors();
  const t = data?.byId.get(id);
  if (!data || !t) return null;
  const { item } = t;
  const list = data.lists.find((l) => l.id === t.row.listId);

  return (
    <Screen
      title={item.name}
      back={list?.name ?? 'Today'}
      subtitle={[item.note, scheduleText(item), item.archived ? 'Archived' : ''].filter(Boolean).join(' · ')}
      right={
        <Pressable
          onPress={() => router.push({ pathname: '/edit', params: { id: item.id } })}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => ({ paddingHorizontal: 10, opacity: pressed ? 0.5 : 1 })}>
          <T variant="body" color={c.accent}>
            Edit
          </T>
        </Pressable>
      }>
      {item.kind === 'since' ? <SinceDetail t={t} /> : item.kind === 'topics' ? <TopicsDetail t={t} /> : <CountDetail t={t} />}
    </Screen>
  );
}
