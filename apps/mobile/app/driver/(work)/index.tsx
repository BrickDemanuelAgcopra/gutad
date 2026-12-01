import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { exactPoint, NOT_DISPATCHABLE_LABELS } from '@gutad/shared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, money } from '@/api';
import { useAction, useApi } from '@/hooks';
import { GutadMap } from '@/map/gutad-map';
import type { MapPin, MapZone } from '@/map/types';
import { ResponsibilityDisputes } from '@/responsibility';
import { Button, C, Card, ErrorText, Loading, Muted, s } from '@/ui';
import { BusyChart } from '@/courier/busy-chart';
import { label, mins } from '@/courier/common';
import { LocationDisclosure } from '@/courier/disclosure';
import { requiredActions, useCourier, type RequiredAction } from '@/courier/provider';
import { LocationStatus } from '@/courier/standing';
import { FirstDeliveryGuide, JobCard, OfferCard } from '@/courier/work';

const BLOCKERS = ['OFFLINE', 'LIFECYCLE', 'DOCS_EXPIRED', 'CHECK_EXPIRED', 'NOT_APPROVED'];

export default function CourierHome() {
  const c = useCourier();
  const { st, jobs, offers, queue, ping } = c;
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const { run, error, busy } = useAction();
  const [big, setBig] = useState(false);
  const [ask, setAsk] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { data: zones } = useApi<MapZone[]>('/driver/map-zones', { poll: 300_000 });
  const job = jobs[0] ?? null;
  const line = useRouteLine(job ? `${job.id}:${job.status}` : null, ping.pos);
  if (!st) return <View style={{ paddingTop: top }}><Loading /></View>;
  const { blocked, actions } = requiredActions(c);
  const stop = job ? exactPoint(job.status === 'PICKED_UP' ? job.dropoffAddress : job.pickupAddress) : null;
  const pins: MapPin[] = [
    ...(ping.pos ? [{ id: 'me', kind: 'me' as const, ...ping.pos }] : []),
    ...(job && stop ? [{ id: `${job.id}-${job.status}`, kind: job.status === 'PICKED_UP' ? 'dropoff' as const : 'pickup' as const, ...stop }] : []),
  ];
  const map = (props: { height?: number; rounded?: boolean; interactive?: boolean }) => <GutadMap pins={pins} zones={job ? [] : zones || []} line={job ? line : null} zoom={13} {...props} />;
  const title = job ? (job.status === 'PICKED_UP' ? 'Head to the customer' : 'Head to the pickup') : blocked && !st.isAvailable ? 'Unable to go online' : !st.isAvailable ? 'You’re offline' : st.onBreak ? 'You’re on a break' : st.dispatchable ? 'Finding deliveries' : 'You’re online';
  const reasons = st.reasons.filter((r) => !BLOCKERS.includes(r));
  const m = c.standing?.metrics;
  const goButton = (
      <>
        {error ? <View style={{ backgroundColor: C.white, borderRadius: 12, paddingHorizontal: 12, marginBottom: 6 }}><ErrorText msg={error} /></View> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || (blocked && !st.isAvailable) }} disabled={busy || (blocked && !st.isAvailable)} onPress={() => { if (!st.isAvailable && !c.consent) setAsk(true); else void run(() => c.setOnline(!st.isAvailable)); }}
          style={({ pressed }) => ({ height: 64, borderRadius: 32, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: st.isAvailable ? C.ink : blocked ? C.ink3 : pressed ? C.brandDark : C.brand, opacity: busy ? 0.7 : 1 })}>
          <Ionicons name={st.isAvailable ? 'power' : 'bicycle'} size={26} color={C.white} />
          <Text style={{ color: C.white, fontSize: 20, fontWeight: '800' }}>{busy ? 'One moment…' : st.isAvailable ? 'Go offline' : 'Go online'}</Text>
        </Pressable>
      </>
  );
  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: top + 12, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
        <View style={[s.row, { marginBottom: 14, gap: 10 }]}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 28, fontWeight: '800', color: C.ink }}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Today ${money(st.today.earningsCents)}. Open earnings`} onPress={() => router.navigate('/driver/earnings')} style={{ backgroundColor: C.ink, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16 }}><Text style={{ color: C.white, fontWeight: '800', fontSize: 16 }}>{money(st.today.earningsCents)}</Text></Pressable>
        </View>
        {queue.count > 0 && <Card style={{ backgroundColor: '#fffbeb' }}><Text style={{ color: C.warn, fontWeight: '600' }}>{queue.count} action{queue.count === 1 ? '' : 's'} waiting to send</Text><Muted>We’ll send {queue.count === 1 ? 'it' : 'them'} as soon as you’re back online.</Muted><Button title="Try now" variant="secondary" onPress={() => void queue.flush()} /></Card>}
        {queue.refused.length > 0 && <Card><Text style={{ color: C.bad, fontWeight: '600' }}>Some offline actions weren’t accepted</Text>{queue.refused.map((r, i) => <Muted key={i}>{r}</Muted>)}<Button title="OK" variant="ghost" onPress={queue.clearRefused} /></Card>}
        {refused && <Card title="Return to the kitchen"><Text style={{ color: C.info, fontWeight: '600' }}>{refused}</Text><Button title="OK" variant="secondary" onPress={() => setRefused(null)} /></Card>}
        {actions.length > 0 && <RequiredActions actions={actions} blocked={blocked} />}
        <View style={{ marginBottom: 14 }}>
          {!big && map({ height: job ? 300 : 340 })}
          {big && <View style={{ height: job ? 300 : 340 }} />}
          <Pressable accessibilityRole="button" accessibilityLabel="Expand map" onPress={() => setBig(true)} style={roundBtn({ top: 14, left: 14 })}><Ionicons name="expand" size={20} color={C.ink} /></Pressable>
        </View>
        {/* online from an older version or another phone: this one still has to ask */}
        {(st.isAvailable || jobs.length > 0) && c.consent === false && <Card><Text style={{ color: C.warn, fontWeight: '700' }}>Your location isn’t being shared from this phone</Text><Button title="Review and turn on" onPress={() => setAsk(true)} /></Card>}
        {(st.isAvailable || jobs.length > 0) && c.consent && <LocationStatus ping={ping} />}
        {st.isAvailable && reasons.map((r) => <Text key={r} style={{ color: C.warn, marginBottom: 6 }}>• {NOT_DISPATCHABLE_LABELS[r] || label(r)}</Text>)}
        {st.isAvailable && (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <Button title={st.onBreak ? 'End break' : 'Take a break'} variant="secondary" disabled={busy} onPress={() => run(async () => { await api.post('/driver/break', { on: !st.onBreak }); c.refresh(); })} />
            {st.activeJobs > 0 && <Button title={st.finishAfterCurrent ? 'Keep receiving offers' : 'Stop after this trip'} variant="secondary" disabled={busy} onPress={() => run(async () => { await api.post('/driver/finish-after-current', { on: !st.finishAfterCurrent }); c.refresh(); })} />}
          </View>
        )}
        {jobs.length > 0 && <Card title={jobs.length > 1 ? 'Active deliveries' : 'Active delivery'}>{jobs.map((j) => <JobCard key={j.id} j={j} onChange={c.refresh} onRefused={setRefused} />)}</Card>}
        {offers.length > 0 && <Card title="Offers">{offers.map((o) => <OfferCard key={o.id} o={o} onDone={c.refresh} />)}</Card>}
        {!st.firstDeliveryAt && <FirstDeliveryGuide />}
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/driver/discover')} style={[s.row, { marginTop: 8, marginBottom: 8 }]}><Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>Opportunities</Text><Ionicons name="arrow-forward-circle" size={32} color={C.ink7} /></Pressable>
        <BusyChart />
        <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, marginTop: 10, marginBottom: 8 }}>Your progress</Text>
        <Card>
          <View style={{ flexDirection: 'row' }}>{([['Accepted', m?.acceptanceRate], ['Completed', m?.completionRate], ['On time', m?.onTimeRate]] as const).map(([k, v]) => <View key={k} style={{ flex: 1 }}><Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{v == null ? '—' : `${v}%`}</Text><Muted>{k}</Muted></View>)}</View>
          <Muted>{m ? `${m.delivered} delivered in the last 30 days` : 'Your last 30 days'} · online today {mins(st.today.onlineMinutes)}</Muted>
        </Card>
        <ResponsibilityDisputes role="DRIVER" />
        {/* on a trip the button is at the end of the page, so it never covers the delivery steps */}
        {jobs.length > 0 && goButton}
      </ScrollView>
      {!jobs.length && <View style={{ position: 'absolute', left: 16, right: 16, bottom: 8 }}>{goButton}</View>}
      <LocationDisclosure visible={ask} onCancel={() => setAsk(false)} onAgree={() => { setAsk(false); void run(async () => { await c.agree(); if (!st.isAvailable) await c.setOnline(true); }); }} />
      <Modal visible={big} animationType="slide" onRequestClose={() => setBig(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          {big && map({ rounded: false })}
          <Pressable accessibilityRole="button" accessibilityLabel="Close map" onPress={() => setBig(false)} style={roundBtn({ top: top + 12, left: 16 })}><Ionicons name="close" size={24} color={C.ink} /></Pressable>
        </View>
      </Modal>
    </View>
  );
}

const roundBtn = (pos: { top: number; left: number }) => ({ position: 'absolute' as const, ...pos, width: 46, height: 46, borderRadius: 23, backgroundColor: C.white, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1, borderColor: C.ink1 });

function RequiredActions({ actions, blocked }: { actions: RequiredAction[]; blocked: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <View style={{ backgroundColor: '#fef2f2', borderRadius: 20, borderWidth: 1, borderColor: '#fecaca', padding: 16, marginBottom: 14 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ionicons name="warning" size={30} color={C.bad} />
        <View style={{ flex: 1 }}><Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>Required actions ({actions.length})</Text><Text style={{ color: C.bad }}>{blocked ? 'Go online when resolved' : 'Please take care of these soon'}</Text></View>
        <Ionicons name={open ? 'remove' : 'add'} size={22} color={C.ink7} />
      </Pressable>
      {open && actions.map((a) => (
        <Pressable key={a.key} accessibilityRole="button" onPress={() => router.push(`/driver/section/${a.section}`)} style={{ marginLeft: 44, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: '#fecaca', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: '600', color: C.ink }}>{a.title}</Text>{a.text ? <Muted>{a.text}</Muted> : null}</View>
          <Ionicons name="chevron-forward" size={18} color={C.ink3} />
        </Pressable>
      ))}
    </View>
  );
}

/** The road line to the next stop: asked again when the stop changes or the courier has moved about 300 m. */
function useRouteLine(stopKey: string | null, pos: { lat: number; lng: number } | null) {
  const [line, setLine] = useState<{ key: string; coords: [number, number][] } | null>(null);
  const cell = pos ? `${Math.round(pos.lat * 300)},${Math.round(pos.lng * 300)}` : null;
  useEffect(() => {
    if (!stopKey || !pos) return;
    let alive = true;
    api.get<{ route: { coords: [number, number][] } | null }>(`/driver/jobs/${stopKey.split(':')[0]}/route?lat=${pos.lat}&lng=${pos.lng}`)
      .then((r) => { if (alive) setLine(r.route ? { key: stopKey, coords: r.route.coords } : null); })
      .catch(() => undefined); // the map still shows the stop without a line
    return () => { alive = false; };
  }, [stopKey, cell]); // eslint-disable-line react-hooks/exhaustive-deps
  return line && line.key === stopKey ? line.coords : null;
}
