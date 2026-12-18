// Family: lists others share with you (read-only, live), and your lists you share.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { loadShares, removeShare, type Share, shareList } from '@/family/api';
import { whoOf } from '@/family/alerts';
import { NetworkError } from '@/sync/client';
import { useSyncStatus } from '@/sync/status';
import { useColors } from '@/theme';
import { Button, Card, Chip, Field, IconButton, Row, Screen, Section, T } from '@/ui';

const errText = (e: unknown) => (e instanceof NetworkError ? 'Could not reach the server.' : e instanceof Error ? e.message : String(e));

export default function Family() {
  const { listId } = useLocalSearchParams<{ listId?: string }>();
  const data = useTracker();
  const c = useColors();
  const signedIn = useSyncStatus().signedIn;
  const [shares, setShares] = useState<{ mine: Share[]; withMe: Share[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(listId ?? '');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!signedIn) return;
    setError(null);
    loadShares()
      .then(setShares)
      .catch((e) => setError(errText(e)));
  }, [signedIn]);
  useFocusEffect(load);

  if (!data) return null;
  const itemLists = data.lists.filter((l) => l.kind !== 'log');

  if (!signedIn) {
    return (
      <Screen title="Family" back="Settings" subtitle="See a family member's meds or habits live, and share yours.">
        <Card>
          <T>Sharing works through your server, so sign in first. Both of you need an account on the same server.</T>
          <Button label="Sign in" onPress={() => router.push({ pathname: '/account', params: { mode: 'signin' } })} />
        </Card>
      </Screen>
    );
  }

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      await shareList(pick, email);
      setEmail('');
      load();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = (s: Share) =>
    Alert.alert(
      s.mine ? `Stop sharing ${s.listName}?` : `Leave ${s.listName}?`,
      s.mine ? `${s.viewerEmail} won't see it any more.` : `You won't see ${whoOf(s)}'s list any more. They can share it again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: s.mine ? 'Stop sharing' : 'Leave',
          style: 'destructive',
          onPress: () =>
            removeShare(s.id)
              .then(load)
              .catch((e) => setError(errText(e))),
        },
      ],
    );

  return (
    <Screen title="Family" back="Back" subtitle="Read-only: they see your list, never change it." right={<IconButton icon="refresh" label="Refresh" onPress={load} color={c.accent} />}>
      {error ? <T color={c.danger}>{error}</T> : null}
      {!shares && !error ? <ActivityIndicator color={c.accent} /> : null}

      {shares ? (
        <Section title="Shared with me">
          {shares.withMe.length ? (
            <Card style={{ paddingVertical: 4 }}>
              {shares.withMe.map((s, i) => (
                <Row
                  key={s.id}
                  first={i === 0}
                  icon="account-heart-outline"
                  iconColor={c.accent}
                  label={`${whoOf(s)} · ${s.listName}`}
                  onPress={() => router.push({ pathname: '/family-list', params: { id: s.id } })}
                />
              ))}
            </Card>
          ) : (
            <T variant="caption" style={{ paddingHorizontal: 4 }}>
              Nothing yet. Ask them to share a list with your email: {data.settings.serverUrl ? 'the one you signed in with' : 'your account email'}.
            </T>
          )}
        </Section>
      ) : null}

      <Section title="Share one of my lists">
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {itemLists.map((l) => (
              <Chip key={l.id} label={l.name} selected={pick === l.id} onPress={() => setPick(l.id)} />
            ))}
          </View>
          <Field label="Their email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" hint="They need an account on the same server." />
          {busy ? <ActivityIndicator color={c.accent} /> : <Button label="Share" icon="share-variant-outline" disabled={!pick || !/\S+@\S+\.\S+/.test(email.trim())} onPress={share} />}
        </Card>
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          They can see that list&apos;s items and checks, nothing else: not your other lists, log or journal.
        </T>
      </Section>

      {shares?.mine.length ? (
        <Section title="Shared by me">
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {shares.mine.map((s, i) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
                <MaterialCommunityIcons name="share-variant-outline" size={18} color={c.muted} />
                <View style={{ flex: 1 }}>
                  <T>{s.listName}</T>
                  <T variant="caption">{s.viewerEmail}</T>
                </View>
                <IconButton icon="close" size={18} color={c.danger} label={`Stop sharing ${s.listName} with ${s.viewerEmail}`} onPress={() => remove(s)} />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      {shares?.withMe.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {shares.withMe.map((s, i) => (
            <Row key={s.id} first={i === 0} label={`Leave ${whoOf(s)} · ${s.listName}`} danger onPress={() => remove(s)} />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
