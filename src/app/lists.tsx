import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { addList, deleteList, renameList, reorderLists, reorderItems } from '@/db/actions';
import { radius, useColors } from '@/theme';
import { Button, Card, Field, IconButton, Screen, T } from '@/ui';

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
    <Screen title="Lists">
      <T variant="caption">Each list is a page on the home screen; swipe sideways between them.</T>
      {lists.map((l, i) => {
        const items = data.inList(l.id);
        const archived = [...data.byId.values()].filter((t) => t.row.listId === l.id && t.row.archived);
        return (
          <Card key={l.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <TextInput
                defaultValue={l.name}
                onEndEditing={(e) => e.nativeEvent.text.trim() !== l.name && renameList(l.id, e.nativeEvent.text)}
                style={{ flex: 1, fontSize: 17, fontWeight: '600', color: c.text, paddingVertical: 6 }}
                accessibilityLabel={`List name: ${l.name}`}
              />
              <IconButton icon="arrow-up" label={`Move ${l.name} up`} onPress={() => i > 0 && reorderLists(move(lists.map((x) => x.id), i, -1))} />
              <IconButton
                icon="arrow-down"
                label={`Move ${l.name} down`}
                onPress={() => i < lists.length - 1 && reorderLists(move(lists.map((x) => x.id), i, 1))}
              />
              <IconButton icon="delete-outline" label={`Delete ${l.name}`} color={c.danger} onPress={() => remove(l.id, l.name, items.length + archived.length)} />
            </View>
            {items.map((t, j) => (
              <View key={t.row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4 }}>
                <Pressable style={{ flex: 1, minHeight: 36, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/item/[id]', params: { id: t.row.id } })}>
                  <T>{t.item.name}</T>
                </Pressable>
                <IconButton icon="chevron-up" size={20} label={`Move ${t.item.name} up`} onPress={() => j > 0 && reorderItems(move(items.map((x) => x.row.id), j, -1))} />
                <IconButton
                  icon="chevron-down"
                  size={20}
                  label={`Move ${t.item.name} down`}
                  onPress={() => j < items.length - 1 && reorderItems(move(items.map((x) => x.row.id), j, 1))}
                />
              </View>
            ))}
            {archived.length ? (
              <View style={{ gap: 4, paddingTop: 4 }}>
                <T variant="small">ARCHIVED</T>
                {archived.map((t) => (
                  <Pressable
                    key={t.row.id}
                    onPress={() => router.push({ pathname: '/item/[id]', params: { id: t.row.id } })}
                    style={{ minHeight: 32, justifyContent: 'center', paddingLeft: 4, borderRadius: radius.control }}>
                    <T muted>{t.item.name}</T>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Card>
        );
      })}
      <Card>
        <Field label="New list" value={name} onChangeText={setName} placeholder="Workouts, Eye care, Evening…" />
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
    </Screen>
  );
}
