// Evening alerts about lists family share with you: "Amma · Meds: Eye drops 6/10".
// Runs from the periodic background task and when the app comes to the front, so the
// time is "at or after" the chosen time, not on the minute.
import * as Notifications from 'expo-notifications';

import { readMeta, writeMeta } from '@/db/client';
import { todayKey } from '@/db/actions';
import { type DayKey, minutesOf, scheduledOn } from '@/engine';
import { CHANNEL_ID } from '@/notifications';

import { loadShares, loadSharedList, type Share, type SharedItem } from './api';

const KEY = 'family_prefs';

export interface FamilyPref {
  /** What to call them on this phone ("Amma"); empty = their email. */
  name: string;
  alerts: boolean;
  /** "HH:MM" */
  at: string;
  /** Last day an alert was sent, so there's at most one a day. */
  lastDay?: DayKey;
}

export const DEFAULT_PREF: FamilyPref = { name: '', alerts: false, at: '21:00' };

export function familyPrefs(): Record<string, FamilyPref> {
  try {
    return JSON.parse(readMeta(KEY) ?? '{}') as Record<string, FamilyPref>;
  } catch {
    return {};
  }
}

export function familyPref(shareId: string): FamilyPref {
  return { ...DEFAULT_PREF, ...familyPrefs()[shareId] };
}

export function setFamilyPref(shareId: string, patch: Partial<FamilyPref>) {
  const all = familyPrefs();
  all[shareId] = { ...DEFAULT_PREF, ...all[shareId], ...patch };
  writeMeta(KEY, JSON.stringify(all));
}

export const whoOf = (share: Share) => familyPref(share.id).name || share.ownerEmail;

/** Daily goals still short today, e.g. "Eye drops 6/10". */
export function behindToday(items: SharedItem[], today: DayKey): string[] {
  return items
    .filter((t) => t.item.kind === 'count' && t.item.period === 'day' && scheduledOn(t.item, today) && t.summary.progress < t.item.target)
    .map((t) => `${t.item.name} ${t.summary.progress}/${t.item.target}`);
}

let running = false;

export async function checkFamilyAlerts(now = new Date()) {
  const prefs = familyPrefs();
  if (running || !Object.values(prefs).some((p) => p.alerts)) return;
  running = true;
  try {
    const today = await todayKey(now);
    const minutes = now.getHours() * 60 + now.getMinutes();
    const { withMe } = await loadShares();
    for (const share of withMe) {
      const p = familyPref(share.id);
      if (!p.alerts || p.lastDay === today || minutes < minutesOf(p.at)) continue;
      const data = await loadSharedList(share, today);
      const behind = behindToday(data.items, today);
      setFamilyPref(share.id, { lastDay: today });
      if (!behind.length) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: `${whoOf(share)} · ${data.name}`, body: `Not done yet today: ${behind.join(', ')}`, data: { open: 'family', shareId: share.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: CHANNEL_ID },
      });
    }
  } catch {
    // Offline or signed out: try again next time.
  } finally {
    running = false;
  }
}
