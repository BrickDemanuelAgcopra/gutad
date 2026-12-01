import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useNotices } from '@/courier/incentives';
import { requiredActions, useCourier } from '@/courier/provider';
import { FloatingTabBar } from '@/floating-tab-bar';
import { C } from '@/ui';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (on: IconName, off: IconName) => ({ focused, color, size }: { focused: boolean; color: unknown; size: number }) => <Ionicons name={focused ? on : off} color={String(color)} size={size} />;

export default function CourierTabs() {
  const c = useCourier();
  const notices = useNotices();
  const count = requiredActions(c).actions.length + (notices ? notices.recent.length + (notices.hold ? 1 : 0) : 0);
  return (
    <Tabs tabBar={(p) => <FloatingTabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: icon('compass', 'compass-outline') }} />
      <Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: icon('cash', 'cash-outline') }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', tabBarIcon: icon('mail', 'mail-outline'), tabBarBadge: count || undefined }} />
      <Tabs.Screen name="menu" options={{ title: 'Menu', tabBarIcon: icon('menu', 'menu-outline') }} />
    </Tabs>
  );
}
