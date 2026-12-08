import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import type { IconName } from '@/components/ui';

const tabs: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Keşfet', icon: 'sparkles-outline', iconActive: 'sparkles' },
  { name: 'feed', title: 'Akış', icon: 'images-outline', iconActive: 'images' },
  { name: 'search', title: 'Ara', icon: 'search-outline', iconActive: 'search' },
  { name: 'lists', title: 'Listelerim', icon: 'heart-outline', iconActive: 'heart' },
  { name: 'profile', title: 'Profil', icon: 'person-outline', iconActive: 'person' },
];

export default function TabsLayout() {
  const { colors, fonts, isDark } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopWidth: 0,
          paddingTop: 6,
          shadowColor: '#6B2D4A',
          shadowOpacity: isDark ? 0 : 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -4 },
          elevation: 12,
        },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11, marginTop: 2 },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused }) => (
              <View
                style={{
                  width: 54,
                  height: 30,
                  borderRadius: 15,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: focused ? colors.primarySoft : 'transparent',
                }}
              >
                <Ionicons name={focused ? t.iconActive : t.icon} color={color} size={22} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
