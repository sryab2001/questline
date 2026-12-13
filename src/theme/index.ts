import { useColorScheme } from 'react-native';

// Grouped, iOS-style surfaces: a grey page with white (or near-black) cards, no
// borders. Colour lives in each item's own colour; the chrome stays monochrome.
export interface Palette {
  scheme: 'light' | 'dark';
  bg: string;
  card: string;
  cardPressed: string;
  /** Second level inside a card (chips, tracks, inputs). */
  fill: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
  /** Empty part of a ring or bar. */
  track: string;
  /** The one strong button per screen: black in light, white in dark. */
  strong: string;
  onStrong: string;
  /** Links, back buttons, toggles. */
  accent: string;
  done: string;
  warn: string;
  danger: string;
}

const light: Palette = {
  scheme: 'light',
  bg: '#F2F2F7',
  card: '#FFFFFF',
  cardPressed: '#EAEAEF',
  fill: '#EEEEF2',
  text: '#111114',
  muted: '#6E6E73',
  faint: '#AEAEB2',
  line: '#E5E5EA',
  track: '#ECECF0',
  strong: '#111114',
  onStrong: '#FFFFFF',
  accent: '#007AFF',
  done: '#34C759',
  warn: '#FF9500',
  danger: '#FF3B30',
};

const dark: Palette = {
  scheme: 'dark',
  bg: '#000000',
  card: '#1C1C1E',
  cardPressed: '#2C2C2E',
  fill: '#2C2C2E',
  text: '#F5F5F7',
  muted: '#8E8E93',
  faint: '#5A5A5F',
  line: '#2C2C2E',
  track: '#2C2C2E',
  strong: '#F5F5F7',
  onStrong: '#000000',
  accent: '#0A84FF',
  done: '#30D158',
  warn: '#FF9F0A',
  danger: '#FF453A',
};

export function useColors(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Colours an item can take, light / dark. */
export const ITEM_COLORS: Record<string, { light: string; dark: string; label: string }> = {
  blue: { light: '#007AFF', dark: '#0A84FF', label: 'Blue' },
  cyan: { light: '#32ADE6', dark: '#64D2FF', label: 'Cyan' },
  teal: { light: '#30B0C7', dark: '#40C8E0', label: 'Teal' },
  green: { light: '#34C759', dark: '#30D158', label: 'Green' },
  yellow: { light: '#FFCC00', dark: '#FFD60A', label: 'Yellow' },
  orange: { light: '#FF9500', dark: '#FF9F0A', label: 'Orange' },
  red: { light: '#FF3B30', dark: '#FF453A', label: 'Red' },
  pink: { light: '#FF2D55', dark: '#FF375F', label: 'Pink' },
  purple: { light: '#AF52DE', dark: '#BF5AF2', label: 'Purple' },
  indigo: { light: '#5856D6', dark: '#5E5CE6', label: 'Indigo' },
};

export const colorKeys = Object.keys(ITEM_COLORS);

export function itemColor(key: string, c: Palette): string {
  const v = ITEM_COLORS[key] ?? ITEM_COLORS.blue;
  return c.scheme === 'dark' ? v.dark : v.light;
}

/** A colour at some opacity ("#RRGGBB" → "#RRGGBBAA"). */
export const alpha = (hex: string, a: number) =>
  `${hex}${Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0')}`;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const radius = { card: 18, control: 12, pill: 999 };
export const space = { screen: 16, gap: 12 };
