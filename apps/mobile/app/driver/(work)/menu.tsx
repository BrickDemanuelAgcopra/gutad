import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAction, useApi, useSession } from '@/hooks';
import { ProfileCard, Row, Section, Tiles } from '@/list-ui';
import { ModeRows, useModes } from '@/modes';
import { ErrorText, C } from '@/ui';
import { Text } from 'react-native';
import { label } from '@/courier/common';
import { requiredActions, useCourier } from '@/courier/provider';
import { stopTracking } from '@/courier/tracking';
import { TabScreen } from '@/courier/screen';

export default function Menu() {
  const { user, logout } = useSession();
  const c = useCourier();
  const router = useRouter();
  const rules = useModes();
  const { run, error } = useAction();
  const [warn, setWarn] = useState<string | null>(null);
  const { data: f } = useApi<{ ratingAvg: number | null; ratingCount: number }>('/driver/feedback');
  if (!user) return null;
  const open = (name: string) => () => router.push(`/driver/section/${name}`);
  const { onboarding: ob, standing } = c;
  const v = ob.data.vehicle;
  const docs = requiredActions(c).actions.filter((a) => a.section === 'documents').length;
  const sub = [f?.ratingAvg != null ? `★ ${f.ratingAvg.toFixed(2)} (${f.ratingCount})` : 'No ratings yet', standing?.metrics?.completionRate != null ? `${standing.metrics.completionRate}% completed` : null].filter(Boolean).join(' · ');
  // leaving courier mode stops location updates, so it isn't allowed while online
  const offlineFirst = () => {
    if (!c.st?.isAvailable && !c.jobs.length) return true;
    setWarn(c.jobs.length ? 'Finish your delivery first.' : 'Go offline first, so you don’t miss offers while you’re away from courier mode.');
    return false;
  };
  return (
    <TabScreen>
      <ProfileCard name={ob.data.profile?.legalName?.split(' ')[0] || user.name || 'Courier'} chip={c.st?.isAvailable ? (c.st.onBreak ? 'On a break' : 'Online') : 'Offline'} sub={sub} />
      <Tiles items={[
        { icon: 'help-circle-outline', label: 'Help', onPress: open('help') },
        { icon: 'shield-checkmark-outline', label: 'Safety', onPress: open('safety') },
        { icon: 'settings-outline', label: 'Settings', onPress: () => router.push('/me') },
      ]} />
      {warn ? <Text accessibilityLiveRegion="polite" style={{ color: C.warn, fontWeight: '600', marginBottom: 10 }}>{warn}</Text> : null}
      <ErrorText msg={error} />
      <Section title="More ways to earn">
        <Row icon="compass-outline" title="Discover opportunities" onPress={() => router.navigate('/driver/discover')} />
        <Row icon="ribbon-outline" title="Work Hub" sub="Special deliveries you can be approved for" onPress={open('certifications')} />
        <Row icon="calendar-outline" title="Shifts" onPress={open('shifts')} />
      </Section>
      <Section title="Manage">
        <Row icon="bicycle-outline" title="Vehicle" sub={[v?.color, v?.make, v?.model].filter(Boolean).join(' ') || label(ob.driver?.vehicleType || '')} onPress={open('vehicle')} />
        <Row icon="document-text-outline" title="Documents" badge={docs ? String(docs) : null} onPress={open('documents')} />
        <Row icon="checkmark-circle-outline" title="Account status" sub={c.st ? label(c.st.lifecycleStatus) : null} onPress={open('status')} />
        <Row icon="star-outline" title="Ratings & feedback" onPress={open('ratings')} />
      </Section>
      <Section title="Money">
        <Row icon="cash-outline" title="Earnings & cash out" onPress={() => router.navigate('/driver/earnings')} />
      </Section>
      <ModeRows current="courier" modes={rules.modes} guard={offlineFirst} />
      <Section>
        <Row icon="lock-closed-outline" title="Security" sub="Two-factor sign-in and devices" onPress={() => router.push('/security')} />
        <Row icon="log-out-outline" title="Sign out" danger onPress={() => void run(async () => {
          if (c.jobs.length) { setWarn('Finish your delivery first.'); return; }
          if (c.st?.isAvailable) await c.setOnline(false);
          await stopTracking();
          await logout();
          router.replace('/');
        })} />
      </Section>
    </TabScreen>
  );
}
