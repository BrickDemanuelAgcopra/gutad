import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from './ui';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Section title above a group of rows. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 20 }}>
      {title ? <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', color: C.ink, marginBottom: 8 }}>{title}</Text> : null}
      <View style={{ backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.ink1, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

export function Row({ icon, title, sub, badge, onPress, danger, tone }: { icon: IconName; title: string; sub?: string | null; badge?: string | null; onPress?: () => void; danger?: boolean; tone?: string }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingLeft: 16, backgroundColor: pressed ? C.bg : C.white })}>
      <Ionicons name={icon} size={23} color={danger ? C.bad : tone || C.ink7} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingRight: 14, minHeight: 60, borderBottomWidth: 1, borderColor: C.ink1 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: danger ? C.bad : C.ink }}>{title}</Text>
          {sub ? <Text style={{ fontSize: 13, color: C.ink5, marginTop: 1 }}>{sub}</Text> : null}
        </View>
        {badge ? <Text style={{ backgroundColor: C.brand, color: C.white, fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' }}>{badge}</Text> : null}
        {onPress && !danger && <Ionicons name="chevron-forward" size={18} color={C.ink3} />}
      </View>
    </Pressable>
  );
}

export function ProfileCard({ name, sub, chip }: { name: string; sub?: string | null; chip?: string | null }) {
  return (
    <View style={{ backgroundColor: C.white, borderRadius: 24, borderWidth: 1, borderColor: C.ink1, padding: 20, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#fff1e6', borderWidth: 3, borderColor: C.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 28, fontWeight: '800', color: C.brandDark }}>{name.charAt(0).toUpperCase()}</Text></View>
        {chip ? <Text style={{ marginTop: -11, backgroundColor: C.ink, color: C.white, fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' }}>{chip}</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" numberOfLines={2} style={{ fontSize: 26, fontWeight: '800', color: C.ink }}>{name}</Text>
        {sub ? <Text style={{ color: C.ink5, marginTop: 2 }}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** Equal shortcuts under the profile card. */
export function Tiles({ items }: { items: { icon: IconName; label: string; onPress: () => void }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 22 }}>
      {items.map((t) => (
        <Pressable key={t.label} accessibilityRole="button" onPress={t.onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? C.ink1 : C.white, borderRadius: 18, borderWidth: 1, borderColor: C.ink1, paddingVertical: 16, alignItems: 'center', gap: 6 })}>
          <Ionicons name={t.icon} size={25} color={C.brand} />
          <Text style={{ fontWeight: '600', color: C.ink }}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
