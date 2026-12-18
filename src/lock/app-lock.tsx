// Optional app lock: fingerprint, face or the phone's PIN when opening the app, and when
// coming back after a minute away. Per phone (not synced). Notification buttons and the
// widget keep working while locked.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { readMeta, writeMeta } from '@/db/client';
import { useColors } from '@/theme';
import { Button, T } from '@/ui';

const KEY = 'app_lock';
const GRACE_MS = 60_000;

export const appLockOn = () => readMeta(KEY) === '1';

/** Turns the lock on (after a successful unlock, so you can't lock yourself out) or off. */
export async function setAppLock(on: boolean): Promise<string | null> {
  if (on) {
    if (!(await LocalAuthentication.hasHardwareAsync()) && !(await LocalAuthentication.isEnrolledAsync())) {
      return 'This phone has no fingerprint, face unlock or screen lock set up.';
    }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on app lock' });
    if (!r.success) return r.error === 'not_enrolled' ? 'Set up a screen lock in Android settings first.' : null;
  }
  writeMeta(KEY, on ? '1' : '0');
  return null;
}

export function AppLock({ children }: { children: ReactNode }) {
  const c = useColors();
  const [locked, setLocked] = useState(appLockOn);
  const [failed, setFailed] = useState(false);
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Questline' });
      if (r.success) {
        setLocked(false);
        setFailed(false);
      } else setFailed(true);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      // The fingerprint prompt itself briefly backgrounds the app; ignore that.
      if (asking.current) return;
      if (s === 'background') leftAt.current = Date.now();
      if (s === 'active' && appLockOn() && leftAt.current && Date.now() - leftAt.current > GRACE_MS) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
          <MaterialCommunityIcons name="lock-outline" size={44} color={c.text} />
          <T variant="title">Questline is locked</T>
          {failed ? <T muted style={{ textAlign: 'center' }}>Not unlocked. Try again.</T> : null}
          <Button label="Unlock" icon="fingerprint" onPress={unlock} />
        </View>
      ) : null}
    </View>
  );
}
