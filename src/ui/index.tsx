// The app's building blocks: grouped cards, quiet controls, one strong button per screen.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { type ComponentProps, type ReactNode, useEffect } from 'react';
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
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { alpha, fonts, radius, space, useColors } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const SIZES = {
  large: { fontSize: 32, lineHeight: 38, fontFamily: fonts.bold, letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontFamily: fonts.semibold, letterSpacing: -0.3 },
  heading: { fontSize: 17, lineHeight: 22, fontFamily: fonts.semibold, letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular },
  label: { fontSize: 15, lineHeight: 20, fontFamily: fonts.medium },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  small: { fontSize: 12, lineHeight: 16, fontFamily: fonts.medium },
  number: { fontSize: 28, lineHeight: 32, fontFamily: fonts.semibold, letterSpacing: -0.5 },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof SIZES;

/** Text. Numbers are tabular so counts and times line up. */
export function T({ variant = 'body', muted, color, style, ...rest }: TextProps & { variant?: TextVariant; muted?: boolean; color?: string }) {
  const c = useColors();
  const dim = muted || variant === 'caption' || variant === 'small';
  return <Text {...rest} style={[SIZES[variant], { color: color ?? (dim ? c.muted : c.text), fontVariant: ['tabular-nums'] }, style]} />;
}

export function Card({
  children,
  style,
  onPress,
  onLongPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const base: ViewStyle = { backgroundColor: c.card, borderRadius: radius.card, padding: 16, gap: 10 };
  if (!onPress && !onLongPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { backgroundColor: c.cardPressed }, style]}>
      {children}
    </Pressable>
  );
}

/** A titled group of content (iOS grouped-list style). */
export function Section({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, minHeight: 20 }}>
          <T variant="small" style={{ flex: 1 }}>
            {title}
          </T>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** One row of a grouped list: optional icon, label, value and chevron. */
export function Row({
  label,
  value,
  icon,
  iconColor,
  onPress,
  chevron = !!onPress,
  danger,
  first,
}: {
  label: string;
  value?: string;
  icon?: IconName;
  iconColor?: string;
  onPress?: () => void;
  chevron?: boolean;
  danger?: boolean;
  first?: boolean;
}) {
  const c = useColors();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, gap: 12, borderTopWidth: first ? 0 : 0.5, borderTopColor: c.line }}>
      {icon ? <IconBadge icon={icon} color={iconColor ?? c.muted} size={30} /> : null}
      <T variant="body" color={danger ? c.danger : undefined} style={{ flex: 1 }}>
        {label}
      </T>
      {value ? <T muted>{value}</T> : null}
      {chevron ? <MaterialCommunityIcons name="chevron-right" size={20} color={c.faint} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  );
}

/** A rounded square with a tinted icon. */
export function IconBadge({ icon, color, size = 36 }: { icon: IconName; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: alpha(color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name={icon} size={size * 0.55} color={color} />
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  style,
  color,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Fill colour for a primary button (an item's colour); defaults to black / white. */
  color?: string;
}) {
  const c = useColors();
  const look = {
    primary: { bg: color ?? c.strong, fg: color ? '#FFFFFF' : c.onStrong },
    secondary: { bg: c.card, fg: c.text },
    danger: { bg: c.card, fg: c.danger },
    ghost: { bg: 'transparent', fg: c.accent },
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        {
          minHeight: 52,
          borderRadius: 16,
          backgroundColor: look.bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 18,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}>
      {icon ? <MaterialCommunityIcons name={icon} size={19} color={look.fg} /> : null}
      <Text style={{ color: look.fg, fontSize: 16, fontFamily: fonts.semibold }}>{label}</Text>
    </Pressable>
  );
}

/** A round icon button (header actions). */
export function IconButton({ icon, onPress, label, color, size = 22, filled }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number; filled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filled ? c.card : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}>
      <MaterialCommunityIcons name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  );
}

