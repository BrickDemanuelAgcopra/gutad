import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApi, useSession } from '@/hooks';
import { Button, C, ErrorText, Loading, Muted, s } from '@/ui';
import type { Onboarding } from '@/courier/common';
import { CourierOnboarding } from '@/courier/onboarding';
import { OfferAlarm } from '@/courier/offer-alarm';
import { CourierProvider, useCourier } from '@/courier/provider';

/** Courier mode: the application wizard until approved, then its own tabs. */
export default function CourierLayout() {
  const { user, ready } = useSession();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const { data: ob, error, reload, setData } = useApi<Onboarding>(user ? '/driver/onboarding' : null, { deps: [user?.id] });
  const approved = ob?.driver?.applicationStatus === 'APPROVED';
  // approved couriers: keep document and check warnings current (the wizard is never reloaded under the person typing)
  useEffect(() => {
    if (!approved) return;
    const t = setInterval(() => void reload(), 60_000);
    return () => clearInterval(t);
  }, [approved, reload]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (ready && user && ob && approved) {
    return (
      <CourierProvider key={user.id} userId={user.id} onboarding={ob}>
        <Offers />
        <Stack screenOptions={{ headerTintColor: C.ink, headerStyle: { backgroundColor: C.bg }, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="(work)" options={{ headerShown: false }} />
          <Stack.Screen name="section/[name]" options={{ title: 'Courier' }} />
        </Stack>
      </CourierProvider>
    );
  }
  return (
    <View style={[s.screen, { paddingTop: top }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}><Button title="‹ Back" variant="ghost" onPress={close} /><Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>Deliver with Gutad</Text></View>
      {!ready ? <Loading />
        : !user ? <View style={s.pad}><Muted>Sign in to deliver with Gutad.</Muted><Button title="Sign in / create account" onPress={() => router.push('/login')} /></View>
        : ob ? <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled"><CourierOnboarding ob={ob} onChange={(o) => (o ? setData(o) : void reload())} /></ScrollView>
        : error ? <View style={s.pad}><ErrorText msg={error} /><Button title="Try again" variant="secondary" onPress={() => void reload()} /></View>
        : <Loading />}
    </View>
  );
}

/** Rings over whichever courier screen is open. */
function Offers() {
  const c = useCourier();
  return <OfferAlarm offers={c.offers} onDone={c.refresh} pos={c.ping.pos} />;
}
