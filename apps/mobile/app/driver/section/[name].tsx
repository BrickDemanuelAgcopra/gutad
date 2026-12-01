import { Linking, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ELIGIBILITY_LABELS } from '@gutad/shared';
import { Row, Section } from '@/list-ui';
import { Badge, Button, C, Card, Muted, s } from '@/ui';
import { checkTone, label } from '@/courier/common';
import { Docs, Shifts } from '@/courier/docs';
import { CourierFeedback } from '@/courier/earnings';
import { BusyTimes, ReviewNotices } from '@/courier/incentives';
import { useCourier } from '@/courier/provider';
import { Certifications } from '@/courier/special';
import { AppealCard } from '@/courier/standing';
import { LifecycleNotice } from '@/courier/work';

const TITLE: Record<string, string> = { documents: 'Documents', shifts: 'Shifts', certifications: 'Work Hub', ratings: 'Ratings & feedback', status: 'Account status', vehicle: 'Vehicle', help: 'Help', safety: 'Safety' };

/** Courier screens opened from Home, Discover, Inbox and Menu. */
export default function CourierSection() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const c = useCourier();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: TITLE[name] || 'Courier' }} />
      {name === 'documents' && <Docs />}
      {name === 'shifts' && <><Shifts onChange={() => void c.reloadSt()} /><BusyTimes /></>}
      {name === 'certifications' && <Certifications />}
      {name === 'ratings' && <CourierFeedback />}
      {name === 'status' && <Status />}
      {name === 'vehicle' && <Vehicle />}
      {name === 'help' && <Help />}
      {name === 'safety' && <Safety />}
    </ScrollView>
  );
}

function Status() {
  const c = useCourier();
  return (
    <>
      {c.st && <LifecycleNotice st={c.st} onChange={() => void c.reloadSt()} />}
      <AppealCard standing={c.standing} reloadStanding={c.reloadStanding} />
      <ReviewNotices />
      <Card title="Checks">
        {c.onboarding.checks.map((k) => (
          <View key={k.check} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: C.ink1 }}>
            <View style={s.row}><Text style={{ color: C.ink, fontWeight: '600' }}>{ELIGIBILITY_LABELS[k.check]}</Text><Badge text={label(k.status)} tone={checkTone(k.status)} /></View>
            {k.note ? <Muted>{k.note}</Muted> : null}
            {k.expiresAt ? <Muted>{new Date(k.expiresAt) < new Date() ? 'Expired' : 'Valid until'} {new Date(k.expiresAt).toLocaleDateString()}</Muted> : null}
          </View>
        ))}
        <Muted>If a check needs renewing, contact Gutad from Help and the courier team will restart it.</Muted>
      </Card>
    </>
  );
}

function Vehicle() {
  const { onboarding: ob } = useCourier();
  const v = ob.data.vehicle;
  const rows: [string, string | number | undefined][] = [['Type', label(ob.driver?.vehicleType || '')], ['Make', v?.make], ['Model', v?.model], ['Year', v?.year], ['Color', v?.color], ['Plate', v?.plate]];
  return <Card title="Your vehicle">{rows.filter(([, x]) => x).map(([k, x]) => <View key={k} style={[s.row, { paddingVertical: 8 }]}><Muted>{k}</Muted><Text style={{ color: C.ink, fontWeight: '600' }}>{x}</Text></View>)}<Muted>To change your vehicle, contact Gutad from Help so it can be checked again.</Muted></Card>;
}

function Help() {
  const router = useRouter();
  return (
    <Section>
      <Row icon="bicycle-outline" title="Problem with a delivery" sub="Use “Report a problem” on the delivery" onPress={() => router.navigate('/driver')} />
      <Row icon="cash-outline" title="Question a payment" sub="Open the trip in Earnings" onPress={() => router.navigate('/driver/earnings')} />
      <Row icon="star-outline" title="Dispute a rating" onPress={() => router.push('/driver/section/ratings')} />
      <Row icon="mail-outline" title="Contact Gutad" sub="support@gutad.io" onPress={() => void Linking.openURL('mailto:support@gutad.io?subject=Courier%20help')} />
    </Section>
  );
}

function Safety() {
  return (
    <>
      <Card title="In an emergency">
        <Text style={{ color: C.ink7, marginBottom: 8 }}>If you or someone else is in danger, call 911 first. You can report it to Gutad afterwards.</Text>
        <Button title="Call 911" variant="danger" onPress={() => void Linking.openURL('tel:911')} />
      </Card>
      <Card title="On the road">
        {['Stop somewhere safe before using your phone.', 'Wear a helmet and use lights on a bike or scooter.', 'Never enter a customer’s home.', 'If a place feels unsafe, leave and report a problem on the delivery.'].map((t) => <Text key={t} style={{ color: C.ink7, marginBottom: 6 }}>• {t}</Text>)}
      </Card>
    </>
  );
}
