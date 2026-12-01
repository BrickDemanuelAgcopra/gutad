import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { COURIER_DOC_LABELS, ELIGIBILITY_LABELS, type CourierDocKind, type LatLng } from '@gutad/shared';
import { api } from '../api';
import { useApi } from '../hooks';
import { useQueue } from './queue';
import { currentPos, label, locate, type DriverStatus, type Job, type LocateProblem, type Offer, type Onboarding } from './common';

export interface Standing { status: string; suspendedReason: string | null; appealStatus: string; appealDecisionNote: string | null; missingDocs: string[]; metrics?: { acceptanceRate: number | null; completionRate: number | null; onTimeRate: number | null; delivered: number } }
export interface Ping { at: string | null; pos: LatLng | null; problem: LocateProblem | 'SEND_FAILED' | null; error?: string; nearest: { name: string; km: number } | null; radiusKm: number | null; busy: boolean }

/** While online: send the position right away, then every 20 s, and keep the outcome so the screen can show it. */
function usePing(online: boolean) {
  const [ping, setPing] = useState<Ping>({ at: null, pos: null, problem: null, nearest: null, radiusKm: null, busy: false });
  useEffect(() => {
    if (!online) return;
    let alive = true;
    const send = async () => {
      setPing((p) => ({ ...p, busy: true }));
      const { pos, problem } = await locate();
      if (!alive) return;
      if (!pos) { setPing((p) => ({ ...p, problem, busy: false })); return; }
      setPing((p) => ({ ...p, pos }));
      try {
        const r = await api.post<{ at: string; nearest: { name: string; km: number } | null; radiusKm: number }>('/driver/location', pos);
        if (alive) setPing({ at: r.at || new Date().toISOString(), pos, problem: null, nearest: r.nearest ?? null, radiusKm: r.radiusKm ?? null, busy: false });
      } catch (e) {
        if (alive) setPing((p) => ({ ...p, problem: 'SEND_FAILED', error: (e as Error).message, busy: false }));
      }
    };
    void send();
    const t = setInterval(() => void send(), 20_000);
    return () => { alive = false; clearInterval(t); };
  }, [online]);
  return ping;
}

function useCourierState(onboarding: Onboarding) {
  const { data: st, reload: reloadSt } = useApi<DriverStatus>('/driver/status', { poll: 15000 });
  const { data: standing, reload: reloadStanding } = useApi<Standing>('/driver/standing', { deps: [st?.lifecycleStatus] });
  const { data: offers, reload: reloadOffers } = useApi<Offer[]>('/driver/offers', { poll: 5000 });
  const { data: jobs, reload: reloadJobs } = useApi<Job[]>('/driver/jobs', { poll: 5000 });
  const refresh = () => { void reloadJobs(); void reloadOffers(); void reloadSt(); };
  const queue = useQueue(refresh);
  // retry queued trip actions alongside the job poll
  useEffect(() => { if (queue.count) void queue.flush(); }, [jobs]); // eslint-disable-line react-hooks/exhaustive-deps
  const ping = usePing(!!st?.isAvailable);
  const setOnline = async (on: boolean) => {
    const p = await currentPos();
    await api.post('/driver/availability', { isAvailable: on, ...(p || {}), ...(on ? { mode: 'ON_DEMAND' } : {}) });
    refresh();
    await reloadSt();
  };
  return { onboarding, st, reloadSt, standing, reloadStanding, offers: offers || [], jobs: jobs || [], jobsLoaded: !!jobs, refresh, queue, ping, setOnline };
}

export type CourierState = ReturnType<typeof useCourierState>;
const Ctx = createContext<CourierState | null>(null);

/** One set of polls and one location ping for all of courier mode, so changing tabs never interrupts them. */
export function CourierProvider({ onboarding, children }: { onboarding: Onboarding; children: ReactNode }) {
  return <Ctx.Provider value={useCourierState(onboarding)}>{children}</Ctx.Provider>;
}
export function useCourier() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCourier outside CourierProvider');
  return v;
}

const BLOCKING = ['LIFECYCLE', 'DOCS_EXPIRED', 'CHECK_EXPIRED', 'NOT_APPROVED'];
export interface RequiredAction { key: string; title: string; text?: string; section: 'documents' | 'status' }
const docLabel = (k: string) => (COURIER_DOC_LABELS[k as CourierDocKind] || label(k)).toLowerCase();

/** What stops this courier going online (blocked), and everything that still needs doing. */
export function requiredActions(c: CourierState): { blocked: boolean; actions: RequiredAction[] } {
  const actions: RequiredAction[] = [];
  if (c.st && !['ACTIVE', 'RESTRICTED'].includes(c.st.lifecycleStatus)) actions.push({ key: 'life', title: 'Your account is not active', text: c.standing?.suspendedReason || 'See what happened and what you can do.', section: 'status' });
  const seen = new Set<string>();
  for (const d of c.onboarding.documents) { // newest first: only the latest of each kind counts
    if (seen.has(d.kind)) continue;
    seen.add(d.kind);
    if (d.status === 'EXPIRED' || (d.status === 'APPROVED' && d.expiresAt && new Date(d.expiresAt) < new Date())) actions.push({ key: d.kind, title: `Update your expired ${docLabel(d.kind)}`, section: 'documents' });
    else if (d.status === 'REJECTED') actions.push({ key: d.kind, title: `Replace your ${docLabel(d.kind)}`, text: d.reviewNote || undefined, section: 'documents' });
  }
  for (const k of c.standing?.missingDocs || []) if (!actions.some((a) => a.key === k)) {
    const waiting = c.onboarding.documents.find((d) => d.kind === k)?.status === 'PENDING';
    if (!waiting) actions.push({ key: k, title: `Add your ${docLabel(k)}`, section: 'documents' });
  }
  for (const k of c.onboarding.checks) if (['FAILED', 'EXPIRED', 'NEEDS_ACTION'].includes(k.status)) actions.push({ key: `check-${k.check}`, title: k.status === 'EXPIRED' ? `Renew: ${ELIGIBILITY_LABELS[k.check]}` : `${ELIGIBILITY_LABELS[k.check]} needs attention`, text: k.note || undefined, section: 'status' });
  const blocked = !!c.st?.reasons.some((r) => BLOCKING.includes(r));
  if (blocked && !actions.length) actions.push({ key: 'other', title: 'Your account needs attention', section: 'status' });
  return { blocked, actions };
}
