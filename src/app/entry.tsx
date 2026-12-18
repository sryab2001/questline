// Add a log entry with a time, amount or note, or edit/delete one.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { DayPickerSheet } from '@/components/charts';
import { fmtDay } from '@/components/item-look';
import { TimeInput } from '@/components/time-input';
import { type TrackerData, useTracker } from '@/data/tracker';
import { addEntry, deleteEntry, type EntryRow, updateEntry } from '@/db/actions';
import { addDays, hm, minutesOf } from '@/engine';
import { fonts, itemColor, useColors } from '@/theme';
import { Button, Card, Field, Row, Screen, Section, T } from '@/ui';

const UNITS = ['km', 'min', '₹', 'pages', 'times', 'kg', 'L'];

/** Epoch ms for a day key at "HH:MM" local time. */
const atOf = (day: string, time: string) => {
  const m = minutesOf(time);
  const d = new Date(`${day}T00:00:00`);
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d.getTime();
};

export default function EntryScreen() {
  const { id, listId } = useLocalSearchParams<{ id?: string; listId?: string }>();
  const data = useTracker();
  if (!data) return null;
  const existing = id ? data.lists.flatMap((l) => data.entriesIn(l.id)).find((e) => e.id === id) : undefined;
  if (id && !existing) return null;
  return <Editor key={id ?? 'new'} data={data} existing={existing} listId={existing?.listId ?? listId ?? data.lists.find((l) => l.kind === 'log')?.id ?? ''} />;
}

function Editor({ data, existing, listId }: { data: TrackerData; existing?: EntryRow; listId: string }) {
  const c = useColors();
  const start = existing ? new Date(existing.at) : data.now;
  const [text, setText] = useState(existing?.text ?? '');
  const [tagId, setTagId] = useState(existing?.tagId ?? '');
  const [amount, setAmount] = useState(existing?.amount != null ? String(existing.amount) : '');
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  // The calendar day the entry happened on (not the reset-hour "day"), and its time.
  const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [day, setDay] = useState(localDay(start));
  const [time, setTime] = useState(hm(start.getHours() * 60 + start.getMinutes()));
  const [picking, setPicking] = useState(false);
  const realToday = localDay(data.now);

  const n = Number(amount.replace(',', '.'));
  const at = atOf(day, time);
  const future = at > data.now.getTime() + 60_000;
  // No Log page (e.g. a stale evening nudge after the page was deleted): nowhere to save.
  const ok = !!listId && text.trim().length > 0 && !future && (!amount.trim() || Number.isFinite(n));

  const save = async () => {
    const input = { text, tagId, amount: amount.trim() ? n : null, unit, note, at };
    if (existing) await updateEntry(existing.id, input);
    else await addEntry(listId, input);
    router.back();
  };

  return (
    <Screen title={existing ? 'Edit entry' : 'Add to log'} back="Log">
      {!listId ? (
        <T variant="caption" color={c.danger}>
          There&apos;s no Log page to add this to. Add one in Settings → Lists and order.
        </T>
      ) : null}
      <Card>
        <Field label="What did you do?" value={text} onChangeText={setText} placeholder="Cooked lunch, walked, called Amma…" maxLength={300} autoFocus={!existing} />
      </Card>

      <Section title="Tag">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {data.tags.map((t) => {
            const on = tagId === t.id;
            const col = itemColor(t.color, c);
            return (
              <Pressable
                key={t.id}
                onPress={() => setTagId(on ? '' : t.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: on ? col : c.card }}>
                {!on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} /> : null}
                <T variant="label" color={on ? '#FFFFFF' : c.text}>
                  {t.name}
                </T>
              </Pressable>
            );
          })}
          <Pressable onPress={() => router.push('/tags')} style={{ paddingHorizontal: 14, height: 38, borderRadius: 19, justifyContent: 'center' }} accessibilityRole="button">
            <T variant="label" color={c.accent}>
              Edit tags
            </T>
          </Pressable>
        </View>
      </Section>

      <Section title="Amount (optional)">
        <Card style={{ gap: 10 }}>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="3.2, 45, 1240…"
            placeholderTextColor={c.faint}
            keyboardType="decimal-pad"
            accessibilityLabel="Amount"
            style={{ height: 44, borderRadius: 12, backgroundColor: c.fill, paddingHorizontal: 14, color: c.text, fontFamily: fonts.medium, fontSize: 17 }}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[...new Set([unit, ...UNITS].filter(Boolean))].map((u) => (
              <Pressable
                key={u}
                onPress={() => setUnit(unit === u ? '' : u)}
                accessibilityRole="radio"
                accessibilityState={{ selected: unit === u }}
                style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: unit === u ? c.strong : c.fill }}>
                <T variant="label" color={unit === u ? c.onStrong : c.text}>
                  {u}
                </T>
              </Pressable>
            ))}
          </ScrollView>
          <Field value={UNITS.includes(unit) ? '' : unit} onChangeText={(v) => setUnit(v.slice(0, 20))} placeholder="Other unit (glasses, steps…)" accessibilityLabel="Other unit" />
        </Card>
      </Section>

      <Section title="When">
        <Card style={{ gap: 12 }}>
          <Row label="Day" value={day === realToday ? 'Today' : day === addDays(realToday, -1) ? 'Yesterday' : fmtDay(day, true)} first onPress={() => setPicking(true)} />
          <TimeInput label="Time" value={time} onChange={setTime} />
          {future ? <T variant="caption" color={c.danger}>That time is still ahead. Pick a time that has passed.</T> : null}
        </Card>
      </Section>

      <Section title="Note (optional)">
        <Card>
          <Field value={note} onChangeText={setNote} placeholder="Anything to remember about it" multiline maxLength={4000} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        </Card>
      </Section>

      <Button label={existing ? 'Save' : 'Add to log'} disabled={!ok} onPress={save} />
      {existing ? (
        <Button
          label="Delete entry"
          variant="danger"
          onPress={() =>
            Alert.alert('Delete this entry?', existing.text, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  await deleteEntry(existing.id);
                  router.back();
                },
              },
            ])
          }
        />
      ) : null}

      <DayPickerSheet
        visible={picking}
        today={realToday}
        color={c.strong}
        title="Which day?"
        onPick={(d) => {
          setDay(d);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </Screen>
  );
}
