import type { ReactNode } from 'react';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, s } from '../ui';

/** A courier tab: large title under the status bar, scrolling content. */
export function TabScreen({ title, children }: { title?: string; children: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, paddingTop: top + 12 }} keyboardShouldPersistTaps="handled">
      {title ? <Text accessibilityRole="header" style={{ fontSize: 32, fontWeight: '800', color: C.ink, marginBottom: 14 }}>{title}</Text> : null}
      {children}
    </ScrollView>
  );
}
