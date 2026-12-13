import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemRow } from '@/components/item-row';
import { useAutoSummary } from '@/data/summary';
import { type TrackerData, useTracker } from '@/data/tracker';
import { readMeta, writeMeta } from '@/db/client';
import { addStarterLists, type ListRow } from '@/db/actions';
import { scheduledOn } from '@/engine';
import { radius, space, useColors } from '@/theme';
import { Button, IconButton, T } from '@/ui';

const PAGE_KEY = 'home_page';

/** Home: one page per list. Swipe sideways between lists; tap a tab to jump. */
export default function Home() {
  const data = useTracker();
  const c = useColors();
  const { width } = useWindowDimensions();
  const pager = useRef<FlatList<ListRow>>(null);
  const tabs = useRef<ScrollView>(null);
  const [page, setPage] = useState(() => Number(readMeta(PAGE_KEY) ?? 0) || 0);
  useAutoSummary(data);
  if (!data) return null;
  const { lists } = data;
  const current = Math.min(page, Math.max(0, lists.length - 1));

  const go = (i: number) => {
    setPage(i);
    writeMeta(PAGE_KEY, String(i));
    pager.current?.scrollToIndex({ index: i, animated: true });
  };

  if (lists.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: space.screen, gap: space.gap, justifyContent: 'center' }}>
        <T variant="title">Welcome</T>
        <T muted>Lists are pages you swipe between: one for habits, one for meds, and any others you add.</T>
        <Button label="Start with Habits and Meds" onPress={addStarterLists} />
        <Button label="Make my own lists" variant="secondary" onPress={() => router.push('/lists')} />
        <Button label="Restore from my server" variant="ghost" onPress={() => router.push('/settings')} />
      </SafeAreaView>
    );
  }

  const dateText = data.now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.screen, paddingRight: 8, paddingTop: 8 }}>
        <View style={{ flex: 1 }}>
          <T variant="caption">{dateText}</T>
          <T variant="title">Today</T>
        </View>
        <IconButton icon="notebook-outline" label="Journal" onPress={() => router.push('/journal')} />
        <IconButton icon="chart-box-outline" label="Weekly summary" onPress={() => router.push('/summary')} />
        <IconButton icon="cog-outline" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <ScrollView ref={tabs} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.screen, gap: 8, paddingVertical: 12 }}>
        {lists.map((l, i) => {
          const on = i === current;
          const open = openCount(data, l.id);
          return (
            <Pressable
              key={l.id}
              onPress={() => go(i)}
              onLongPress={() => router.push('/lists')}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{
                minHeight: 36,
                paddingHorizontal: 14,
                borderRadius: radius.pill,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: on ? c.text : c.card,
              }}>
              <T variant="label" style={{ color: on ? c.bg : c.text }}>
                {l.name}
              </T>
              {open > 0 ? (
                <T variant="small" style={{ color: on ? c.bg : c.muted }}>
                  {open}
                </T>
              ) : null}
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => router.push('/lists')}
          accessibilityRole="button"
          accessibilityLabel="Manage lists"
          style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderStyle: 'dashed' }}>
          <T variant="label" muted>
            + List
          </T>
        </Pressable>
      </ScrollView>

      <FlatList
        ref={pager}
        data={lists}
        keyExtractor={(l) => l.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={lists.length ? current : undefined}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== current) {
            setPage(i);
            writeMeta(PAGE_KEY, String(i));
          }
        }}
        renderItem={({ item: list }) => <ListPage list={list} data={data} width={width} />}
      />
    </SafeAreaView>
  );
}

/** Items still open today in a list (for the tab badge). */
function openCount(data: TrackerData, listId: string) {
  return data.inList(listId).filter((t) => t.item.kind === 'count' && scheduledOn(t.item, data.today) && !t.summary.goalMet).length;
}

function ListPage({ list, data, width }: { list: ListRow; data: TrackerData; width: number }) {
  const items = data.inList(list.id);
  const add = () => router.push({ pathname: '/edit', params: { listId: list.id } });
  return (
    <ScrollView style={{ width }} contentContainerStyle={{ paddingHorizontal: space.screen, gap: 10, paddingBottom: 48 }}>
      {items.length === 0 ? (
        <View style={{ paddingVertical: 32, gap: 8, alignItems: 'center' }}>
          <T variant="heading">{list.name} is empty</T>
          <T variant="caption" style={{ textAlign: 'center' }}>
            Add a habit or a med: how often, and when to remind you.
          </T>
        </View>
      ) : (
        items.map((t) => <ItemRow key={t.row.id} t={t} today={data.today} />)
      )}
      <Button label={`Add to ${list.name}`} icon="plus" variant="secondary" onPress={add} />
    </ScrollView>
  );
}
