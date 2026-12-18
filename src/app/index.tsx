import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemRow } from '@/components/item-row';
import { LogPage } from '@/components/log-page';
import { useAutoSummary } from '@/data/summary';
import { useSyncStatus } from '@/sync/status';
import { type TrackerData, useTracker } from '@/data/tracker';
import { readMeta, writeMeta } from '@/db/client';
import { addStarterLists, addStarterLog, type ListRow } from '@/db/actions';
import { addDays, dayStatus, scheduledOn, totalsByDay, weekStart } from '@/engine';
import { fonts, space, useColors } from '@/theme';
import { Button, IconButton, Ring, T } from '@/ui';

const PAGE_KEY = 'home_page';

/** Home: one page per list. Swipe sideways between lists; tap a tab to jump. */
export default function Home() {
  const data = useTracker();
  const c = useColors();
  const { width } = useWindowDimensions();
  const pager = useRef<FlatList<ListRow>>(null);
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

  if (lists.length === 0) return <Welcome />;

  const dateText = data.now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: space.screen, paddingTop: 10, gap: 6 }}>
        <View style={{ flex: 1 }}>
          <T variant="small">{dateText}</T>
          <T variant="large">Today</T>
        </View>
        <IconButton icon="notebook-outline" label="Journal" onPress={() => router.push('/journal')} filled />
        <IconButton icon="chart-box-outline" label="Last 7 days" onPress={() => router.push('/summary')} filled />
        <IconButton icon="cog-outline" label="Settings" onPress={() => router.push('/settings')} filled />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', backgroundColor: c.scheme === 'dark' ? c.card : '#E4E4EA', borderRadius: 11, padding: 2, minWidth: width - space.screen * 2 }}>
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
                accessibilityLabel={open ? `${l.name}, ${open} open` : l.name}
                style={{
                  flexGrow: 1,
                  minHeight: 34,
                  paddingHorizontal: 14,
                  borderRadius: 9,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  backgroundColor: on ? (c.scheme === 'dark' ? '#636366' : '#FFFFFF') : 'transparent',
                }}>
                <T variant="label" color={on ? c.text : c.muted} style={{ fontSize: 14, fontFamily: on ? fonts.semibold : fonts.medium }}>
                  {l.name}
                </T>
                {open > 0 ? (
                  <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: on ? c.strong : c.faint, alignItems: 'center', justifyContent: 'center' }}>
                    <T variant="small" color={on ? c.onStrong : c.bg} style={{ fontSize: 11, lineHeight: 13 }}>
                      {open}
                    </T>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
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
        renderItem={({ item: list }) => (list.kind === 'log' ? <LogPage list={list} data={data} width={width} /> : <ListPage list={list} data={data} width={width} />)}
      />
    </SafeAreaView>
  );
}

function Welcome() {
  const c = useColors();
  const signedIn = useSyncStatus().signedIn;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 24, gap: 12 }}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.strong, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="check-all" size={34} color={c.onStrong} />
        </View>
        <T variant="large">Track what matters, simply</T>
        <T muted>
          Lists are pages you swipe between. Count your meds and habits, see how long it&apos;s been since a haircut, tick off what you&apos;re learning, or simply note down what you got done.
        </T>
      </View>
      <Button label="Start with Habits, Meds and Self care" onPress={addStarterLists} />
      <Button label="Just a log of what I do each day" variant="secondary" onPress={addStarterLog} />
      <Button label="Make my own lists" variant="ghost" onPress={() => router.push('/lists')} />
      {signedIn ? (
        <T variant="caption" style={{ textAlign: 'center' }}>
          Signed in. Anything saved on your server appears here after the next sync.
        </T>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Sign in" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/account', params: { mode: 'signin' } })} />
          <Button label="Create account" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/account', params: { mode: 'signup' } })} />
        </View>
      )}
    </SafeAreaView>
  );
}

/** Daily items still open today in a list (for the tab badge). */
function openCount(data: TrackerData, listId: string) {
  return data.inList(listId).filter((t) => t.item.kind === 'count' && scheduledOn(t.item, data.today) && !t.summary.goalMet).length;
}

/** This week, Monday to Sunday: how much of the list's daily items got done each day. */
function WeekStrip({ data, listId }: { data: TrackerData; listId: string }) {
  const c = useColors();
  const daily = data.inList(listId).filter((t) => t.item.kind === 'count' && t.item.period === 'day');
  if (!daily.length) return null;
  const totals = new Map(daily.map((t) => [t.item.id, totalsByDay(t.checks)]));
  const monday = weekStart(data.today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 6 }}>
      {days.map((d) => {
        const due = daily.filter((t) => scheduledOn(t.item, d));
        const done = due.filter((t) => dayStatus(t.item, d, totals.get(t.item.id)!.get(d), data.today) === 'done').length;
        const part = due.reduce((n, t) => n + Math.min(1, (totals.get(t.item.id)!.get(d) ?? 0) / t.item.target), 0);
        const future = d > data.today;
        const isToday = d === data.today;
        const full = !future && due.length > 0 && done === due.length;
        const label = new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' });
        return (
          <View key={d} style={{ alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${d}: ${future ? 'ahead' : `${done} of ${due.length} done`}`}>
            <T variant="small" color={isToday ? c.text : c.muted}>
              {label}
            </T>
            {full ? (
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.done, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name="check" size={16} color="#FFFFFF" />
              </View>
            ) : (
              <Ring size={32} progress={future || !due.length ? 0 : part / due.length} color={c.done} width={3}>
                <T variant="small" color={isToday ? c.text : future ? c.faint : c.muted} style={{ fontFamily: isToday ? fonts.bold : fonts.medium }}>
                  {Number(d.slice(8))}
                </T>
              </Ring>
            )}
          </View>
        );
      })}
    </View>
  );
}

function ListPage({ list, data, width }: { list: ListRow; data: TrackerData; width: number }) {
  const c = useColors();
  const items = data.inList(list.id);
  const add = () => router.push({ pathname: '/edit', params: { listId: list.id } });
  return (
    <ScrollView style={{ width }} contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: 8, gap: 10, paddingBottom: 56 }}>
      <WeekStrip data={data} listId={list.id} />
      {items.length === 0 ? (
        <View style={{ paddingVertical: 40, gap: 8, alignItems: 'center' }}>
          <T variant="heading">Add the first thing to track</T>
          <T variant="caption" style={{ textAlign: 'center', maxWidth: 280 }}>
            A med or habit you count, how long since something, or a subject to learn.
          </T>
        </View>
      ) : (
        items.map((t) => <ItemRow key={t.row.id} t={t} today={data.today} now={data.now} />)
      )}
      <Pressable
        onPress={add}
        accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, opacity: pressed ? 0.5 : 1 })}>
        <MaterialCommunityIcons name="plus" size={18} color={c.accent} />
        <T variant="label" color={c.accent}>
          Add to {list.name}
        </T>
      </Pressable>
    </ScrollView>
  );
}
