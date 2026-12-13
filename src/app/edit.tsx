import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { TimeInput } from '@/components/time-input';
import { useTracker } from '@/data/tracker';
import { deleteItem, type ItemInput, saveItem, setArchived } from '@/db/actions';
import { hm, type ItemKind, minutesOf, type Period, type Reminders, scheduleText, WEEKDAYS, weekdaysOf } from '@/engine';
import { screenTimeAvailable } from '@/screen-time';
import { Button, Card, Chip, Divider, Field, Screen, Segmented, Stepper, SwitchRow, T } from '@/ui';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon … Sun

const duration = (min: number) => (min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`);

/** Add or edit an item. Params: id (to edit) or listId (to add into). */
export default function EditItem() {
  const { id, listId } = useLocalSearchParams<{ id?: string; listId?: string }>();
  const data = useTracker();
  const existing = id ? data?.byId.get(id) : undefined;
  const ex = existing?.item;
  const [name, setName] = useState(ex?.name ?? '');
  const [note, setNote] = useState(ex?.note ?? '');
  const [list, setList] = useState(existing?.row.listId ?? listId ?? data?.lists[0]?.id ?? '');
  const [kind, setKind] = useState<ItemKind>(ex?.kind ?? 'count');
  const [target, setTarget] = useState(ex?.target ?? 1);
  const [limit, setLimit] = useState(ex?.kind === 'limit' ? ex.target : 180);
  const [period, setPeriod] = useState<Period>(ex?.period ?? 'day');
  const [days, setDays] = useState<number[] | null>(ex ? weekdaysOf(ex.days) : null);
  const r = ex?.reminders;
  const [times, setTimes] = useState<string[]>(r?.times ?? []);
  const [everyOn, setEveryOn] = useState(!!r?.every);
  const [every, setEvery] = useState(r?.every ?? { minutes: 60, from: '09:00', to: '21:00' });
  const [afterOn, setAfterOn] = useState(!!r?.after);
  const [after, setAfter] = useState(r?.after ?? 60);
  if (!data) return null;

  const daysValue = days && days.length && days.length < 7 ? [...days].sort().join(',') : 'daily';
  const input: ItemInput = {
    listId: list,
    name,
    note,
    kind,
    target: kind === 'limit' ? limit : target,
    period,
    days: daysValue,
    reminders: {
      times: [...new Set(times)].sort(),
      every: everyOn ? every : null,
      after: afterOn ? after : null,
    } satisfies Reminders,
  };

  const save = async () => {
    const saved = await saveItem(id ?? null, input);
    if (id) router.back();
    else router.replace({ pathname: '/item/[id]', params: { id: saved } });
  };

  const remove = () =>
    Alert.alert(`Delete ${ex?.name}?`, 'Its whole history goes too. To keep the history, archive it instead.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteItem(id!);
          router.dismissTo('/');
        },
      },
    ]);

  const toggleDay = (d: number) => {
    const now = days ?? [0, 1, 2, 3, 4, 5, 6];
    const next = now.includes(d) ? now.filter((x) => x !== d) : [...now, d];
    setDays(next.length === 0 || next.length === 7 ? null : next);
  };

  return (
    <Screen title={id ? 'Edit' : 'New item'}>
      <Card>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Eye drops, Walk, Water…" autoFocus={!id} />
        <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Dose or detail: 1 drop, left eye" />
        {data.lists.length > 1 ? (
          <View style={{ gap: 6 }}>
            <T variant="label">List</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.lists.map((l) => (
                <Chip key={l.id} label={l.name} selected={list === l.id} onPress={() => setList(l.id)} />
              ))}
            </View>
          </View>
        ) : null}
      </Card>

      <Card>
        <T variant="label">Goal</T>
        {screenTimeAvailable() ? (
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'count', label: 'Check off' },
              { value: 'limit', label: 'Screen-time limit' },
            ]}
          />
        ) : null}
        {kind === 'limit' ? (
          <>
            <Stepper label="At most" value={limit} onChange={setLimit} min={15} max={1440} step={15} suffix="min" />
            <T variant="caption">Kept on days your total phone use stays under this. Read from Android automatically (allow Usage access in Settings).</T>
          </>
        ) : (
          <>
            <Segmented
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'day', label: 'Per day' },
                { value: 'week', label: 'Per week' },
              ]}
            />
            <Stepper label="Times" value={target} onChange={setTarget} min={1} max={100} />
            {period === 'day' ? (
              <View style={{ gap: 6 }}>
                <T variant="label">On</T>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {ORDER.map((d) => (
                    <Chip key={d} label={WEEKDAYS[d].slice(0, 2)} selected={!days || days.includes(d)} onPress={() => toggleDay(d)} accessibilityLabel={WEEKDAYS[d]} />
                  ))}
                </View>
              </View>
            ) : null}
            <T variant="caption">{scheduleText({ kind, target, period, days: daysValue })}</T>
          </>
        )}
      </Card>

      {kind === 'count' ? (
        <Card>
          <T variant="label">Reminders</T>
          {times.map((t, i) => (
            <View key={i} style={{ gap: 4 }}>
              <TimeInput label="At" value={t} onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))} />
              <Button label="Remove this time" variant="ghost" onPress={() => setTimes(times.filter((_, j) => j !== i))} />
            </View>
          ))}
          <Button
            label="Add a fixed time"
            icon="clock-plus-outline"
            variant="secondary"
            onPress={() => setTimes([...times, times.length ? hm(Math.min(1435, minutesOf(times[times.length - 1]) + 60)) : '09:00'])}
          />
          <Divider />
          <SwitchRow label="Repeat during the day" hint="e.g. every hour from 9 to 9 (look away, blink, drink water)" value={everyOn} onChange={setEveryOn} />
          {everyOn ? (
            <>
              <Stepper label="Every" value={every.minutes} onChange={(m) => setEvery({ ...every, minutes: m })} min={15} max={480} step={15} suffix="min" />
              <TimeInput label="From" value={every.from} onChange={(v) => setEvery({ ...every, from: v })} />
              <TimeInput label="Until" value={every.to} onChange={(v) => setEvery({ ...every, to: v })} />
            </>
          ) : null}
          <Divider />
          <SwitchRow
            label="Remind after each check"
            hint="The next reminder comes this long after you last checked it, until today's goal is met (meds)."
            value={afterOn}
            onChange={setAfterOn}
          />
          {afterOn ? (
            <>
              <Stepper label="Wait" value={after} onChange={setAfter} min={15} max={720} step={15} suffix="min" />
              <T variant="caption">Next reminder {duration(after)} after each check.</T>
            </>
          ) : null}
          <T variant="caption">Reminders stop for the day once the goal is met. Each has ✓ Done and Snooze buttons.</T>
        </Card>
      ) : null}

      <Button label={id ? 'Save' : 'Add'} onPress={save} disabled={!name.trim() || !list} />
      {id && ex ? (
        <>
          <Button
            label={ex.archived ? 'Restore from archive' : 'Archive (keeps history)'}
            variant="secondary"
            onPress={async () => {
              await setArchived(id, !ex.archived);
              router.dismissTo('/');
            }}
          />
          <Button label="Delete" variant="danger" onPress={remove} />
        </>
      ) : null}
    </Screen>
  );
}
