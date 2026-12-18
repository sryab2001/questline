import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { NetworkError, PbError } from '@/sync/client';
import { signIn, signOut, syncNow } from '@/sync/engine';
import { useSyncStatus } from '@/sync/status';
import { useColors } from '@/theme';
import { Button, Card, Field, Section, T } from '@/ui';

const STATE_TEXT = { idle: 'Up to date', syncing: 'Syncing…', offline: 'Offline', error: 'Error' } as const;

const ago = (ms: number | null) => {
  if (!ms) return 'never';
  const min = Math.round((Date.now() - ms) / 60_000);
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
};

/** Sign in to your PocketBase server; sync status once signed in. */
export function SyncPanel() {
  const status = useSyncStatus();
  const c = useColors();
  const [url, setUrl] = useState(status.serverUrl ?? '');
  const [email, setEmail] = useState(status.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const connect = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await signIn(url, email, password);
      setPassword('');
    } catch (e) {
      setFormError(
        e instanceof NetworkError
          ? 'Could not reach the server. Check the URL and your connection.'
          : e instanceof PbError && e.status === 400
            ? 'Wrong email or password.'
            : e instanceof Error
              ? e.message
              : String(e),
      );
    } finally {
      setBusy(false);
    }
  };

  if (status.signedIn) {
    const rows: [string, string][] = [
      ['Account', status.email ?? ''],
      ['Server', status.serverUrl ?? ''],
      ['Status', STATE_TEXT[status.state]],
      ['Last sync', ago(status.lastSyncAt)],
      ['Waiting to upload', String(status.pending)],
    ];
    return (
      <Section title="Sync">
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {rows.map(([k, v], i) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 44, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.line }}>
            <T>{k}</T>
            <T muted color={k === 'Status' && status.state === 'error' ? c.danger : undefined} style={{ flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>
              {v}
            </T>
          </View>
        ))}
        {status.error ? <T color={c.danger} style={{ paddingVertical: 8 }}>{status.error}</T> : null}
      </Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Sync now" variant="secondary" style={{ flex: 1 }} disabled={status.state === 'syncing'} onPress={() => syncNow()} />
          <Button
            label="Sign out"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() =>
              Alert.alert('Sign out?', 'Your data stays on this phone and syncs again when you sign back in.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
              ])
            }
          />
        </View>
      </Section>
    );
  }

  return (
    <Section title="Sync">
    <Card>
      <T variant="caption">Back up to your PocketBase server. Everything keeps working offline either way.</T>
      <Field label="Server URL" value={url} onChangeText={setUrl} placeholder="https://your-server" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" />
      {(formError ?? status.error) ? <T color={c.danger}>{formError ?? status.error}</T> : null}
      {busy ? (
        <ActivityIndicator color={c.accent} />
      ) : (
        <Button label="Connect" disabled={!url.trim() || !email.trim() || !password} onPress={connect} />
      )}
      <Button label="Create an account (invite code)" variant="ghost" onPress={() => router.push({ pathname: '/account', params: { mode: 'signup' } })} />
    </Card>
    </Section>
  );
}
