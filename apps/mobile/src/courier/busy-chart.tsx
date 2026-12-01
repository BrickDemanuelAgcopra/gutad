import { Text, View } from 'react-native';
import { useApi } from '../hooks';
import { C, Card, Muted } from '../ui';

interface Busy { hourStart: string; gapCouriers: number; zoneName: string }
const hour = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });

/** The next 24 hours: how many more couriers each hour is expected to need in this courier's zones. */
export function BusyChart() {
  const { data } = useApi<Busy[]>('/driver/busy-times?days=1');
  const start = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const bars = Array.from({ length: 24 }, (_, i) => { const t = start + i * 3_600_000; return { t, n: (data || []).filter((b) => new Date(b.hourStart).getTime() === t).reduce((a, b) => a + b.gapCouriers, 0) }; });
  const max = Math.max(...bars.map((b) => b.n));
  const peak = bars.find((b) => b.n === max);
  return (
    <Card>
      <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>Best times to deliver</Text>
      {!data ? <Muted>Loading…</Muted> : max <= 0 ? <Muted>No busy hours expected in the next 24 hours.</Muted> : (
        <View accessible accessibilityLabel={`Busiest around ${hour(peak!.t)}`}>
          <Muted>Busiest around {hour(peak!.t)}. Taller bars need more couriers.</Muted>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 100, marginTop: 12 }}>
            {bars.map((b, i) => <View key={b.t} style={{ flex: 1, height: Math.max(4, (b.n / max) * 100), borderRadius: 3, backgroundColor: i === 0 ? C.brand : b.n > 0 ? '#fdba74' : C.ink1 }} />)}
          </View>
          <View style={[s24, { marginTop: 4 }]}>{[0, 8, 16].map((i) => <Text key={i} style={{ fontSize: 12, color: i === 0 ? C.brandDark : C.ink5 }}>{i === 0 ? 'Now' : hour(bars[i].t)}</Text>)}<Text style={{ fontSize: 12, color: C.ink5 }}>{hour(bars[23].t)}</Text></View>
        </View>
      )}
    </Card>
  );
}

const s24 = { flexDirection: 'row' as const, justifyContent: 'space-between' as const };
