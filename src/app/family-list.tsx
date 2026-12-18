// A list someone shares with you: live, read-only, with an optional evening alert.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ago, colorOf, iconOf } from '@/components/item-look';
import { TimeInput } from '@/components/time-input';
import { todayKey } from '@/db/actions';
import { type DayKey, scheduleText, scheduledOn, stockInfo, stockText } from '@/engine';
import { behindToday, familyPref, setFamilyPref } from '@/family/alerts';
import { loadShares, loadSharedList, type Share, type SharedItem } from '@/family/api';
import { NetworkError } from '@/sync/client';
import { useColors } from '@/theme';
import { Card, Field, IconButton, Ring, Screen, Section, SwitchRow, T } from '@/ui';


export default function FamilyList() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const [share, setShare] = useState<Share | null>(null);
  const [view, setView] = useState<{ name: string; items: SharedItem[]; today: DayKey; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pref, setPref] = useState(() => familyPref(id ?? ''));

  const load = useCallback(() => {
    setError(null);
    (async () => {
      const { withMe } = await loadShares();
      const s = withMe.find((x) => x.id === id);
      if (!s) throw new Error('This list is no longer shared with you.');
      setShare(s);
      const today = await todayKey();
      const data = await loadSharedList(s, today);
      setView({ ...data, today, at: Date.now() });
    })().catch((e) => setError(e instanceof NetworkError ? 'Could not reach the server.' : e instanceof Error ? e.message : String(e)));
  }, [id]);
  useFocusEffect(load);

  const update = (patch: Partial<typeof pref>) => {
    setFamilyPref(id ?? '', patch);
    setPref(familyPref(id ?? ''));
  };

  const who = pref.name || share?.ownerEmail || 'Family';
  const behind = view ? behindToday(view.items, view.today) : [];

  return (
    <Screen title={view?.name ?? share?.listName ?? 'Shared list'} back="Family" subtitle={who} right={<IconButton icon="refresh" label="Refresh" onPress={load} color={c.accent} />}>
      {error ? <T color={c.danger}>{error}</T> : null}
      {!view && !error ? <ActivityIndicator color={c.accent} /> : null}
      {view ? (
        <>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <MaterialCommunityIcons name={behind.length ? 'alert-circle-outline' : 'check-circle-outline'} size={22} color={behind.length ? c.warn : c.done} />
            <T style={{ flex: 1 }}>{behind.length ? `Not done yet today: ${behind.join(', ')}` : 'Everything due today is done.'}</T>
          </Card>
          {view.items.map((t) => {
            const col = colorOf(t.item, c);
            const due = t.item.kind !== 'count' || t.item.period === 'week' || scheduledOn(t.item, view.today);
            const frac = t.item.kind === 'count' ? Math.min(1, t.summary.progress / t.item.target) : t.summary.today > 0 ? 1 : 0;
            const stock = stockInfo(t.item);
            return (
              <Card key={t.item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Ring size={44} progress={due ? frac : 0} color={col} width={4}>
                  <MaterialCommunityIcons name={iconOf(t.item)} size={18} color={col} />
                </Ring>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="label">{t.item.name}</T>
                  <T variant="caption">
                    {t.item.kind === 'count'
                      ? `${t.summary.progress}/${t.item.target} ${t.item.period === 'week' ? 'this week' : due ? 'today' : '· not due today'}`
                      : scheduleText(t.item)}
                    {t.summary.lastAt ? ` · last ${ago(t.summary.lastAt, view.at)}` : ''}
                  </T>
                  {stock ? (
                    <T variant="caption" color={stock.low ? c.warn : undefined}>
                      {stockText(stock)}
                    </T>
                  ) : null}
                </View>
                {t.summary.streaks.current > 1 ? <T variant="small">{t.summary.streaks.current}-{t.summary.streaks.unit} streak</T> : null}
              </Card>
            );
          })}
          <T variant="caption" style={{ paddingHorizontal: 4 }}>
            Updated {new Date(view.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Their phone needs to sync for new checks to show.
          </T>
        </>
      ) : null}

      <Section title="On this phone">
        <Card style={{ gap: 12 }}>
          <Field label="Call them" value={pref.name} onChangeText={(name) => update({ name: name.slice(0, 40) })} placeholder={share?.ownerEmail ?? 'Amma, Appa…'} />
          <SwitchRow label="Tell me if something's not done" hint="Once a day, if a daily goal is still short at this time." value={pref.alerts} onChange={(alerts) => update({ alerts })} />
          {pref.alerts ? <TimeInput label="At or after" value={pref.at} onChange={(at) => update({ at, lastDay: undefined })} /> : null}
        </Card>
        {pref.alerts ? (
          <T variant="caption" style={{ paddingHorizontal: 4 }}>
            Android runs this check in the background roughly every hour, so the alert can come a little after the time you set.
          </T>
        ) : null}
      </Section>
    </Screen>
  );
}
