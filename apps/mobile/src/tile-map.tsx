import { View } from 'react-native';
import { GutadMap } from './map/gutad-map';

export interface Dot { id: string; lat: number; lng: number; color: string; size?: number; label?: string }

/** Ops map: coloured dots (couriers, pickups, drop-offs) on the Gutad map. */
export function TileMap({ center, zoom = 13, height = 260, dots = [] }: { center: { lat: number; lng: number }; zoom?: number; height?: number; dots?: Dot[] }) {
  return <View style={{ marginBottom: 10 }}><GutadMap height={height} zoom={zoom} center={center} pins={dots.map((d) => ({ ...d, kind: 'dot' as const, size: d.size || 12 }))} /></View>;
}