/** A pushed screen: back link, large title, scrolling content. */
export function Screen({
  title,
  back = 'Back',
  subtitle,
  right,
  children,
  scroll = true,
}: {
  title: string;
  back?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
}) {
  const c = useColors();
  const header = (
    <View style={{ gap: 2, marginBottom: 6 }}>
      <T variant="large" numberOfLines={2}>
        {title}
      </T>
      {subtitle ? <T muted>{subtitle}</T> : null}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'left', 'right']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 48 }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${back}`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.5 : 1, paddingRight: 8 })}>
          <MaterialCommunityIcons name="chevron-left" size={30} color={c.accent} />
          <T variant="body" color={c.accent} numberOfLines={1} style={{ maxWidth: 180 }}>
            {back}
          </T>
        </Pressable>
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.screen, gap: 20, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: space.screen }}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

/** A text box on a filled background (no borders). */
export function Field({ label, hint, ...input }: TextInputProps & { label?: string; hint?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      {label ? <T variant="small">{label}</T> : null}
      <TextInput
        placeholderTextColor={c.faint}
        selectionColor={c.accent}
        {...input}
        style={[
          {
            minHeight: 48,
            borderRadius: radius.control,
            backgroundColor: c.fill,
            color: c.text,
            paddingHorizontal: 14,
            fontSize: 16,
            fontFamily: fonts.regular,
          },
          input.multiline && { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
          input.style,
        ]}
        accessibilityLabel={label ?? input.placeholder}
      />
      {hint ? <T variant="caption">{hint}</T> : null}
    </View>
  );
}

/** A row of mutually exclusive choices, iOS segmented-control style. */
export function Segmented<V extends string>({
  value,
  options,
  onChange,
  style,
}: {
  value: V;
  options: { value: V; label: string; badge?: number }[];
  onChange: (v: V) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: c.scheme === 'dark' ? c.card : '#E4E4EA', borderRadius: 11, padding: 2 }, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              minHeight: 34,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 5,
              paddingHorizontal: 6,
              backgroundColor: on ? (c.scheme === 'dark' ? '#636366' : '#FFFFFF') : 'transparent',
            }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontFamily: on ? fonts.semibold : fonts.medium, color: on ? c.text : c.muted }}>
              {o.label}
            </Text>
            {o.badge ? <Text style={{ fontSize: 12, fontFamily: fonts.medium, color: on ? c.muted : c.faint, fontVariant: ['tabular-nums'] }}>{o.badge}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  ...rest
}: { label: string; selected: boolean; onPress: () => void; color?: string } & Omit<PressableProps, 'style' | 'children'>) {
  const c = useColors();
  const on = color ?? c.strong;
  return (
    <Pressable
      {...rest}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => ({
        minHeight: 36,
        minWidth: 40,
        paddingHorizontal: 13,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? on : c.fill,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: selected ? (color ? '#FFFFFF' : c.onStrong) : c.text }}>{label}</Text>
    </Pressable>
  );
}

/** − n + with a label. `zeroLabel` shows instead of 0 ("Off"). */
export function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 999,
  step = 1,
  suffix,
  zeroLabel,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  zeroLabel?: string;
}) {
  const c = useColors();
  const btn = (icon: IconName, next: number, name: string, off: boolean) => (
    <Pressable
      onPress={() => onChange(Math.min(max, Math.max(min, next)))}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fill, opacity: off ? 0.35 : pressed ? 0.6 : 1 })}>
      <MaterialCommunityIcons name={icon} size={18} color={c.text} />
    </Pressable>
  );
  const shown = value === 0 && zeroLabel ? zeroLabel : `${value}${suffix ? ` ${suffix}` : ''}`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      <T style={{ flex: 1 }}>{label}</T>
      {btn('minus', value - step, `Less ${label}`, value <= min)}
      <T variant="label" style={{ minWidth: 64, textAlign: 'center' }} accessibilityLiveRegion="polite">
        {shown}
      </T>
      {btn('plus', value + step, `More ${label}`, value >= max)}
    </View>
  );
}

export function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T>{label}</T>
        {hint ? <T variant="caption">{hint}</T> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.done, false: c.track }} thumbColor="#FFFFFF" accessibilityLabel={label} />
    </View>
  );
}

/** A thin progress bar. */
export function Bar({ value, color }: { value: number; color?: string }) {
  const c = useColors();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: color ?? c.strong }} />
    </View>
  );
}

export const Divider = () => {
  const c = useColors();
  return <View style={{ height: 0.5, backgroundColor: c.line }} />;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A progress ring that animates to its value; anything can sit in the middle. */
export function Ring({
  size,
  progress,
  color,
  width = Math.max(3, size / 11),
  track,
  children,
}: {
  size: number;
  progress: number;
  color: string;
  width?: number;
  track?: string;
  children?: ReactNode;
}) {
  const c = useColors();
  const r = (size - width) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const target = Math.max(0, Math.min(1, progress));
  useEffect(() => {
    p.value = withTiming(target, { duration: 550, easing: Easing.out(Easing.cubic) });
  }, [target, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.track} strokeWidth={width} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={width}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={props}
        />
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

/** A small stat: big number over a caption, on a card. */
export function Stat({ value, label, sub, icon, iconColor, style }: { value: string; label: string; sub?: string; icon?: IconName; iconColor?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Card style={[{ flex: 1, gap: 4, padding: 14 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {icon ? <MaterialCommunityIcons name={icon} size={14} color={iconColor ?? c.muted} /> : null}
        <T variant="small">{label}</T>
      </View>
      <T variant="title">{value}</T>
      {sub ? (
        <T variant="caption" numberOfLines={2}>
          {sub}
        </T>
      ) : null}
    </Card>
  );
}
