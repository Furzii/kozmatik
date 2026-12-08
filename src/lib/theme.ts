import { useColorScheme } from 'react-native';

const light = {
  background: '#FBF6F2', // sıcak krem
  card: '#FFFFFF',
  cardAlt: '#F6ECE8',
  primary: '#E8B4B8', // pudra pembe
  primarySoft: '#F7E3E4',
  accent: '#6B2D4A', // mürdüm
  onAccent: '#FFFFFF',
  text: '#2B1E24',
  textMuted: '#857379',
  border: '#EDE1DB',
  success: '#3F8A5F',
  successBg: '#E4F2E9',
  warning: '#C8553D', // mercan
  warningBg: '#FBE7E1',
  star: '#E2A93B',
  overlay: 'rgba(43, 30, 36, 0.4)',
};

const dark: typeof light = {
  background: '#1A1416',
  card: '#251C20',
  cardAlt: '#2E2328',
  primary: '#8E5A66',
  primarySoft: '#3A2A30',
  accent: '#E3A5B7',
  onAccent: '#2B1E24',
  text: '#F5ECEF',
  textMuted: '#B29FA6',
  border: '#3A2D33',
  success: '#7FC79C',
  successBg: '#1F3328',
  warning: '#F0937B',
  warningBg: '#3C2420',
  star: '#F0BE5A',
  overlay: 'rgba(0, 0, 0, 0.55)',
};

export type Colors = typeof light;

/** Kategori ve kısayol kutuları için pastel renk çiftleri: [açık zemin, koyu ikon] */
export const PASTELS: [string, string][] = [
  ['#F7E3E4', '#B04A68'],
  ['#FDEBD8', '#B8692E'],
  ['#E6F0E4', '#4F7D4C'],
  ['#E5ECF6', '#4B6A9A'],
  ['#EFE5F5', '#7D4C9A'],
  ['#FBF0D5', '#9A7A1E'],
  ['#E2F1F0', '#2F7D78'],
  ['#F6E1EC', '#A0466F'],
];

/** Koyu temada ikon rengi açık, zemin yarı saydam koyu olur */
export function pastel(i: number, isDark: boolean) {
  const [soft, strong] = PASTELS[i % PASTELS.length];
  return isDark ? { bg: `${strong}33`, fg: soft } : { bg: soft, fg: strong };
}

/** Kartlar için yumuşak gölge */
export const softShadow = {
  shadowColor: '#6B2D4A',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;

export const fonts = {
  title: 'PlayfairDisplay_700Bold',
  titleSemi: 'PlayfairDisplay_600SemiBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };

export function useTheme() {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? dark : light;
  return { colors, fonts, spacing, radius, isDark: scheme === 'dark' };
}
