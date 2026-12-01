'use client';
import { useEffect, useState } from 'react';
import type { LatLng } from '@gutad/shared';
import { TileMap, type MapMarker } from './tile-map';

export interface DeliveryMap { pickup: LatLng | null; dropoff: LatLng | null }

/** Customer's live map: restaurant, home and courier while the order is on its way, and how fresh the position is. */
export function TrackerMap({ map, status, courier }: { map?: DeliveryMap | null; status: string; courier: (LatLng & { at?: string }) | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  if (!['REQUESTED', 'ASSIGNED', 'PICKED_UP'].includes(status)) return null;
  const markers: MapMarker[] = [
    ...(map?.pickup && status !== 'PICKED_UP' ? [{ id: 'pickup', ...map.pickup, icon: '🍴', title: 'Restaurant', color: '#141210' }] : []),
    ...(map?.dropoff ? [{ id: 'home', ...map.dropoff, icon: '🏠', title: 'Your address', color: '#059669' }] : []),
    ...(courier ? [{ id: 'courier', lat: courier.lat, lng: courier.lng, icon: '🚲', title: 'Your courier', color: '#f45d0a' }] : []),
  ];
  if (!markers.length) return null;
  const age = courier?.at ? Math.max(0, Math.floor((now - new Date(courier.at).getTime()) / 60_000)) : null;
  return (
    <div className="my-3">
      <TileMap center={markers[0]} height={300} markers={markers} fit />
      {age !== null && <p className={`mt-1 text-xs ${age > 3 ? 'text-amber-700' : 'text-ink-500'}`}>{age < 1 ? 'Courier location updated just now' : `Courier location last updated ${age} min ago`}</p>}
    </div>
  );
}
