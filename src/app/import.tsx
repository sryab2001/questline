import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { addList, importSubjects } from '@/db/actions';
import { parseStudyPlan, type StudyPlan } from '@/engine';
import { itemColor, useColors } from '@/theme';
import { Button, Card, Chip, Screen, Section, T } from '@/ui';

const NEW_LIST = '__new__';

/**
 * Import a study plan (the Prep Map generator's quest file): each subject becomes a
 * Topics item, its chapters sections, its tasks topics. Pick which subjects to add.
 */
export default function ImportPlan() {
  const { listId } = useLocalSearchParams<{ listId?: string }>();
  const data = useTracker();
  const c = useColors();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const learning = data?.lists.find((l) => /learn|study/i.test(l.name));
  const [target, setTarget] = useState<string>(listId ?? learning?.id ?? NEW_LIST);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const color = itemColor('indigo', c);

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    let text: string;
    try {
      text = await new File(res.assets[0].uri).text();
    } catch (e) {
      Alert.alert("Couldn't read the file", e instanceof Error ? e.message : String(e));
      return;
    }
    const r = parseStudyPlan(text);
    if ('error' in r) {
      Alert.alert('Not a study plan', r.error);
      return;
    }
    setPlan(r.plan);
    const first = Math.min(...r.plan.subjects.map((s) => s.wave));
    setPicked(new Set(r.plan.subjects.filter((s) => s.wave === first).map((s) => s.id)));
  };

  // Subjects already in the chosen list (same name) are marked as added.
  const existing = new Set(target === NEW_LIST ? [] : data.inList(target).map((t) => t.item.name.toLowerCase()));
  const waves = plan ? [...new Set(plan.subjects.map((s) => s.wave))].sort((a, b) => a - b) : [];
  const chosen = plan ? plan.subjects.filter((s) => picked.has(s.id) && !existing.has(s.name.toLowerCase())) : [];

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  const run = async () => {
    if (!chosen.length) return;
    setBusy(true);
    try {
      const into = target === NEW_LIST ? await addList('Learning') : target;
      await importSubjects(into, chosen, 'indigo');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.dismissTo('/');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Import a study plan" back="Back" subtitle={plan ? plan.name : 'Each subject becomes an item with its topics to tick off.'}>
      {!plan ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }}>
          <MaterialCommunityIcons name="file-document-outline" size={40} color={color} />
          <T style={{ textAlign: 'center' }}>Pick a study plan file (.json), like the one made from your Prep Map. It&apos;s read on this phone.</T>
          <Button label="Choose file" color={color} onPress={pick} style={{ alignSelf: 'stretch' }} />
        </Card>
      ) : (
        <>
          <Section title="Add to">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.lists.map((l) => (
                <Chip key={l.id} label={l.name} selected={target === l.id} onPress={() => setTarget(l.id)} />
              ))}
              <Chip label="New list: Learning" selected={target === NEW_LIST} onPress={() => setTarget(NEW_LIST)} />
            </View>
          </Section>

          {waves.map((w) => {
            const inWave = plan.subjects.filter((s) => s.wave === w);
            const all = inWave.every((s) => picked.has(s.id));
            return (
              <Section
                key={w}
                title={waves.length > 1 ? `Wave ${w}` : 'Subjects'}
                right={
                  <Pressable
                    onPress={() => {
                      const next = new Set(picked);
                      inWave.forEach((s) => (all ? next.delete(s.id) : next.add(s.id)));
                      setPicked(next);
                    }}
                    hitSlop={8}
                    accessibilityRole="button">
                    <T variant="small" color={c.accent}>
                      {all ? 'Clear' : 'Select all'}
                    </T>
                  </Pressable>
                }>
                <Card style={{ gap: 0, paddingVertical: 4 }}>
                  {inWave.map((s, i) => {
                    const added = existing.has(s.name.toLowerCase());
                    const on = picked.has(s.id) && !added;
                    const topics = s.sections.reduce((n, x) => n + x.topics.length, 0);
                    return (
                      <Pressable
                        key={s.id}
                        disabled={added}
                        onPress={() => toggle(s.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: added }}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          minHeight: 60,
                          borderTopWidth: i ? 0.5 : 0,
                          borderTopColor: c.line,
                          opacity: added ? 0.5 : pressed ? 0.6 : 1,
                        })}>
                        <MaterialCommunityIcons name={added ? 'check-circle' : on ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={24} color={on || added ? color : c.faint} />
                        <View style={{ flex: 1 }}>
                          <T variant="label">{s.name}</T>
                          <T variant="caption">{added ? 'Already added' : `${s.sections.length} sections · ${topics} topics`}</T>
                        </View>
                      </Pressable>
                    );
                  })}
                </Card>
              </Section>
            );
          })}

          <Button label={chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'subject' : 'subjects'}` : 'Pick subjects to add'} color={color} disabled={!chosen.length || busy} onPress={run} />
          <Button label="Choose another file" variant="ghost" onPress={pick} />
        </>
      )}
    </Screen>
  );
}
