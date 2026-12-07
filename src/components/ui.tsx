import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------------
// Yazı
// ---------------------------------------------------------------------
type Variant = 'display' | 'title' | 'subtitle' | 'body' | 'label' | 'caption';

export function Text({
  variant = 'body',
  muted,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const { colors, fonts } = useTheme();
  const base: Record<Variant, TextStyle> = {
    display: { fontFamily: fonts.title, fontSize: 30, lineHeight: 38 },
    title: { fontFamily: fonts.title, fontSize: 22, lineHeight: 30 },
    subtitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
    body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
    label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
    caption: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  };
  return (
    <RNText
      style={[base[variant], { color: color ?? (muted ? colors.textMuted : colors.text) }, style]}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------
// Ekran kabı
// ---------------------------------------------------------------------
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.background }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ padding: spacing.lg, paddingBottom: spacing.xxl * 2 }, contentStyle]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------
// Buton
// ---------------------------------------------------------------------
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius, fonts } = useTheme();
  const bg = variant === 'primary' ? colors.accent : variant === 'secondary' ? colors.primarySoft : 'transparent';
  const fg = variant === 'primary' ? colors.onAccent : colors.accent;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.pill,
          paddingVertical: 14,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
          <RNText style={{ color: fg, fontFamily: fonts.semibold, fontSize: 15 }}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Seçilebilir çip
// ---------------------------------------------------------------------
export function Chip({
  label,
  selected,
  onPress,
  icon,
  tone = 'default',
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: 'default' | 'success' | 'warning';
}) {
  const { colors, radius, fonts } = useTheme();
  const toneBg = tone === 'success' ? colors.successBg : tone === 'warning' ? colors.warningBg : colors.card;
  const toneFg = tone === 'success' ? colors.success : tone === 'warning' ? colors.warning : colors.text;
  const bg = selected ? colors.accent : toneBg;
  const fg = selected ? colors.onAccent : toneFg;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'checkbox' : undefined}
      accessibilityState={onPress ? { checked: !!selected } : undefined}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.border,
        borderRadius: radius.pill,
        paddingVertical: 8,
        paddingHorizontal: 14,
      }}
    >
      {icon && <Ionicons name={icon} size={15} color={fg} />}
      <RNText style={{ color: fg, fontFamily: fonts.medium, fontSize: 13.5 }}>{label}</RNText>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

// ---------------------------------------------------------------------
// Kart
// ---------------------------------------------------------------------
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          padding: spacing.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------
// Giriş alanı
// ---------------------------------------------------------------------
export function Input({ label, icon, style, ...rest }: TextInputProps & { label?: string; icon?: IconName }) {
  const { colors, radius, fonts } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label && <Text variant="label">{label}</Text>}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: colors.card,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: 14,
        }}
      >
        {icon && <Ionicons name={icon} size={18} color={colors.textMuted} />}
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[{ flex: 1, paddingVertical: 13, color: colors.text, fontFamily: fonts.regular, fontSize: 15 }, style]}
          {...rest}
        />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
// Bölüm başlığı
// ---------------------------------------------------------------------
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text variant="title" style={{ fontSize: 20 }}>
        {title}
      </Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text variant="label" color={colors.accent}>
            {action}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------
// Boş durum ve yükleniyor
// ---------------------------------------------------------------------
export function EmptyState({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ backgroundColor: colors.primarySoft, borderRadius: 999, padding: 18 }}>
        <Ionicons name={icon} size={30} color={colors.accent} />
      </View>
      <Text variant="subtitle" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {text && (
        <Text muted style={{ textAlign: 'center' }}>
          {text}
        </Text>
      )}
      {children}
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 48, backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card style={{ backgroundColor: colors.warningBg, borderColor: colors.warningBg, gap: 10 }}>
      <Text color={colors.warning}>Bir sorun oluştu: {message}</Text>
      {onRetry && <Button title="Tekrar dene" variant="secondary" onPress={onRetry} />}
    </Card>
  );
}
