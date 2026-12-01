import { ScrollView, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { money } from '@/api';
import { useApi, useSession } from '@/hooks';
import { ProfileCard, Row, Section, Tiles, type IconName } from '@/list-ui';
import { ModeRows, WorkRows, useModes } from '@/modes';
import { Button, C, Card, Muted, s } from '@/ui';

const RESTRICTION_TEXT: Record<string, string> = { ORDERING_BLOCKED: 'Ordering is paused on your account', PROMOTIONS_BLOCKED: 'Promotions are paused on your account', REFUND_REVIEW: 'Refund requests are reviewed by a second person' };

export default function Account() {
  const { user, ready, isMerchant, isStaff, memberRoles, logout } = useSession();
  const mgr = memberRoles.some((r) => r === 'MERCHANT_OWNER' || r === 'MERCHANT_MANAGER');
  const has = (...r: string[]) => mgr || memberRoles.some((x) => r.includes(x));
  const router = useRouter();
  const rules = useModes();
  const { data: loyalty } = useApi<{ points: number; valueCents: number; credits: { availableCents: number }; membership: { plan: { name: string } } | null }>(user ? '/me/loyalty' : null, { deps: [user?.id] });
  const { data: restrictions } = useApi<{ id: string; kind: string; reason: string; appealStatus: string }[]>(user ? '/me/restrictions' : null, { deps: [user?.id] });
  if (!ready) return null;
  if (!user) return <View style={[s.screen, s.pad]}><Card title="Welcome to Gutad"><Muted>Sign in to order, reserve and earn rewards.</Muted><Button title="Sign in / create account" onPress={() => router.push('/login')} /></Card></View>;
  const go = (href: Href) => () => router.push(href);
  const merchantRows: [boolean, IconName, string, Href][] = [
    [has('MERCHANT_STAFF', 'PACKER'), 'receipt-outline', 'Order tablet', '/merchant'],
    [has('MERCHANT_STAFF', 'HOST'), 'people-outline', 'Host stand', '/merchant/host'],
    [has('KITCHEN', 'PACKER'), 'flame-outline', 'Kitchen screen', '/merchant/kitchen'],
    [has('KITCHEN'), 'book-outline', 'Recipe cards', '/merchant/recipes'],
    [mgr, 'storefront-outline', 'Location & launch', '/merchant/location'],
    [has('MERCHANT_STAFF', 'KITCHEN', 'PACKER', 'HOST'), 'time-outline', 'Shift tools', '/merchant/ops'],
    [mgr, 'stats-chart-outline', 'Finance & statements', '/merchant/finance'],
    [has('MERCHANT_STAFF'), 'chatbubbles-outline', 'Gutad support', '/merchant/support'],
  ];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <ProfileCard name={user.name || user.email} chip={loyalty?.membership ? loyalty.membership.plan.name : null} sub={user.name ? user.email : undefined} />
      <Tiles items={[
        { icon: 'receipt-outline', label: 'Orders', onPress: go('/orders') },
        { icon: 'gift-outline', label: 'Rewards', onPress: go('/rewards') },
        { icon: 'settings-outline', label: 'Settings', onPress: go('/me') },
      ]} />
      {!!restrictions?.length && <Card title="Account notice">{restrictions.map((r) => <View key={r.id} style={{ marginBottom: 6 }}><Text style={{ color: C.warn, fontWeight: '600' }}>{RESTRICTION_TEXT[r.kind] || r.kind}</Text><Muted>{r.reason}{r.appealStatus === 'PENDING' ? ' · appeal under review' : ''}</Muted></View>)}<Button title="Details & appeal" variant="secondary" onPress={go('/me')} /></Card>}
      <ModeRows current="customer" modes={rules.modes} />
      {isStaff && <Section title="Gutad staff"><Row icon="shield-checkmark-outline" title="Ops workspace" sub="Approvals, access and audit" onPress={go('/ops')} /></Section>}
      {isMerchant && <Section title="Your restaurant">{merchantRows.filter(([show]) => show).map(([, icon, title, href]) => <Row key={title} icon={icon} title={title} onPress={go(href)} />)}</Section>}
      <Section title="Your account">
        <Row icon="sparkles-outline" title="Rewards & membership" sub={loyalty ? `${loyalty.points} points (≈${money(loyalty.valueCents)}) · ${money(loyalty.credits.availableCents)} credit` : null} onPress={go('/rewards')} />
        <Row icon="chatbox-ellipses-outline" title="Requests to chefs" onPress={go('/requests')} />
        <Row icon="card-outline" title="Payments, notifications & privacy" onPress={go('/me')} />
        <Row icon="lock-closed-outline" title="Security" sub="Two-factor sign-in and devices" onPress={go('/security')} />
      </Section>
      <WorkRows rules={rules} />
      <Section><Row icon="log-out-outline" title="Sign out" danger onPress={() => void logout()} /></Section>
    </ScrollView>
  );
}
