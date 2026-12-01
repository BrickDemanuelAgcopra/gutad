import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter, type Href } from 'expo-router';
import { modeRules, type AppMode, type ModeRules } from '@gutad/shared';
import { useApi, useSession } from './hooks';
import { Row, Section, type IconName } from './list-ui';
import { C } from './ui';

const key = (userId: string) => `gutad.mode.${userId}`;
const MODE_HREF: Record<AppMode, Href> = { customer: '/', courier: '/driver', chef: '/chef' };
const MODE_ROW: Record<AppMode, [IconName, string, string]> = {
  customer: ['bag-handle-outline', 'Switch to ordering', 'Order food and book tables'],
  courier: ['bicycle-outline', 'Switch to courier', 'Go online and deliver'],
  chef: ['restaurant-outline', 'Switch to Bestie', 'Dishes, orders and payouts'],
};
const STATUS: Record<string, string> = { DRAFT: 'Finish your application', SUBMITTED: 'Under review', IN_REVIEW: 'Under review', CHANGES_REQUESTED: 'Changes needed', REJECTED: 'Not approved', WAITLISTED: 'On the waitlist' };
const statusText = (st: string) => STATUS[st] || st.charAt(0) + st.slice(1).toLowerCase().replace(/_/g, ' ');

/** The modes this person has, applications under way, and whether the "Work with Gutad" row may show. */
export function useModes(): ModeRules {
  const { user, isMerchant, isStaff } = useSession();
  const courier = useApi<{ driver: { applicationStatus: string } | null }>(user ? '/driver/onboarding' : null, { deps: [user?.id] });
  // no application is an empty answer, so "known" is read from loading and error rather than from the data
  const chef = useApi<{ status: string } | null>(user ? '/chef/application' : null, { deps: [user?.id] });
  return modeRules({
    roles: user?.roles || [], isMerchant, isStaff,
    courierStatus: courier.data ? courier.data.driver?.applicationStatus ?? null : undefined,
    chefStatus: chef.loading || chef.error ? undefined : chef.data?.status ?? null,
  });
}

/** Rows for every other mode this person holds. `guard` may refuse the switch (e.g. while on a delivery). */
export function ModeRows({ current, modes, guard }: { current: AppMode; modes: AppMode[]; guard?: () => boolean }) {
  const { user } = useSession();
  const router = useRouter();
  const others = modes.filter((m) => m !== current);
  if (!others.length) return null;
  const go = async (m: AppMode) => {
    if (guard && !guard()) return;
    if (user) await AsyncStorage.setItem(key(user.id), m);
    if (router.canDismiss()) router.dismissAll();
    router.replace(MODE_HREF[m]);
  };
  return <Section title="Switch mode">{others.map((m) => <Row key={m} icon={MODE_ROW[m][0]} title={MODE_ROW[m][1]} sub={MODE_ROW[m][2]} tone={C.brand} onPress={() => void go(m)} />)}</Section>;
}

/** Customers: one quiet row, or the status of an application under way. Nobody with a work role sees a pitch. */
export function WorkRows({ rules }: { rules: ModeRules }) {
  const router = useRouter();
  if (rules.pending.length) return <Section title="Your application">{rules.pending.map((p) => <Row key={p.kind} icon={p.kind === 'courier' ? 'bicycle-outline' : 'restaurant-outline'} title={p.kind === 'courier' ? 'Courier application' : 'Bestie application'} sub={statusText(p.status)} onPress={() => router.push(p.kind === 'courier' ? '/driver' : '/chefs/apply')} />)}</Section>;
  if (!rules.pitch) return null;
  return <Section><Row icon="briefcase-outline" title="Work with Gutad" sub="Deliver, or cook as a Bestie" onPress={() => router.push('/work')} /></Section>;
}

let restored = false;
/** Once per launch, reopen the mode used last, unless a notification or link already opened another screen. */
export function useRestoreMode() {
  const { user, ready } = useSession();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!ready || restored) return;
    restored = true;
    if (!user || path !== '/') return;
    void AsyncStorage.getItem(key(user.id)).then((m) => {
      if (m === 'courier' && user.roles.includes('DRIVER')) router.replace('/driver');
      if (m === 'chef' && user.roles.includes('CHEF')) router.replace('/chef');
    });
  }, [ready, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
}
