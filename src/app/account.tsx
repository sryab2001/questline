// Sign in, or create an account with an invite code. Optional: the app works without one.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, View } from 'react-native';

import { useTracker } from '@/data/tracker';
import { NetworkError, normalizeServerUrl, PbClient, PbError } from '@/sync/client';
import { signIn, signUp } from '@/sync/engine';
import { useSyncStatus } from '@/sync/status';
import { useColors } from '@/theme';
import { Button, Card, Field, Screen, Segmented, T } from '@/ui';

type Mode = 'signin' | 'signup';

function errorText(e: unknown, mode: Mode) {
  if (e instanceof NetworkError) return 'Could not reach the server. Check the address and your connection.';
  if (e instanceof PbError) {
    if (e.status === 429) return 'Too many tries. Wait about 10 minutes and try again.';
    if (e.status === 404 && mode === 'signup') return 'This server can’t create accounts yet. Ask its owner to update it.';
    if (e.status === 400 && mode === 'signin') return 'Wrong email or password.';
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

export default function Account() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const data = useTracker();
  const status = useSyncStatus();
  const c = useColors();
  const [mode, setMode] = useState<Mode>(params.mode === 'signup' ? 'signup' : 'signin');
  const [url, setUrl] = useState(status.serverUrl ?? data?.settings.serverUrl ?? '');
  const [email, setEmail] = useState(status.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const signup = mode === 'signup';
  const mismatch = signup && confirm.length > 0 && confirm !== password;
  const ready = url.trim() && /\S+@\S+\.\S+/.test(email.trim()) && password.length >= (signup ? 8 : 1) && (!signup || (confirm === password && code.trim().length >= 6));

  const forgot = async () => {
    setError(null);
    setInfo(null);
    try {
      await new PbClient(normalizeServerUrl(url)).requestPasswordReset(email.trim().toLowerCase());
      setInfo('If that email has an account, a reset link is on its way. Check your inbox and spam. (The server needs email set up; if nothing arrives, ask its owner.)');
    } catch (e) {
      setError(errorText(e, 'signup'));
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (signup) await signUp(url, email, password, code);
      else await signIn(url, email, password);
      router.back();
    } catch (e) {
      setError(errorText(e, mode));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
      <Screen title={signup ? 'Create account' : 'Sign in'} back="Back" subtitle="Back up and sync your lists. Everything works offline either way.">
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          options={[
            { value: 'signin', label: 'Sign in' },
            { value: 'signup', label: 'Create account' },
          ]}
        />
        <Card style={{ gap: 14 }}>
          <Field label="Server" value={url} onChangeText={setUrl} placeholder="questline.example.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={signup ? 'new-password' : 'current-password'}
            hint={signup ? 'At least 8 characters.' : undefined}
          />
          {signup ? (
            <>
              <Field label="Password again" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
              {mismatch ? <T variant="caption" color={c.danger}>The passwords don’t match.</T> : null}
              <Field label="Invite code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} hint="From the person who runs the server." />
            </>
          ) : null}
          {error ? <T color={c.danger}>{error}</T> : null}
          {info ? <T variant="caption">{info}</T> : null}
          {busy ? (
            <View style={{ minHeight: 50, justifyContent: 'center' }}>
              <ActivityIndicator color={c.accent} />
            </View>
          ) : (
            <Button label={signup ? 'Create account' : 'Sign in'} disabled={!ready} onPress={submit} />
          )}
          {!signup ? <Button label="Forgot password?" variant="ghost" disabled={!url.trim() || !/\S+@\S+\.\S+/.test(email.trim())} onPress={forgot} /> : null}
        </Card>
        <T variant="caption" style={{ paddingHorizontal: 4 }}>
          {signup
            ? 'Your data goes only to this server. You can use the app without an account and sign in later from Settings.'
            : 'Signing in brings back what’s saved on the server, and keeps this phone in sync.'}
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
