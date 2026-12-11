import { Linking, Pressable, Text, View } from 'react-native';
import { C } from './ui';

const WEB = process.env.EXPO_PUBLIC_WEB_URL || 'https://gutad.io';

/** Unticked-by-default opt-in under customer phone fields (mirrors the web SmsOptIn). Unticked = number kept for contact only, no texts. */
export function SmsOptIn({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const link = (label: string, path: string) => <Text style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL(`${WEB}${path}`)}>{label}</Text>;
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
      <View style={{ width: 20, height: 20, marginTop: 1, borderRadius: 4, borderWidth: 1.5, borderColor: checked ? C.brand : C.ink5, backgroundColor: checked ? C.brand : 'white', alignItems: 'center', justifyContent: 'center' }}>
        {checked && <Text style={{ color: 'white', fontSize: 13, fontWeight: '700', lineHeight: 16 }}>✓</Text>}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, color: C.ink }}>Text me updates about my orders and reservations</Text>
        <Text style={{ fontSize: 11, lineHeight: 16, color: C.ink5, marginTop: 2 }}>
          You agree to receive texts from Gutad about your orders, deliveries and reservations, and account security alerts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not a condition of purchase. See our {link('SMS terms', '/terms#sms')} and {link('Privacy Policy', '/privacy#sms')}.
        </Text>
      </View>
    </Pressable>
  );
}

/** SMS disclosure shown under phone fields without a checkbox (courier onboarding) (A2P 10DLC consent language; mirrors the web SmsNotice). */
export function SmsNotice({ courier = false }: { courier?: boolean }) {
  const link = (label: string, path: string) => <Text style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL(`${WEB}${path}`)}>{label}</Text>;
  return (
    <Text style={{ fontSize: 11, lineHeight: 16, color: C.ink5, marginBottom: 8 }}>
      By giving your mobile number you agree to receive texts from Gutad about {courier ? 'your courier application and account, delivery offers and active deliveries' : 'your orders, deliveries and reservations'}, and account security alerts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. See our {link('SMS terms', '/terms#sms')} and {link('Privacy Policy', '/privacy')}.
    </Text>
  );
}
