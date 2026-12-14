// A Log page: "I did…" with one-tap chips, today's story (what you logged plus your
// tracker checks), and today's journal at the end.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';

import type { TrackerData } from '@/data/tracker';
import { addEntry, deleteEntry, type ListRow } from '@/db/actions';
import { toEntry } from '@/db/queries';
import { amountText, sameKey, suggestions, usualPerDay } from '@/engine';
import { fonts, itemColor, space, useColors } from '@/theme';
import { Card, Row, Section, T } from '@/ui';

import { clock, colorOf, iconOf } from './item-look';

const MOOD = ['Awful', 'Low', 'Okay', 'Good', 'Great'];
const MOOD_ICON = ['emoticon-cry-outline', 'emoticon-sad-outline', 'emoticon-neutral-outline', 'emoticon-happy-outline', 'emoticon-excited-outline'] as const;
const UNITS = ['km', 'min', '₹', 'pages', 'times'];

export function LogPage({ list, data, width }: { list: ListRow; data: TrackerData; width: number }) {
  const c = useColors();
  const all = data.entriesIn(list.id);
  const entries = all.map(toEntry);
  const today = data.today;
  const todays = all.filter((e) => e.day === today);
  const chips = suggestions(entries, today);
  const usual = usualPerDay(entries, today);

  const [text, setText] = useState('');
  const [tagId, setTagId] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState('');
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const amountRef = useRef<TextInput>(null);
  const open = text.trim().length > 0;

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);

  // Typing something logged before picks up its tag and unit.
  const onText = (v: string) => {
    setText(v);
    const hit = chips.find((s) => sameKey(s.text) === sameKey(v));
    if (hit) {
      setTagId(hit.tagId);
      setUnit(hit.unit);
    }
  };

  const log = async (entry: { text: string; tagId: string; amount: number | null; unit: string }) => {
    const id = await addEntry(list.id, { ...entry, note: '', at: Date.now() });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setUndo({ id, text: entry.text });
  };

  const submit = async () => {
    if (!open) return;
    const n = Number(amount.replace(',', '.'));
    await log({ text, tagId, amount: amount.trim() && Number.isFinite(n) ? n : null, unit });
    setText('');
    setAmount('');
    setUnit('');
    setTagId('');
    Keyboard.dismiss();
  };

  const story = [
    ...todays.map((e) => ({ kind: 'entry' as const, at: e.at, e })),
    ...[...data.byId.values()]
      .filter((t) => !t.row.archived)
      .flatMap((t) => t.checks.filter((k) => k.day === today && t.item.kind !== 'limit').map((k) => ({ kind: 'check' as const, at: k.at, t }))),
  ].sort((a, b) => a.at - b.at);
  const journal = data.journal.find((j) => j.day === today);
  const diff = Math.round(todays.length - usual);

  return (
    <ScrollView style={{ width }} contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: 8, gap: 14, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput
            value={text}
            onChangeText={onText}
            onSubmitEditing={submit}
            placeholder="I did…"
            placeholderTextColor={c.faint}
            selectionColor={c.accent}
            returnKeyType="done"
            maxLength={300}
            accessibilityLabel="What did you do?"
            style={{ flex: 1, fontSize: 17, fontFamily: fonts.medium, color: c.text, minHeight: 44 }}
          />
          <Pressable
            onPress={submit}
            disabled={!open}
            accessibilityRole="button"
            accessibilityLabel="Add to log"
            style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: open ? c.strong : c.fill, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <MaterialCommunityIcons name="arrow-up" size={22} color={open ? c.onStrong : c.faint} />
          </Pressable>
        </View>
        {open ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              {data.tags.map((t) => {
                const on = tagId === t.id;
                const col = itemColor(t.color, c);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setTagId(on ? '' : t.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: on ? col : c.fill }}>
                    {!on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} /> : null}
                    <T variant="small" color={on ? '#FFFFFF' : c.text} style={{ fontSize: 13 }}>
                      {t.name}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                ref={amountRef}
                value={amount}
                onChangeText={setAmount}
                placeholder="Amount"
                placeholderTextColor={c.faint}
                keyboardType="decimal-pad"
                accessibilityLabel="Amount (optional)"
                style={{ width: 92, height: 38, borderRadius: 10, backgroundColor: c.fill, paddingHorizontal: 12, color: c.text, fontFamily: fonts.regular, fontSize: 15 }}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
                {[...new Set([unit, ...UNITS].filter(Boolean))].map((u) => (
                  <Pressable
                    key={u}
                    onPress={() => setUnit(unit === u ? '' : u)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: unit === u }}
                    style={{ paddingHorizontal: 11, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: unit === u ? c.strong : c.fill }}>
                    <T variant="small" color={unit === u ? c.onStrong : c.text} style={{ fontSize: 13 }}>
                      {u}
                    </T>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}
      </Card>

      {!open && chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chips.map((s) => {
            const tag = data.tagById.get(s.tagId);
            return (
              <Pressable
                key={sameKey(s.text)}
                onPress={() => {
                  if (s.unit) {
                    setText(s.text);
                    setTagId(s.tagId);
                    setUnit(s.unit);
                    setTimeout(() => amountRef.current?.focus(), 50);
                  } else log({ text: s.text, tagId: s.tagId, amount: null, unit: '' });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Log ${s.text}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: c.card,
                  opacity: pressed ? 0.6 : 1,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                })}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tag ? itemColor(tag.color, c) : c.faint }} />
                <T variant="label" style={{ fontSize: 14 }}>
                  {s.text}
                  {s.unit ? <T variant="caption"> · {s.unit}</T> : null}
                </T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {undo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.strong, borderRadius: 14, paddingHorizontal: 14, height: 44 }}>
          <MaterialCommunityIcons name="check" size={18} color={c.onStrong} />
          <T variant="label" color={c.onStrong} style={{ flex: 1 }} numberOfLines={1}>
            Logged {undo.text}
          </T>
          <Pressable
            onPress={() => {
              deleteEntry(undo.id);
              setUndo(null);
            }}
            hitSlop={10}
            accessibilityRole="button">
            <T variant="label" color={c.onStrong} style={{ fontFamily: fonts.bold }}>
              Undo
            </T>
          </Pressable>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 4 }}>
        <T variant="heading" style={{ flex: 1 }}>
          {todays.length === 0 ? 'Nothing logged yet' : `${todays.length} ${todays.length === 1 ? 'thing' : 'things'} today`}
        </T>
        {usual > 0 && todays.length > 0 ? <T variant="caption">{diff > 0 ? `${diff} more than usual` : diff < 0 ? `usually ${Math.round(usual)}` : 'about usual'}</T> : null}
      </View>

      {story.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {story.map((s, i) => {
            const border = { borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line };
            if (s.kind === 'check') {
              const col = colorOf(s.t.item, c);
              return (
                <Pressable
                  key={`c${s.at}${s.t.item.id}`}
                  onPress={() => router.push({ pathname: '/item/[id]', params: { id: s.t.item.id } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, ...border }}>
                  <T variant="caption" style={{ width: 64 }}>
                    {clock(s.at)}
                  </T>
                  <MaterialCommunityIcons name={iconOf(s.t.item)} size={16} color={col} />
                  <T muted style={{ flex: 1 }} numberOfLines={1}>
                    {s.t.item.name}
                  </T>
                </Pressable>
              );
            }
            const tag = data.tagById.get(s.e.tagId);
            return (
              <Pressable
                key={s.e.id}
                onPress={() => router.push({ pathname: '/entry', params: { id: s.e.id } })}
                accessibilityRole="button"
                accessibilityHint="Edit this entry"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, opacity: pressed ? 0.5 : 1, ...border })}>
                <T variant="caption" style={{ width: 64 }}>
                  {clock(s.at)}
                </T>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tag ? itemColor(tag.color, c) : c.faint, marginHorizontal: 3 }} />
                <T style={{ flex: 1 }} numberOfLines={2}>
                  {s.e.text}
                  {s.e.amount ? <T variant="label"> {amountText(s.e.amount, s.e.unit)}</T> : null}
                </T>
                {s.e.note ? <MaterialCommunityIcons name="note-text-outline" size={16} color={c.faint} /> : null}
              </Pressable>
            );
          })}
        </Card>
      ) : (
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          Write anything you got done, big or small. Things you log often turn into one-tap buttons.
        </T>
      )}

      <Section title="How was today?">
        <Card onPress={() => router.push('/journal')} accessibilityLabel="Open journal">
          {journal && (journal.mood || journal.text) ? (
            <>
              {journal.mood ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialCommunityIcons name={MOOD_ICON[journal.mood - 1]} size={20} color={c.warn} />
                  <T variant="label">{MOOD[journal.mood - 1]}</T>
                </View>
              ) : null}
              {journal.text ? <T numberOfLines={4}>{journal.text}</T> : null}
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MaterialCommunityIcons name="pencil-outline" size={18} color={c.accent} />
              <T color={c.accent}>Add a mood and a few lines</T>
            </View>
          )}
        </Card>
      </Section>

      <Card style={{ paddingVertical: 4 }}>
        <Row label="Totals" icon="chart-bar" iconColor={c.accent} first onPress={() => router.push({ pathname: '/log-stats', params: { listId: list.id } })} />
        <Row label="Calendar and search" icon="calendar-search" iconColor={c.accent} onPress={() => router.push({ pathname: '/log-history', params: { listId: list.id } })} />
        <Row label="Add with time or note" icon="clock-plus-outline" iconColor={c.accent} onPress={() => router.push({ pathname: '/entry', params: { listId: list.id } })} />
        <Row label="Tags" icon="tag-outline" iconColor={c.accent} onPress={() => router.push('/tags')} />
      </Card>
    </ScrollView>
  );
}
