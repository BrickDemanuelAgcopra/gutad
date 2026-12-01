import { useState } from 'react';
import { Text } from 'react-native';
import { api, when } from '@/api';
import { useAction } from '@/hooks';
import { Button, C, Card, ErrorText, Input, Muted } from '@/ui';
import type { Ping, Standing } from './provider';

const PROBLEM_TEXT: Record<string, string> = {
  PERMISSION: 'Location permission is off, so you get no offers. Allow location for Gutad in your phone settings.',
  SERVICES_OFF: 'Your phone’s location (GPS) is turned off, so you get no offers. Turn it on in quick settings.',
  NO_FIX: 'Can’t get a GPS fix yet. Step near a window or outside.',
  SEND_FAILED: 'Couldn’t send your location to Gutad',
};

/** Why offers may not be arriving: location not shared, or too far from any restaurant that uses Gutad couriers. */
export function LocationStatus({ ping }: { ping: Ping }) {
  const far = ping.nearest && ping.radiusKm != null && ping.nearest.km > ping.radiusKm;
  const bad = !!ping.problem || far;
  return (
    <Card style={{ backgroundColor: bad ? '#fef2f2' : '#f0fdf4', borderColor: bad ? '#fecaca' : '#bbf7d0' }}>
      {ping.problem ? (
        <Text style={{ color: C.bad, fontWeight: '600' }}>📍 {PROBLEM_TEXT[ping.problem]}{ping.problem === 'SEND_FAILED' && ping.error ? `: ${ping.error}` : ''}</Text>
      ) : ping.at ? (
        <Text style={{ color: far ? C.bad : C.good, fontWeight: '600' }}>📍 Location shared {when(ping.at)}{ping.busy ? ' · updating…' : ''}</Text>
      ) : <Muted>📍 Getting your location…</Muted>}
      {ping.nearest && (
        <Muted>{far
          ? `You’re ${ping.nearest.km.toLocaleString()} km from the nearest restaurant using Gutad couriers (${ping.nearest.name}). Offers only go to couriers within ${ping.radiusKm} km.`
          : `${ping.nearest.name} is ${ping.nearest.km} km away. You can use other apps; we’ll alert you when there’s an offer.`}</Muted>
      )}
    </Card>
  );
}

/** Suspended couriers can appeal once. */
export function AppealCard({ standing, reloadStanding }: { standing: Standing | null; reloadStanding: () => Promise<unknown> }) {
  const { run, error } = useAction();
  const [appeal, setAppeal] = useState('');
  if (standing?.status !== 'SUSPENDED') return null;
  return (
    <Card title="Appeal">{standing.suspendedReason && <Muted>{standing.suspendedReason}</Muted>}{standing.appealStatus === 'PENDING' ? <Muted>Your appeal is being reviewed by someone who wasn’t involved in the suspension.</Muted> : <>{standing.appealDecisionNote && <Muted>Decision: {standing.appealDecisionNote}</Muted>}<Input label="Appeal" multiline value={appeal} onChangeText={setAppeal} /><ErrorText msg={error} /><Button title="Send appeal" disabled={appeal.length < 10} onPress={() => run(async () => { await api.post('/driver/appeal', { note: appeal }); setAppeal(''); await reloadStanding(); })} /></>}</Card>
  );
}
