import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { hm, minutesOf } from '@/engine';
import { radius, useColors } from '@/theme';
import { type IconName, T } from '@/ui';

/** "HH:MM" with − / + for hours and for minutes (5-minute steps). */
export function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const m = minutesOf(value);
  const set = (next: number) => onChange(hm(((next % 1440) + 1440) % 1440));
  const btn = (icon: IconName, delta: number, name: string) => (
    <Pressable
      onPress={() => set(m + delta)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${label}`}
      hitSlop={4}
      style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.cardPressed : c.accentSoft })}>
      <MaterialCommunityIcons name={icon} size={18} color={c.accent} />
    </Pressable>
  );
  const time = new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T style={{ flex: 1 }}>{label}</T>
      <View style={{ alignItems: 'center', gap: 4 }}>
        {btn('chevron-up', 60, 'Hour later')}
        {btn('chevron-down', -60, 'Hour earlier')}
      </View>
      <View style={{ minWidth: 86, paddingVertical: 8, borderRadius: radius.control, backgroundColor: c.bg, alignItems: 'center' }}>
        <T variant="heading" accessibilityLabel={`${label}: ${time}`}>
          {time}
        </T>
      </View>
      <View style={{ alignItems: 'center', gap: 4 }}>
        {btn('chevron-up', 5, '5 minutes later')}
        {btn('chevron-down', -5, '5 minutes earlier')}
      </View>
    </View>
  );
}
