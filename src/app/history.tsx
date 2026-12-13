import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Heatmap, monthStart, MonthRings } from '@/components/charts';
import { colorOf } from '@/components/item-look';
import { useTracker } from '@/data/tracker';
import { completion, daysBetween, totalsByDay } from '@/engine';
import { useColors } from '@/theme';
import { Card, Screen, Segmented, Stat, T } from '@/ui';

const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);

/** An item's history: a month of rings, or the whole year as a heatmap. */
export default function History() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useTracker();
  const c = useColors();
  const [view, setView] = useState<'month' | 'year'>('month');
  const [offset, setOffset] = useState(0);
  const t = id ? data?.byId.get(id) : undefined;
  if (!data || !t) return null;
  const { item } = t;
  const color = colorOf(item, c);
  const totals = totalsByDay(t.checks);
  const today = data.today;
  const counted = item.kind === 'count' || item.kind === 'limit' || item.kind === 'topics';
  const daysTracked = Math.max(1, daysBetween(item.startDay, today) + 1);
  const all = t.checks.reduce((n, x) => n + x.amount, 0);
  const daysWith = totals.size;

  return (
    <Screen title="History" back={item.name}>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'month', label: 'Month' },
          { value: 'year', label: 'Year' },
        ]}
      />

      <Card>
        {view === 'month' ? (
          <MonthRings item={item} totals={totals} today={today} color={color} first={monthStart(today, offset)} onMonth={(d) => setOffset(Math.min(0, offset + d))} />
        ) : (
          <>
            <T variant="heading">Last 12 months</T>
            <Heatmap item={item} totals={totals} today={today} weeks={52} color={color} />
          </>
        )}
      </Card>

      {item.kind === 'count' || item.kind === 'limit' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(
            [
              ['7 days', completion(item, totals, today, 7)],
              ['30 days', completion(item, totals, today, 30)],
              ['All time', completion(item, totals, today)],
            ] as const
          ).map(([label, r]) => (
            <Stat key={label} label={label} value={pct(r.rate)} sub={`${r.kept} of ${r.total} kept`} />
          ))}
        </View>
      ) : null}

      {counted ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {item.kind === 'limit' ? (
            <Stat label="Average" value={`${Math.round(all / Math.max(1, daysWith))} min`} sub="a day of screen time" />
          ) : (
            <Stat label={item.kind === 'topics' ? 'Study days' : 'Total'} value={item.kind === 'topics' ? String(daysWith) : String(all)} sub={item.kind === 'topics' ? `of ${daysTracked}` : 'checks logged'} />
          )}
          {item.kind === 'count' ? <Stat label="Per day" value={String(Math.round((all / daysTracked) * 10) / 10)} sub="on average" /> : null}
          <Stat label="Tracking" value={`${daysTracked} d`} sub={`since ${new Date(`${item.startDay}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`} />
        </View>
      ) : null}
    </Screen>
  );
}
