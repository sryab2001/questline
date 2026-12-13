import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { colorOf, iconOf } from '@/components/item-look';
import { useTracker } from '@/data/tracker';
import { addList, deleteList, renameList, reorderItems, reorderLists } from '@/db/actions';
import { fonts, useColors } from '@/theme';
import { Button, Card, Field, IconBadge, IconButton, Row, Screen, Section, T } from '@/ui';

/** Add, rename, reorder and delete lists; reorder the items inside each; find archived items. */
export default function Lists() {
  const data = useTracker();
  const c = useColors();
  const [name, setName] = useState('');
  if (!data) return null;
  const { lists } = data;

  const move = (ids: string[], i: number, d: number) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return next;
  };

  const remove = (id: string, listName: string, count: number) =>
    Alert.alert(`Delete ${listName}?`, count ? `Its ${count} item${count === 1 ? '' : 's'} and all their history go too.` : 'The list is empty.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteList(id) },
    ]);

  return (
    <Screen title="Lists" back="Today" subtitle="Each list is a page on the home screen. Rename any of them.">
      {lists.map((l, i) => {
        const items = data.inList(l.id);
        const archived = [...data.byId.values()].filter((t) => t.row.listId === l.id && t.row.archived);
        return (
          <Section
            key={l.id}
            right={
              <View style={{ flexDirection: 'row' }}>
                <IconButton icon="arrow-up" size={18} color={c.muted} label={`Move ${l.name} up`} onPress={() => i > 0 && reorderLists(move(lists.map((x) => x.id), i, -1))} />
                <IconButton
                  icon="arrow-down"
                  size={18}
                  color={c.muted}
                  label={`Move ${l.name} down`}
                  onPress={() => i < lists.length - 1 && reorderLists(move(lists.map((x) => x.id), i, 1))}
                />
                <IconButton icon="trash-can-outline" size={18} color={c.danger} label={`Delete ${l.name}`} onPress={() => remove(l.id, l.name, items.length + archived.length)} />
              </View>
            }>
            <Card style={{ gap: 0, paddingVertical: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  defaultValue={l.name}
                  onEndEditing={(e) => e.nativeEvent.text.trim() !== l.name && renameList(l.id, e.nativeEvent.text)}
                  style={{ flex: 1, fontSize: 20, fontFamily: fonts.semibold, color: c.text, paddingVertical: 8 }}
                  selectionColor={c.accent}
                  accessibilityLabel={`List name: ${l.name}`}
                />
                <MaterialCommunityIcons name="pencil-outline" size={16} color={c.faint} />
              </View>
              {items.map((t, j) => (
                <View key={t.row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderTopWidth: 0.5, borderTopColor: c.line }}>
                  <IconBadge icon={iconOf(t.item)} color={colorOf(t.item, c)} size={30} />
                  <Pressable style={{ flex: 1, minHeight: 44, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/item/[id]', params: { id: t.row.id } })}>
                    <T>{t.item.name}</T>
                  </Pressable>
                  <IconButton icon="chevron-up" size={20} color={c.muted} label={`Move ${t.item.name} up`} onPress={() => j > 0 && reorderItems(move(items.map((x) => x.row.id), j, -1))} />
                  <IconButton
                    icon="chevron-down"
                    size={20}
                    color={c.muted}
                    label={`Move ${t.item.name} down`}
                    onPress={() => j < items.length - 1 && reorderItems(move(items.map((x) => x.row.id), j, 1))}
                  />
                </View>
              ))}
              {archived.map((t) => (
                <Pressable
                  key={t.row.id}
                  onPress={() => router.push({ pathname: '/item/[id]', params: { id: t.row.id } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderTopWidth: 0.5, borderTopColor: c.line }}>
                  <MaterialCommunityIcons name="archive-outline" size={18} color={c.faint} />
                  <T muted style={{ flex: 1 }}>
                    {t.item.name}
                  </T>
                  <T variant="small">Archived</T>
                </Pressable>
              ))}
            </Card>
          </Section>
        );
      })}

      <Section title="New list">
        <Card>
          <Field value={name} onChangeText={setName} placeholder="Workouts, Eye care, Evening…" accessibilityLabel="New list name" />
          <Button
            label="Add list"
            icon="plus"
            disabled={!name.trim()}
            onPress={async () => {
              await addList(name);
              setName('');
            }}
          />
        </Card>
      </Section>

      <Card style={{ paddingVertical: 4 }}>
        <Row label="Import a study plan" icon="file-import-outline" iconColor={c.accent} first onPress={() => router.push('/import')} />
      </Card>
    </Screen>
  );
}
