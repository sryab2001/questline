// Log calendar: a month with a dot per thing done; tap a day to see it with its journal.
// Search answers "when did I last…".
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { monthGrid, monthStart, WEEK_HEAD } from '@/components/charts';
import { clock, fmtDay } from '@/components/item-look';
import { useTracker } from '@/data/tracker';
import { toEntry } from '@/db/queries';
import { addDays, amountText, daysBetween, lastTimes } from '@/engine';
import { fonts, itemColor, useColors } from '@/theme';
import { Card, IconButton, Screen, Section, T } from '@/ui';

const MOOD = ['Awful', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY = ['Drained', 'Tired', 'Steady', 'Energised', 'Charged'];

const sinceText = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`);

export default function LogHistory() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const data = useTracker();
  const c = useColors();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  if (!data) return null;
  const list = data.lists.find((l) => l.id === listId);
  const rows = data.entriesIn(listId ?? '');
  const today = data.today;
  const first = monthStart(today, offset);
  const cells = monthGrid(first);
  const perDay = new Map<string, typeof rows>();
  for (const e of rows) perDay.set(e.day, [...(perDay.get(e.day) ?? []), e]);
  const day = picked ?? today;
  const dayRows = perDay.get(day) ?? [];
  const journal = data.journal.find((j) => j.day === day);
  const results = lastTimes(rows.map(toEntry), query);

  return (
    <Screen title="Calendar" back={list?.name ?? 'Log'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card, borderRadius: 14, paddingHorizontal: 12 }}>
        <MaterialCommunityIcons name="magnify" size={20} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="When did I last…"
          placeholderTextColor={c.faint}
          selectionColor={c.accent}
          accessibilityLabel="Search what you logged"
          style={{ flex: 1, height: 46, color: c.text, fontFamily: fonts.regular, fontSize: 16 }}
        />
        {query ? <IconButton icon="close-circle" size={18} color={c.faint} label="Clear search" onPress={() => setQuery('')} /> : null}
      </View>

      {query.trim() ? (
        results.length ? (
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {results.map((r, i) => (
              <Pressable
                key={r.text}
                onPress={() => {
                  setQuery('');
                  setPicked(r.last);
                  setOffset(monthOffset(today, r.last));
                }}
                accessibilityRole="button"
                style={({ pressed }) => ({ paddingVertical: 10, gap: 2, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line, opacity: pressed ? 0.5 : 1 })}>
                <T variant="label">{r.text}</T>
                <T variant="caption">
                  {sinceText(daysBetween(r.last, today))} · {fmtDay(r.last, true)}
                  {r.count > 1 ? ` · ${r.count} times${r.usualGap ? `, usually every ${r.usualGap} day${r.usualGap === 1 ? '' : 's'}` : ''}` : ''}
                </T>
              </Pressable>
            ))}
          </Card>
        ) : (
          <T variant="caption" style={{ paddingHorizontal: 4 }}>
            Nothing logged matches “{query.trim()}”.
          </T>
        )
      ) : (
        <>
          <Card style={{ gap: 4, padding: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton icon="chevron-left" label="Previous month" onPress={() => setOffset(offset - 1)} color={c.muted} />
              <T variant="label" style={{ flex: 1, textAlign: 'center' }}>
                {new Date(`${first}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </T>
              <IconButton icon="chevron-right" label="Next month" onPress={() => offset < 0 && setOffset(offset + 1)} color={offset < 0 ? c.muted : c.faint} />
            </View>
            <View style={{ flexDirection: 'row' }}>
              {WEEK_HEAD.map((w, i) => (
                <T key={i} variant="small" style={{ flex: 1, textAlign: 'center' }}>
                  {w}
                </T>
              ))}
            </View>
            {Array.from({ length: cells.length / 7 }, (_, w) => (
              <View key={w} style={{ flexDirection: 'row' }}>
                {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
                  if (!d) return <View key={i} style={{ flex: 1, height: 48 }} />;
                  const n = perDay.get(d)?.length ?? 0;
                  const future = d > today;
                  const on = d === day;
                  const colors = (perDay.get(d) ?? []).slice(0, 4).map((e) => {
                    const tag = data.tagById.get(e.tagId);
                    return tag ? itemColor(tag.color, c) : c.muted;
                  });
                  return (
                    <Pressable
                      key={i}
                      disabled={future}
                      onPress={() => setPicked(d)}
                      accessibilityLabel={`${fmtDay(d, true)}: ${n} logged`}
                      accessibilityState={{ selected: on }}
                      style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.strong : 'transparent' }}>
                        <T variant="label" color={on ? c.onStrong : future ? c.faint : c.text} style={{ fontVariant: ['tabular-nums'] }}>
                          {Number(d.slice(8))}
                        </T>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>
                        {colors.map((col, k) => (
                          <View key={k} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Card>

          <Section title={`${day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : fmtDay(day, true)} · ${dayRows.length} ${dayRows.length === 1 ? 'thing' : 'things'}`}>
            {dayRows.length ? (
              <Card style={{ gap: 0, paddingVertical: 4 }}>
                {dayRows.map((e, i) => {
                  const tag = data.tagById.get(e.tagId);
                  return (
                    <Pressable
                      key={e.id}
                      onPress={() => router.push({ pathname: '/entry', params: { id: e.id } })}
                      accessibilityRole="button"
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line, opacity: pressed ? 0.5 : 1 })}>
                      <T variant="caption" style={{ width: 64 }}>
                        {clock(e.at)}
                      </T>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tag ? itemColor(tag.color, c) : c.faint }} />
                      <T style={{ flex: 1 }} numberOfLines={2}>
                        {e.text}
                        {e.amount ? <T variant="label"> {amountText(e.amount, e.unit)}</T> : null}
                      </T>
                    </Pressable>
                  );
                })}
              </Card>
            ) : (
              <T variant="caption" style={{ paddingHorizontal: 4 }}>
                Nothing logged that day.
              </T>
            )}
          </Section>

          <Card onPress={() => router.push({ pathname: '/journal', params: { day } })} accessibilityLabel="Open the journal for this day">
            {journal && (journal.mood || journal.energy || journal.text) ? (
              <>
                <T variant="small">Journal</T>
                {journal.mood || journal.energy ? (
                  <T variant="label">{[journal.mood ? MOOD[journal.mood - 1] : '', journal.energy ? ENERGY[journal.energy - 1] : ''].filter(Boolean).join(' · ')}</T>
                ) : null}
                {journal.text ? <T>{journal.text}</T> : null}
              </>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <MaterialCommunityIcons name="pencil-outline" size={18} color={c.accent} />
                <T color={c.accent}>Write about this day</T>
              </View>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

/** How many months back `day` is from today's month (0 = this month). */
function monthOffset(today: string, day: string) {
  return (Number(day.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(today.slice(5, 7));
}
