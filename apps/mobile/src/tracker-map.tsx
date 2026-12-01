import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { LatLng } from '@gutad/shared';
import { GutadMap } from './map/gutad-map';
import type { MapPin } from './map/types';
import { C } from './ui';

export interface DeliveryMap { pickup: LatLng | null; dropoff: LatLng | null }

/** Customer's live map: restaurant, home and courier while the order is on its way, and how fresh the position is. */
export function TrackerMap({ map, status, courier }: { map?: DeliveryMap | null; status: string; courier: (LatLng & { at?: string }) | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  if (!['REQUESTED', 'ASSIGNED', 'PICKED_UP'].includes(status)) return null;
  const pins: MapPin[] = [
    ...(map?.pickup && status !== 'PICKED_UP' ? [{ id: 'pickup', kind: 'pickup' as const, ...map.pickup }] : []),
    ...(map?.dropoff ? [{ id: 'home', kind: 'dropoff' as const, label: 'Your address', ...map.dropoff }] : []),
    ...(courier ? [{ id: 'courier', kind: 'courier' as const, lat: courier.lat, lng: courier.lng }] : []),
  ];
  if (!pins.length) return null;
  const age = courier?.at ? Math.max(0, Math.floor((now - new Date(courier.at).getTime()) / 60_000)) : null;
  return (
    <View style={{ marginVertical: 10 }}>
      <GutadMap height={260} pins={pins} />
      {age !== null && <Text style={{ color: age > 3 ? C.warn : C.ink5, fontSize: 12, marginTop: 4 }}>{age < 1 ? 'Courier location updated just now' : `Courier location last updated ${age} min ago`}</Text>}
    </View>
  );
}
