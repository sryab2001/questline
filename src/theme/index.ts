import { useColorScheme } from 'react-native';

export interface Palette {
  bg: string;
  card: string;
  cardPressed: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  done: string;
  doneSoft: string;
  partial: string;
  partialSoft: string;
  danger: string;
  dangerSoft: string;
}

const light: Palette = {
  bg: '#f5f6f8',
  card: '#ffffff',
  cardPressed: '#eef0f3',
  text: '#15171c',
  muted: '#646a75',
  faint: '#a3a8b1',
  border: '#e3e6ea',
  accent: '#3563e9',
  accentSoft: '#e7edfd',
  onAccent: '#ffffff',
  done: '#16a34a',
  doneSoft: '#dcf5e4',
  partial: '#d48806',
  partialSoft: '#fcefd6',
  danger: '#d92d20',
  dangerSoft: '#fde4e1',
};

const dark: Palette = {
  bg: '#0e0f12',
  card: '#1a1c20',
  cardPressed: '#24262b',
  text: '#f1f2f4',
  muted: '#9aa0aa',
  faint: '#5d626b',
  border: '#2a2d33',
  accent: '#6b93ff',
  accentSoft: '#1d2742',
  onAccent: '#0e0f12',
  done: '#3fb950',
  doneSoft: '#16301e',
  partial: '#e3a008',
  partialSoft: '#33290f',
  danger: '#f26b5e',
  dangerSoft: '#3a1c1a',
};

export function useColors(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const radius = { card: 16, control: 12, pill: 999 };
export const space = { screen: 16, gap: 12 };
