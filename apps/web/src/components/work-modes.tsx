'use client';
import Link from 'next/link';
import { modeRules, type ModeRules } from '@gutad/shared';
import { useApi, useSession } from '@/lib/hooks';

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

const statusText = (s: string) => ({ DRAFT: 'Finish your application', SUBMITTED: 'Under review', IN_REVIEW: 'Under review', CHANGES_REQUESTED: 'Changes needed', REJECTED: 'Not approved', WAITLISTED: 'On the waitlist' } as Record<string, string>)[s] || s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Account page: dashboards the person has, else the application under way, else one quiet "Work with Gutad" line. */
export function WorkModes() {
  const r = useModes();
  const cards = [
    ...(r.modes.includes('courier') ? [{ href: '/driver', title: 'Courier dashboard', sub: 'Go online, deliveries and earnings' }] : []),
    ...(r.modes.includes('chef') ? [{ href: '/chef', title: 'Bestie dashboard', sub: 'Dishes, orders and payouts' }] : []),
    ...r.pending.map((p) => ({ href: p.kind === 'courier' ? '/driver' : '/chefs/apply', title: p.kind === 'courier' ? 'Courier application' : 'Bestie application', sub: statusText(p.status) })),
  ];
  if (!cards.length && !r.pitch) return null;
  return (
    <div className="mt-4">
      {cards.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">{cards.map((c) => <Link key={c.href} href={c.href} className="rounded-2xl border border-ink-100 bg-white p-4 shadow-card hover:border-brand-300"><div className="font-semibold">{c.title}</div><div className="text-sm text-ink-500">{c.sub}</div></Link>)}</div>
      ) : <p className="text-sm text-ink-500">Work with Gutad: <Link className="underline" href="/driver">deliver</Link> or <Link className="underline" href="/chefs/apply">cook as a Bestie</Link>.</p>}
    </div>
  );
}

/** Footer invitations: for visitors, and signed-in customers without a work role. */
export function FooterWorkLinks() {
  const { user, ready } = useSession();
  const r = useModes();
  if (ready && user && !r.pitch) return null;
  return <><a className="underline" href="/chefs/apply">Become a Gutad Bestie</a> · <a className="underline" href="/driver">Drive with Gutad</a> · </>;
}

/** The "become a Bestie" lines on the Besties pages follow the same rule. */
export function BestiePitch({ children }: { children: React.ReactNode }) {
  const { user, ready } = useSession();
  const r = useModes();
  return ready && user && !r.pitch ? null : <>{children}</>;
}
