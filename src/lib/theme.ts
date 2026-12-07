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
