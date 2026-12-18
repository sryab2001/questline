import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ICONS, iconOf } from '@/components/item-look';
import { TimeInput } from '@/components/time-input';
import { useTracker } from '@/data/tracker';
import { addList, deleteItem, type ItemInput, saveItem, setArchived } from '@/db/actions';
import { type Aim, hm, type ItemKind, minutesOf, type Period, type Reminders, scheduleText, WEEKDAYS, weekdaysOf } from '@/engine';
import { screenTimeAvailable } from '@/screen-time';
import { alpha, colorKeys, ITEM_COLORS, itemColor, useColors } from '@/theme';
import { Button, Card, Chip, Divider, Field, type IconName, Screen, Section, Segmented, Stepper, SwitchRow, T } from '@/ui';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon … Sun

const duration = (min: number) => (min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`);

const KINDS: { kind: ItemKind; icon: IconName; title: string; text: string }[] = [
  { kind: 'count', icon: 'counter', title: 'Times a day or week', text: 'Meds, water, habits' },
  { kind: 'since', icon: 'calendar-clock', title: 'Time since last', text: 'Haircut, bedsheets, calls' },
  { kind: 'topics', icon: 'school-outline', title: 'Topics to learn', text: 'A subject to tick off' },
  { kind: 'limit', icon: 'cellphone', title: 'Screen-time limit', text: 'Stay under a daily total' },
];

const PLACEHOLDER: Record<ItemKind, string> = {
  count: 'Eye drops',
  since: 'Haircut',
  topics: 'System design',
  limit: 'Phone under 3 hours',
};

/** Add or edit an item. Params: id (to edit) or listId (to add into). */
export default function EditItem() {
  const { id, listId, name: suggested } = useLocalSearchParams<{ id?: string; listId?: string; name?: string }>();
  const data = useTracker();
  const c = useColors();
  const existing = id ? data?.byId.get(id) : undefined;
  const ex = existing?.item;
  const [name, setName] = useState(ex?.name ?? suggested ?? '');
  const [note, setNote] = useState(ex?.note ?? '');
  // Items live on item lists; Log pages hold entries instead.
  const itemLists = data?.lists.filter((l) => l.kind !== 'log') ?? [];
  const [list, setList] = useState(existing?.row.listId ?? (itemLists.some((l) => l.id === listId) ? listId : undefined) ?? itemLists[0]?.id ?? '');
  const [kind, setKind] = useState<ItemKind>(ex?.kind ?? 'count');
  const [color, setColor] = useState(ex?.color ?? colorKeys[(data?.byId.size ?? 0) % colorKeys.length]);
  const [icon, setIcon] = useState(ex?.icon ?? '');
  const [target, setTarget] = useState(ex?.kind === 'count' ? ex.target : 1);
  const [limit, setLimit] = useState(ex?.kind === 'limit' ? ex.target : 180);
  const [remindAfter, setRemindAfter] = useState(ex?.kind === 'since' ? ex.target : 30);
  const [reviewAfter, setReviewAfter] = useState(ex?.kind === 'topics' ? ex.target : 0);
  // Med stock: units left (as text, so it can be cleared), units per check, refill warning.
  const [stockOn, setStockOn] = useState(ex?.stock != null);
  const [stock, setStock] = useState(ex?.stock != null ? String(ex.stock) : '30');
  const [perCheck, setPerCheck] = useState(ex?.perCheck ?? 1);
  const [lowDays, setLowDays] = useState(ex?.lowDays ?? 5);
  const [aim, setAim] = useState<Aim>(ex?.aim ?? 'do');
  const [period, setPeriod] = useState<Period>(ex?.period ?? 'day');
  const [days, setDays] = useState<number[] | null>(ex ? weekdaysOf(ex.days) : null);
  const r = ex?.reminders;
  const [times, setTimes] = useState<string[]>(r?.times ?? []);
  const [sinceTime, setSinceTime] = useState(r?.times?.[0] ?? '09:00');
  const [everyOn, setEveryOn] = useState(!!r?.every);
  const [every, setEvery] = useState(r?.every ?? { minutes: 60, from: '09:00', to: '21:00' });
  const [afterOn, setAfterOn] = useState(!!r?.after);
  const [after, setAfter] = useState(r?.after ?? 60);
  if (!data) return null;

  const tint = itemColor(color, c);
  const daysValue = days && days.length && days.length < 7 ? [...days].sort().join(',') : 'daily';
  const input: ItemInput = {
    listId: list,
    name,
    note,
    kind,
    aim,
    color,
    icon,
    target: kind === 'limit' ? limit : kind === 'since' ? (aim === 'do' ? remindAfter : 0) : kind === 'topics' ? reviewAfter : target,
    period,
    days: daysValue,
    stock: kind === 'count' && stockOn && stock.trim() !== '' && Number.isFinite(Number(stock.replace(',', '.'))) ? Number(stock.replace(',', '.')) : null,
    perCheck,
    lowDays,
    reminders: (kind === 'since'
      ? { times: aim === 'do' && remindAfter > 0 ? [sinceTime] : [], every: null, after: null }
      : kind === 'count'
        ? { times: [...new Set(times)].sort(), every: everyOn ? every : null, after: afterOn ? after : null }
        : { times: [], every: null, after: null }) satisfies Reminders,
  };

  const save = async () => {
    // A phone with only Log pages gets a "Habits" list for its first item.
    const listId = list || (await addList('Habits'));
    const saved = await saveItem(id ?? null, { ...input, listId });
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

  const kinds = KINDS.filter((k) => k.kind !== 'limit' || screenTimeAvailable() || kind === 'limit');
  const back = data.lists.find((l) => l.id === list)?.name ?? 'Back';

  return (
    <Screen title={id ? 'Edit' : 'New item'} back={id ? ex?.name : back}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: alpha(tint, 0.16), alignItems: 'center', justifyContent: 'center' }}>
            <MaterialCommunityIcons name={iconOf({ icon, kind })} size={28} color={tint} />
          </View>
          <View style={{ flex: 1 }}>
            <Field value={name} onChangeText={setName} placeholder={PLACEHOLDER[kind]} autoFocus={!id} accessibilityLabel="Name" />
          </View>
        </View>
        <Field value={note} onChangeText={setNote} placeholder={kind === 'count' ? 'Dose or detail: 1 drop, left eye' : 'Note (optional)'} accessibilityLabel="Note" />
      </Card>

      {!id ? (
        <Section title="How do you track it?">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {kinds.map((k) => {
              const on = kind === k.kind;
              return (
                <Pressable
                  key={k.kind}
                  onPress={() => setKind(k.kind)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${k.title}: ${k.text}`}
                  style={({ pressed }) => ({
                    width: '48%',
                    flexGrow: 1,
                    padding: 14,
                    gap: 6,
                    borderRadius: 18,
                    backgroundColor: c.card,
                    borderWidth: 2,
                    borderColor: on ? tint : 'transparent',
                    opacity: pressed ? 0.7 : 1,
                  })}>
                  <MaterialCommunityIcons name={k.icon} size={22} color={on ? tint : c.muted} />
                  <T variant="label">{k.title}</T>
                  <T variant="caption">{k.text}</T>
                </Pressable>
              );
            })}
          </View>
        </Section>
      ) : null}

      <Section title="Look">
        <Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
            {colorKeys.map((k) => (
              <Pressable
                key={k}
                onPress={() => setColor(k)}
                accessibilityRole="radio"
                accessibilityState={{ selected: color === k }}
                accessibilityLabel={ITEM_COLORS[k].label}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color === k ? itemColor(k, c) : 'transparent' }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: itemColor(k, c) }} />
              </Pressable>
            ))}
          </View>
          <Divider />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>
            {ICONS.map((ic) => {
              const on = iconOf({ icon, kind }) === ic;
              return (
                <Pressable
                  key={ic}
                  onPress={() => setIcon(ic)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={ic.replace(/-/g, ' ')}
                  style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? alpha(tint, 0.16) : 'transparent' }}>
                  <MaterialCommunityIcons name={ic} size={22} color={on ? tint : c.muted} />
                </Pressable>
              );
            })}
          </View>
        </Card>
      </Section>

      {itemLists.length > 1 ? (
        <Section title="List">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {itemLists.map((l) => (
              <Chip key={l.id} label={l.name} selected={list === l.id} onPress={() => setList(l.id)} />
            ))}
          </View>
        </Section>
      ) : null}

      {kind === 'count' ? (
        <>
          <Section title="Goal">
            <Card>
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
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {ORDER.map((d) => (
                    <Chip key={d} label={WEEKDAYS[d].slice(0, 2)} selected={!days || days.includes(d)} color={tint} onPress={() => toggleDay(d)} accessibilityLabel={WEEKDAYS[d]} />
                  ))}
                </View>
              ) : null}
              <T variant="caption">{scheduleText({ kind, target, period, days: daysValue })}</T>
            </Card>
          </Section>

          <Section title="Reminders">
            <Card>
              {times.map((t, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <TimeInput label="At" value={t} onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))} />
                  </View>
                  <Pressable onPress={() => setTimes(times.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove ${t}`} hitSlop={8}>
                    <MaterialCommunityIcons name="minus-circle" size={22} color={c.danger} />
                  </Pressable>
                </View>
              ))}
              <Pressable
                onPress={() => setTimes([...times, times.length ? hm(Math.min(1435, minutesOf(times[times.length - 1]) + 60)) : '09:00'])}
                accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, opacity: pressed ? 0.5 : 1 })}>
                <MaterialCommunityIcons name="plus-circle" size={22} color={c.done} />
                <T>Add a time</T>
              </Pressable>
              <Divider />
              <SwitchRow label="Repeat during the day" hint="Every hour from 9 to 9: look away, blink, water" value={everyOn} onChange={setEveryOn} />
              {everyOn ? (
                <>
                  <Stepper label="Every" value={every.minutes} onChange={(m) => setEvery({ ...every, minutes: m })} min={15} max={480} step={15} suffix="min" />
                  <TimeInput label="From" value={every.from} onChange={(v) => setEvery({ ...every, from: v })} />
                  <TimeInput label="Until" value={every.to} onChange={(v) => setEvery({ ...every, to: v })} />
                </>
              ) : null}
              <Divider />
              <SwitchRow label="Remind after each check" hint="The next one comes this long after you last checked, until the goal is met" value={afterOn} onChange={setAfterOn} />
              {afterOn ? (
                <>
                  <Stepper label="Wait" value={after} onChange={setAfter} min={15} max={720} step={15} suffix="min" />
                  <T variant="caption">Next reminder {duration(after)} after each check.</T>
                </>
              ) : null}
            </Card>
            <T variant="caption" style={{ paddingHorizontal: 4 }}>
              Reminders stop for the day once the goal is met. Each one has Done and Snooze buttons.
            </T>
          </Section>

          <Section title="Stock">
            <Card>
              <SwitchRow label="Track how many are left" hint="Each check uses some; get a reminder before it runs out." value={stockOn} onChange={setStockOn} />
              {stockOn ? (
                <>
                  <Field label="Left now" value={stock} onChangeText={setStock} keyboardType="decimal-pad" placeholder="30" />
                  <Stepper label="Used per check" value={perCheck} onChange={setPerCheck} min={1} max={50} />
                  <Stepper label="Remind when" value={lowDays} onChange={setLowDays} min={1} max={30} suffix="days left" />
                  <T variant="caption">The refill reminder comes at the first reminder time (or 10 AM), once a day.</T>
                </>
              ) : null}
            </Card>
          </Section>
        </>
      ) : null}

      {kind === 'since' ? (
        <Section title="Goal">
          <Card>
            <Segmented
              value={aim}
              onChange={setAim}
              options={[
                { value: 'do', label: 'Do it regularly' },
                { value: 'avoid', label: 'Stay away from it' },
              ]}
            />
            {aim === 'do' ? (
              <>
                <Stepper label="Remind me after" value={remindAfter} onChange={setRemindAfter} min={0} max={365} suffix={remindAfter === 1 ? 'day' : 'days'} zeroLabel="Off" />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {[7, 14, 30, 60, 90].map((n) => (
                    <Chip key={n} label={n < 60 ? `${n} d` : `${n / 30} mo`} selected={remindAfter === n} color={tint} onPress={() => setRemindAfter(n)} />
                  ))}
                </View>
                {remindAfter > 0 ? <TimeInput label="At" value={sinceTime} onChange={setSinceTime} /> : null}
                <T variant="caption">
                  {remindAfter > 0
                    ? `Once it's been ${remindAfter} days, you get a reminder each day at this time until you log it.`
                    : 'No reminders; it just counts the days since the last one.'}
                </T>
              </>
            ) : (
              <T variant="caption">Counts the days without it. Your longest run is the record to beat; logging one starts the count again.</T>
            )}
          </Card>
        </Section>
      ) : null}

      {kind === 'topics' ? (
        <Section title="Reviews">
          <Card>
            <Stepper label="Review a topic after" value={reviewAfter} onChange={setReviewAfter} min={0} max={180} suffix="days" zeroLabel="Off" />
            <T variant="caption">
              {reviewAfter > 0 ? `Topics you've learned come back to review after ${reviewAfter} days.` : 'Learned topics stay done. Turn this on to revisit them later.'}
            </T>
          </Card>
          {!id ? (
            <Pressable onPress={() => router.push({ pathname: '/import', params: { listId: list } })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 40, paddingHorizontal: 4, opacity: pressed ? 0.5 : 1 })}>
              <MaterialCommunityIcons name="file-import-outline" size={18} color={c.accent} />
              <T variant="label" color={c.accent}>
                Import a study plan file instead
              </T>
            </Pressable>
          ) : null}
        </Section>
      ) : null}

      {kind === 'limit' ? (
        <Section title="Goal">
          <Card>
            <Stepper label="At most" value={limit} onChange={setLimit} min={15} max={1440} step={15} suffix="min" />
            <T variant="caption">Kept on days your total phone use stays under this. Read from Android (allow Usage access in Settings).</T>
          </Card>
        </Section>
      ) : null}

      <View style={{ gap: 10 }}>
        <Button label={id ? 'Save' : 'Add'} color={tint} onPress={save} disabled={!name.trim()} />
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
      </View>
    </Screen>
  );
}
