import { Linking, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, C } from '../ui';

const key = (userId: string) => `gutad.courier.location-consent.${userId}`;
export const hasConsent = async (userId: string) => Platform.OS === 'web' || (await AsyncStorage.getItem(key(userId))) === 'yes';
export const saveConsent = (userId: string) => AsyncStorage.setItem(key(userId), 'yes');

/** Shown before the first time online on this phone, ahead of the system's permission prompt. */
export function LocationDisclosure({ visible, onAgree, onCancel }: { visible: boolean; onAgree: () => void; onCancel: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 72, gap: 14 }}>
          <Ionicons name="location" size={52} color={C.brand} />
          <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: '800', color: C.ink }}>Gutad uses your location while you’re online</Text>
          <Text style={{ fontSize: 17, lineHeight: 25, color: C.ink }}>Gutad collects location data to offer you nearby deliveries, show customers where their order is and confirm pickups and drop-offs, <Text style={{ fontWeight: '800' }}>even when the app is closed or not in use</Text>, as long as you’re online as a courier or on a delivery.</Text>
          {['It starts only when you go online.', 'It stops when you go offline and have no delivery.', 'If you don’t open Gutad for 2 hours and have no delivery, we take you offline.', 'Customers see you only while you have their order.'].map((t) => <View key={t} style={{ flexDirection: 'row', gap: 10 }}><Ionicons name="checkmark-circle" size={21} color={C.good} /><Text style={{ flex: 1, fontSize: 16, color: C.ink7 }}>{t}</Text></View>)}
          <Text accessibilityRole="link" onPress={() => void Linking.openURL('https://gutad.io/privacy')} style={{ color: C.brandDark, textDecorationLine: 'underline' }}>Privacy Policy</Text>
        </ScrollView>
        <View style={{ padding: 24, paddingBottom: 40 }}>
          <Button title="Agree and go online" onPress={onAgree} />
          <Button title="Not now" variant="ghost" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}
