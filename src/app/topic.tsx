import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { colorOf } from '@/components/item-look';
import { useTracker } from '@/data/tracker';
import { deleteTopic, saveTopic, setTopicDone } from '@/db/actions';
import { safeLink } from '@/engine';
import { useColors } from '@/theme';
import { Button, Card, Chip, Field, Screen, SwitchRow, T } from '@/ui';

/** Add or edit a topic of a learning item. Params: itemId, and id to edit. */
export default function TopicScreen() {
  const { itemId, id } = useLocalSearchParams<{ itemId: string; id?: string }>();
  const data = useTracker();
  const c = useColors();
  const t = data?.byId.get(itemId);
  const existing = id ? t?.topics?.find((r) => r.id === id) : undefined;
  const sections = [...new Set((t?.topics ?? []).map((r) => r.section))];
  const [section, setSection] = useState(existing?.section ?? sections[sections.length - 1] ?? '');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  if (!data || !t) return null;
  const color = colorOf(t.item, c);
  const badLink = link.trim() !== '' && !safeLink(link);

  const save = async (another: boolean) => {
    await saveTopic(t.item.id, id ?? null, { section, title, link, note });
    if (another) {
      setTitle('');
      setLink('');
      setNote('');
    } else router.back();
  };

  return (
    <Screen title={id ? 'Topic' : 'New topic'} back={t.item.name}>
      <Card>
        <Field label="Topic" value={title} onChangeText={setTitle} placeholder="Sliding window" autoFocus={!id} />
        <Field label="Section" value={section} onChangeText={setSection} placeholder="Arrays" />
        {sections.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {sections.map((s) => (
              <Chip key={s || '_'} label={s || 'No section'} selected={section === s} color={color} onPress={() => setSection(s)} />
            ))}
          </ScrollView>
        ) : null}
        <Field label="Study link" value={link} onChangeText={setLink} placeholder="https://neetcode.io/…" autoCapitalize="none" keyboardType="url" />
        {badLink ? <T variant="caption" color={c.danger}>Only web links (https://…) open from a topic.</T> : null}
        <Field label="Notes" value={note} onChangeText={setNote} placeholder="What it is, in your own words" multiline />
      </Card>

      {existing ? (
        <Card>
          <SwitchRow
            label="Learned"
            hint={existing.doneAt ? `On ${new Date(existing.doneAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Counts as a study day'}
            value={!!existing.doneAt}
            onChange={(v) => setTopicDone(existing, v)}
          />
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <Button label={id ? 'Save' : 'Add topic'} color={color} disabled={!title.trim() || badLink} onPress={() => save(false)} />
        {!id ? <Button label="Add and start another" variant="secondary" disabled={!title.trim() || badLink} onPress={() => save(true)} /> : null}
        {existing ? (
          <Button
            label="Delete topic"
            variant="danger"
            onPress={() =>
              Alert.alert(`Delete "${existing.title}"?`, undefined, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    await deleteTopic(existing.id);
                    router.back();
                  },
                },
              ])
            }
          />
        ) : null}
      </View>
    </Screen>
  );
}
