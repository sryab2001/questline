// Tags for log entries: rename, recolour, add, delete.
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { deleteTag, saveTag, type TagRow } from '@/db/actions';
import { colorKeys, fonts, itemColor, useColors } from '@/theme';
import { Button, Card, Field, IconButton, Screen, Section, T } from '@/ui';

export default function Tags() {
  const data = useTracker();
  const c = useColors();
  const [name, setName] = useState('');
  const [color, setColor] = useState('blue');
  if (!data) return null;
  return (
    <Screen title="Tags" back="Log" subtitle="Group what you log: Home, Family, Health… Totals are counted per tag.">
      {data.tags.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {data.tags.map((t, i) => (
            <TagLine key={t.id} tag={t} first={i === 0} />
          ))}
        </Card>
      ) : null}
      <Section title="New tag">
        <Card style={{ gap: 12 }}>
          <Field value={name} onChangeText={setName} placeholder="Garden, Kids, Exercise…" maxLength={100} accessibilityLabel="New tag name" />
          <Swatches value={color} onChange={setColor} />
          <Button
            label="Add tag"
            icon="plus"
            disabled={!name.trim()}
            onPress={async () => {
              await saveTag(null, name, color);
              setName('');
            }}
          />
        </Card>
      </Section>
      <T variant="caption" style={{ paddingHorizontal: 4, color: c.muted }}>
        Deleting a tag keeps its entries; they just lose the tag.
      </T>
    </Screen>
  );
}

function TagLine({ tag, first }: { tag: TagRow; first: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const col = itemColor(tag.color, c);
  return (
    <View style={{ borderTopWidth: first ? 0 : 0.5, borderTopColor: c.line, paddingVertical: 4, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={`Change colour of ${tag.name}`} hitSlop={8}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: col }} />
        </Pressable>
        <TextInput
          defaultValue={tag.name}
          onEndEditing={(e) => e.nativeEvent.text.trim() && e.nativeEvent.text.trim() !== tag.name && saveTag(tag.id, e.nativeEvent.text, tag.color)}
          maxLength={100}
          selectionColor={c.accent}
          accessibilityLabel={`Tag name: ${tag.name}`}
          style={{ flex: 1, fontSize: 17, fontFamily: fonts.medium, color: c.text, paddingVertical: 6 }}
        />
        <IconButton
          icon="trash-can-outline"
          size={18}
          color={c.danger}
          label={`Delete ${tag.name}`}
          onPress={() =>
            Alert.alert(`Delete ${tag.name}?`, 'Its entries stay, without a tag.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => deleteTag(tag.id) },
            ])
          }
        />
      </View>
      {open ? (
        <Swatches
          value={tag.color}
          onChange={(k) => {
            saveTag(tag.id, tag.name, k);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function Swatches({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
      {colorKeys.map((k) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === k }}
          accessibilityLabel={k}
          style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: value === k ? 2 : 0, borderColor: c.text }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: itemColor(k, c) }} />
        </Pressable>
      ))}
    </ScrollView>
  );
}
