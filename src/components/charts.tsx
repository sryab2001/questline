// History views shared by the detail and history screens: a GitHub-style heatmap,
// a month of rings, and a sheet to pick a past day.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { addDays, type DayKey, dayStatus, type Item, weekday, weekStart } from '@/engine';
import { alpha, useColors } from '@/theme';
import { Button, IconButton, Ring, T } from '@/ui';

import { fmtDay } from './item-look';

type Level = 'done' | 'part' | 'empty' | 'blank';

function level(item: Item, day: DayKey, total: number | undefined, today: DayKey): Level {
  const st = dayStatus(item, day, total, today);
  if (st === 'done') return 'done';
  if (item.kind === 'since') return day > today || day < item.startDay ? 'blank' : 'empty';
  if (st === 'off') return 'blank';
  if (st === 'partial' || (st === 'pending' && (total ?? 0) > 0)) return 'part';
  return 'empty';
}

/** Columns of weeks (Mon at the top), ending this week. */
export function Heatmap({ item, totals, today, weeks = 15, color }: { item: Item; totals: Map<DayKey, number>; today: DayKey; weeks?: number; color: string }) {
  const c = useColors();
  const start = addDays(weekStart(today), -7 * (weeks - 1));
  const fill: Record<Level, string> = { done: color, part: alpha(color, 0.4), empty: c.track, blank: 'transparent' };
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={`Last ${weeks} weeks`}>
      {Array.from({ length: weeks }, (_, w) => (
        <View key={w} style={{ flex: 1, gap: 3 }}>
          {Array.from({ length: 7 }, (_, d) => {
            const day = addDays(start, w * 7 + d);
            const lv = day > today ? 'blank' : level(item, day, totals.get(day), today);
            return <View key={d} style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: fill[lv], borderWidth: day === today ? 1 : 0, borderColor: c.text }} />;
          })}
        </View>
      ))}
    </View>
  );
}

const monthDays = (first: DayKey) => {
  const [y, m] = first.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

/** First day of the month `offset` months from `day`'s month. */
export function monthStart(day: DayKey, offset = 0): DayKey {
  const [y, m] = day.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function monthGrid(first: DayKey): (DayKey | null)[] {
  const lead = (weekday(first) + 6) % 7; // Monday first
  const cells: (DayKey | null)[] = [...Array(lead).fill(null), ...Array.from({ length: monthDays(first) }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const WEEK_HEAD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A month where each day is a ring that fills toward the goal; a full day is a solid dot with a tick. */
export function MonthRings({ item, totals, today, color, first, onMonth }: { item: Item; totals: Map<DayKey, number>; today: DayKey; color: string; first: DayKey; onMonth: (offset: number) => void }) {
  const c = useColors();
  const cells = monthGrid(first);
  const title = new Date(`${first}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const goal = item.kind === 'count' ? item.target : 1;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconButton icon="chevron-left" label="Previous month" onPress={() => onMonth(-1)} color={c.muted} />
        <T variant="heading" style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </T>
        <IconButton icon="chevron-right" label="Next month" onPress={() => first < monthStart(today) && onMonth(1)} color={first < monthStart(today) ? c.muted : c.faint} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK_HEAD.map((d, i) => (
          <T key={i} variant="small" style={{ flex: 1, textAlign: 'center' }}>
            {d}
          </T>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={{ flexDirection: 'row' }}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1 }} />;
            const n = totals.get(d) ?? 0;
            const lv = d > today ? 'blank' : level(item, d, n, today);
            const num = Number(d.slice(8));
            const isToday = d === today;
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center', paddingVertical: 3 }} accessible accessibilityLabel={`${fmtDay(d)}: ${lv === 'done' ? 'done' : n ? `${n}` : 'nothing'}`}>
                {lv === 'done' ? (
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialCommunityIcons name="check" size={16} color="#FFFFFF" />
                  </View>
                ) : (
                  <Ring size={34} progress={lv === 'blank' ? 0 : Math.min(1, n / goal)} color={color} width={3} track={lv === 'blank' ? 'transparent' : c.track}>
                    <T variant="small" color={isToday ? c.text : lv === 'blank' ? c.faint : c.muted}>
                      {num}
                    </T>
                  </Ring>
                )}
                {item.kind === 'count' && goal > 1 && n > 0 && lv !== 'done' ? (
                  <T variant="small" style={{ fontSize: 10, lineHeight: 12 }}>
                    {n}
                  </T>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** A sheet to pick a past day (logging something that happened earlier). */
export function DayPickerSheet({ visible, today, color, title, onPick, onClose }: { visible: boolean; today: DayKey; color: string; title: string; onPick: (d: DayKey) => void; onClose: () => void }) {
  const c = useColors();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<DayKey | null>(null);
  const first = monthStart(today, offset);
  const cells = monthGrid(first);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} accessibilityLabel="Close" />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32, gap: 14 }}>
        <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: c.faint }} />
        <T variant="title">{title}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[0, 1, 2].map((n) => {
            const d = addDays(today, -n);
            const on = picked === d;
            return (
              <Pressable
                key={n}
                onPress={() => setPicked(d)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color : c.card }}>
                <T variant="label" color={on ? '#FFFFFF' : c.text}>
                  {n === 0 ? 'Today' : n === 1 ? 'Yesterday' : fmtDay(d)}
                </T>
              </Pressable>
            );
          })}
        </View>
        <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconButton icon="chevron-left" label="Previous month" onPress={() => setOffset(offset - 1)} color={c.muted} />
            <T variant="label" style={{ flex: 1, textAlign: 'center' }}>
              {new Date(`${first}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </T>
            <IconButton icon="chevron-right" label="Next month" onPress={() => offset < 0 && setOffset(offset + 1)} color={offset < 0 ? c.muted : c.faint} />
          </View>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <View key={w} style={{ flexDirection: 'row' }}>
              {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
                if (!d) return <View key={i} style={{ flex: 1, height: 36 }} />;
                const future = d > today;
                const on = picked === d;
                return (
                  <Pressable
                    key={i}
                    disabled={future}
                    onPress={() => setPicked(d)}
                    accessibilityLabel={fmtDay(d, true)}
                    accessibilityState={{ selected: on, disabled: future }}
                    style={{ flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color : 'transparent' }}>
                      <T variant="label" color={on ? '#FFFFFF' : future ? c.faint : d === today ? color : c.text}>
                        {Number(d.slice(8))}
                      </T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <Button
          label={picked ? `Log ${fmtDay(picked, true)}` : 'Pick a day'}
          color={color}
          disabled={!picked}
          onPress={() => {
            if (!picked) return;
            onPick(picked);
            setPicked(null);
            setOffset(0);
          }}
        />
      </View>
    </Modal>
  );
}
