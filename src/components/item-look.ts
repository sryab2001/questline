import type { Item, ItemKind } from '@/engine';
import { itemColor, type Palette } from '@/theme';
import type { IconName } from '@/ui';

const DEFAULT_ICON: Record<ItemKind, IconName> = {
  count: 'check-circle-outline',
  limit: 'cellphone',
  since: 'calendar-clock',
  topics: 'school-outline',
};

/** Icons to pick from in the edit form. */
export const ICONS: IconName[] = [
  'pill',
  'eye-outline',
  'water-outline',
  'cup-water',
  'walk',
  'run',
  'dumbbell',
  'yoga',
  'bed-outline',
  'sleep',
  'food-apple-outline',
  'tooth-outline',
  'meditation',
  'book-open-variant',
  'school-outline',
  'code-tags',
  'brain',
  'pencil-outline',
  'content-cut',
  'hand-back-right-outline',
  'shower-head',
  'spray-bottle',
  'heart-pulse',
  'phone-in-talk-outline',
  'cellphone',
  'leaf',
  'sun-wireless-outline',
  'calendar-clock',
  'check-circle-outline',
  'star-outline',
];

export function iconOf(item: Pick<Item, 'icon' | 'kind'>): IconName {
  return (item.icon || DEFAULT_ICON[item.kind]) as IconName;
}

export function colorOf(item: Pick<Item, 'color'>, c: Palette): string {
  return itemColor(item.color, c);
}

export const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const fmtDay = (d: string, withYear = false) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });

export const ago = (ms: number, now: number) => {
  const min = Math.round((now - ms) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
};
