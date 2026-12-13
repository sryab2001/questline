// Small building blocks for a plain, clean UI.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  Pressable,
  type PressableProps,
  ScrollView,
  type StyleProp,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radius, space, useColors } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const SIZES = {
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  small: { fontSize: 11, lineHeight: 15, fontWeight: '500' },
  big: { fontSize: 34, lineHeight: 40, fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

export function T({ variant = 'body', muted, style, ...rest }: TextProps & { variant?: keyof typeof SIZES; muted?: boolean }) {
  const c = useColors();
  const dim = muted || variant === 'caption' || variant === 'small';
  return <Text {...rest} style={[SIZES[variant], { color: dim ? c.muted : c.text }, style]} />;
}

export function Card({ children, style, onPress, onLongPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void }) {
  const c = useColors();
  const base: ViewStyle = { backgroundColor: c.card, borderRadius: radius.card, padding: 14, gap: 10 };
  if (!onPress && !onLongPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [base, pressed && { backgroundColor: c.cardPressed }, style]}>
      {children}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const look = {
    primary: { bg: c.accent, fg: c.onAccent },
    secondary: { bg: c.accentSoft, fg: c.accent },
    danger: { bg: c.dangerSoft, fg: c.danger },
    ghost: { bg: 'transparent', fg: c.muted },
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radius.control,
          backgroundColor: look.bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 16,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}>
      {icon ? <MaterialCommunityIcons name={icon} size={18} color={look.fg} /> : null}
      <Text style={{ color: look.fg, fontSize: 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color, size = 24 }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}>
      <MaterialCommunityIcons name={icon} size={size} color={color ?? c.muted} />
    </Pressable>
  );
}

/** A stack screen: back button, title, optional actions on the right, scrolling content. */
export function Screen({ title, right, children, scroll = true }: { title: string; right?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, minHeight: 52 }}>
        <IconButton icon="arrow-left" label="Back" onPress={() => router.back()} color={c.text} />
        <T variant="heading" style={{ flex: 1 }} numberOfLines={1}>
          {title}
        </T>
        {right}
      </View>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: space.screen, paddingTop: 4, gap: space.gap, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{label}</T>
      <TextInput
        placeholderTextColor={c.faint}
        {...input}
        style={[
          {
            minHeight: 48,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.card,
            color: c.text,
            paddingHorizontal: 12,
            fontSize: 15,
          },
          input.multiline && { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
          input.style,
        ]}
        accessibilityLabel={label}
      />
      {hint ? <T variant="small">{hint}</T> : null}
    </View>
  );
}

/** A row of mutually exclusive choices. */
export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.border, borderRadius: radius.control, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 38, borderRadius: radius.control - 3, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.card : 'transparent' }}>
            <Text style={{ fontSize: 14, fontWeight: on ? '600' : '400', color: on ? c.text : c.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, ...rest }: { label: string; selected: boolean; onPress: () => void } & Omit<PressableProps, 'style' | 'children'>) {
  const c = useColors();
  return (
    <Pressable
      {...rest}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={{
        minHeight: 36,
        minWidth: 44,
        paddingHorizontal: 12,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? c.accent : c.card,
        borderWidth: 1,
        borderColor: selected ? c.accent : c.border,
      }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: selected ? c.onAccent : c.text }}>{label}</Text>
    </Pressable>
  );
}

/** − n + with a label. */
export function Stepper({ label, value, onChange, min = 1, max = 999, step = 1, suffix }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  const c = useColors();
  const btn = (icon: IconName, next: number, name: string) => (
    <Pressable
      onPress={() => onChange(Math.min(max, Math.max(min, next)))}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.cardPressed : c.accentSoft })}>
      <MaterialCommunityIcons name={icon} size={20} color={c.accent} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <T style={{ flex: 1 }}>{label}</T>
      {btn('minus', value - step, `Less ${label}`)}
      <T variant="heading" style={{ minWidth: 56, textAlign: 'center' }} accessibilityLiveRegion="polite">
        {value}
        {suffix ? ` ${suffix}` : ''}
      </T>
      {btn('plus', value + step, `More ${label}`)}
    </View>
  );
}

export function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T>{label}</T>
        {hint ? <T variant="caption">{hint}</T> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.border }} thumbColor={c.card} accessibilityLabel={label} />
    </View>
  );
}

/** A thin progress bar. */
export function Bar({ value, color }: { value: number; color?: string }) {
  const c = useColors();
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: c.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: 4, backgroundColor: color ?? c.accent }} />
    </View>
  );
}

export const Divider = () => {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.border }} />;
};
