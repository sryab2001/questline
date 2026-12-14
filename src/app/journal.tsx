import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { deleteJournal, type JournalRow, saveJournal } from '@/db/actions';
import { alpha, radius, useColors } from '@/theme';
import { Button, Card, Field, type IconName, Screen, T } from '@/ui';

const MOOD: { icon: IconName; label: string }[] = [
  { icon: 'emoticon-cry-outline', label: 'Awful' },
  { icon: 'emoticon-sad-outline', label: 'Low' },
  { icon: 'emoticon-neutral-outline', label: 'Okay' },
  { icon: 'emoticon-happy-outline', label: 'Good' },
  { icon: 'emoticon-excited-outline', label: 'Great' },
];
const ENERGY: { icon: IconName; label: string }[] = [
  { icon: 'battery-10', label: 'Drained' },
  { icon: 'battery-30', label: 'Tired' },
  { icon: 'battery-50', label: 'Steady' },
  { icon: 'battery-80', label: 'Energised' },
  { icon: 'battery-charging-100', label: 'Charged' },
];
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** An optional daily journal: a few lines, and how you felt. */
export default function Journal() {
  const data = useTracker();
  // Opened from the Log calendar for a past day.
  const { day: asked } = useLocalSearchParams<{ day?: string }>();
  const [editing, setEditing] = useState<string | null>(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : null);
  if (!data) return null;
  const day = editing ?? data.today;
  const entry = data.journal.find((j) => j.day === day);
  const past = data.journal.filter((j) => j.day !== day);

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
      <Screen title="Journal" back="Today">
        {/* Remount per day so the editor starts from that day's entry. */}
        <Editor key={day} day={day} isToday={day === data.today} entry={entry} onDone={() => setEditing(null)} />
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          Optional. Synced to your own server. The AI summary reads the text only if you allow it in Settings.</T>
        {past.length ? <T variant="small">Earlier</T> : null}
        {past.map((j) => (
          <Card key={j.id} onPress={() => setEditing(j.day)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="label" style={{ flex: 1 }}>
                {dayLabel(j.day)}
              </T>
              {j.mood ? <T variant="small">{MOOD[j.mood - 1].label}</T> : null}
              {j.energy ? <T variant="small">· {ENERGY[j.energy - 1].label}</T> : null}
            </View>
            {j.text ? (
              <T variant="caption" numberOfLines={3}>
                {j.text}
              </T>
            ) : null}
          </Card>
        ))}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Editor({ day, isToday, entry, onDone }: { day: string; isToday: boolean; entry?: JournalRow; onDone: () => void }) {
  const [mood, setMood] = useState(entry?.mood ?? 0);
  const [energy, setEnergy] = useState(entry?.energy ?? 0);
  const [text, setText] = useState(entry?.text ?? '');
  const [saved, setSaved] = useState(false);
  const changed = mood !== (entry?.mood ?? 0) || energy !== (entry?.energy ?? 0) || text.trim() !== (entry?.text ?? '');

  const save = async () => {
    await saveJournal(day, { mood, energy, text: text.trim() });
    setSaved(true);
    if (!isToday) onDone();
  };
  const remove = () =>
    Alert.alert('Delete this entry?', dayLabel(day), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteJournal(entry!.id);
          onDone();
        },
      },
    ]);

  return (
    <Card>
      <T variant="heading">{isToday ? 'Today' : dayLabel(day)}</T>
      <Scale label="Mood" options={MOOD} value={mood} onChange={(v) => setMood(v === mood ? 0 : v)} />
      <Scale label="Energy" options={ENERGY} value={energy} onChange={(v) => setEnergy(v === energy ? 0 : v)} />
      <Field
        label="Notes"
        value={text}
        onChangeText={(t) => {
          setText(t);
          setSaved(false);
        }}
        multiline
        placeholder="What went well, what didn't, what you noticed."
      />
      <Button label={saved && !changed ? 'Saved' : 'Save'} disabled={!changed && !!entry} onPress={save} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {!isToday ? <Button label="Back to today" variant="ghost" style={{ flex: 1 }} onPress={onDone} /> : null}
        {entry ? <Button label="Delete" variant="ghost" style={{ flex: 1 }} onPress={remove} /> : null}
      </View>
    </Card>
  );
}

function Scale({ label, options, value, onChange }: { label: string; options: { icon: IconName; label: string }[]; value: number; onChange: (v: number) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row' }}>
        <T variant="label" style={{ flex: 1 }}>
          {label}
        </T>
        <T variant="caption">{value ? options[value - 1].label : 'Not rated'}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {options.map((o, i) => {
          const on = value === i + 1;
          return (
            <Pressable
              key={o.label}
              onPress={() => onChange(i + 1)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label}: ${o.label}`}
              style={{ flex: 1, height: 48, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? alpha(c.accent, 0.16) : c.fill }}>
              <MaterialCommunityIcons name={o.icon} size={24} color={on ? c.accent : c.muted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
