// Log totals: things done per week, month or year, per day and per tag.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { monthStart } from '@/components/charts';
import { fmtDay } from '@/components/item-look';
import { useTracker } from '@/data/tracker';
import { addDays, amountText, habitCandidates, periodStats, weekStart } from '@/engine';
import { itemColor, useColors } from '@/theme';
import { Card, IconButton, Row, Screen, Section, Segmented, Stat, T } from '@/ui';
import { toEntry } from '@/db/queries';

type View_ = 'week' | 'month' | 'year';

function range(view: View_, today: string, offset: number): { from: string; to: string; label: string; prevFrom: string; prevTo: string } {
  if (view === 'week') {
    const from = addDays(weekStart(today), offset * 7);
    const to = addDays(from, 6);
    return { from, to, label: offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `Week of ${fmtDay(from)}`, prevFrom: addDays(from, -7), prevTo: addDays(from, -1) };
  }
  if (view === 'month') {
    const from = monthStart(today, offset);
    const to = addDays(monthStart(today, offset + 1), -1);
    const prevFrom = monthStart(today, offset - 1);
    return { from, to, label: new Date(`${from}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), prevFrom, prevTo: addDays(from, -1) };
  }
  const y = Number(today.slice(0, 4)) + offset;
  return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), prevFrom: `${y - 1}-01-01`, prevTo: `${y - 1}-12-31` };
}

export default function LogStats() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const data = useTracker();
  const c = useColors();
  const [view, setView] = useState<View_>('week');
  const [offset, setOffset] = useState(0);
  if (!data) return null;
  const list = data.lists.find((l) => l.id === listId);
  const entries = data.entriesIn(listId ?? '').map(toEntry);
  const today = data.today;
  const r = range(view, today, offset);
  const to = r.to > today ? today : r.to;
  const p = periodStats(entries, r.from, r.to);
  const prev = periodStats(entries, r.prevFrom, r.prevTo).total;
  const diff = p.total - prev;
  const tracked = [...data.byId.values()].map((t) => t.item.name);
  const ideas = offset === 0 && view !== 'year' ? habitCandidates(entries, r.from, to, tracked, view === 'week' ? 4 : 8).slice(0, 2) : [];

  // Bars: days for a week or month, months for a year.
  const bars =
    view === 'year'
      ? Array.from({ length: 12 }, (_, m) => {
          const key = `${r.from.slice(0, 4)}-${String(m + 1).padStart(2, '0')}`;
          return { key, label: new Date(`${key}-15T12:00:00`).toLocaleDateString(undefined, { month: 'narrow' }), count: p.days.filter((d) => d.day.startsWith(key)).reduce((n, d) => n + d.count, 0), future: `${key}-01` > today };
        })
      : p.days.map((d) => ({
          key: d.day,
          label: view === 'week' ? new Date(`${d.day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' }) : Number(d.day.slice(8)) % 5 === 1 ? String(Number(d.day.slice(8))) : '',
          count: d.count,
          future: d.day > today,
          today: d.day === today,
        }));
  const max = Math.max(1, ...bars.map((b) => b.count));
  const activeDays = p.days.filter((d) => d.count > 0 && d.day <= today).length;
  const spanDays = Math.max(1, p.days.filter((d) => d.day <= today).length);

  return (
    <Screen title="Totals" back={list?.name ?? 'Log'}>
      <Segmented
        value={view}
        onChange={(v) => {
          setView(v);
          setOffset(0);
        }}
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
          { value: 'year', label: 'Year' },
        ]}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconButton icon="chevron-left" label="Earlier" onPress={() => setOffset(offset - 1)} color={c.muted} />
        <T variant="heading" style={{ flex: 1, textAlign: 'center' }}>
          {r.label}
        </T>
        <IconButton icon="chevron-right" label="Later" onPress={() => offset < 0 && setOffset(offset + 1)} color={offset < 0 ? c.muted : c.faint} />
      </View>

      <Card style={{ gap: 10 }}>
        <T variant="small">Things done</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <T variant="number" style={{ fontSize: 40, lineHeight: 46 }}>
            {p.total}
          </T>
          {prev || p.total ? <T variant="caption">{diff > 0 ? `${diff} more than the one before` : diff < 0 ? `${-diff} fewer than the one before` : 'same as the one before'}</T> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: view === 'month' ? 2 : 6, height: 96 }} accessibilityLabel="Things done per day">
          {bars.map((b) => (
            <View key={b.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
              <View
                style={{
                  width: '100%',
                  maxWidth: 28,
                  height: b.future ? 3 : Math.max(3, (b.count / max) * 96),
                  borderRadius: view === 'month' ? 3 : 6,
                  backgroundColor: 'today' in b && b.today ? c.strong : b.count ? c.faint : c.track,
                }}
              />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: view === 'month' ? 2 : 6 }}>
          {bars.map((b) => (
            <T key={b.key} variant="small" style={{ flex: 1, textAlign: 'center', fontSize: 11 }} numberOfLines={1}>
              {b.label}
            </T>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat label="Days with something" value={`${activeDays}`} sub={`of ${spanDays}`} />
        <Stat label="Busiest day" value={p.busiest ? `${p.busiest.count}` : '–'} sub={p.busiest ? fmtDay(p.busiest.day) : 'Nothing yet'} />
      </View>

      {p.tags.length ? (
        <Section title="By tag">
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {p.tags.map((t, i) => {
              const tag = data.tagById.get(t.tagId);
              const sums = Object.entries(t.sums).map(([u, v]) => amountText(v, u));
              return (
                <View key={t.tagId || 'none'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tag ? itemColor(tag.color, c) : c.faint }} />
                  <T style={{ flex: 1 }}>{tag?.name ?? 'No tag'}</T>
                  <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                    {[...sums, `${t.count}×`].join(' · ')}
                  </T>
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}

      {ideas.length ? (
        <Section title="Make it a habit?">
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {ideas.map((h, i) => (
              <Row
                key={h.text}
                first={i === 0}
                icon="lightbulb-on-outline"
                iconColor={c.warn}
                label={`${h.text}, ${h.count} times`}
                value="Track it"
                onPress={() => router.push({ pathname: '/edit', params: { name: h.text, listId: data.lists.find((l) => l.kind !== 'log')?.id } })}
              />
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
