import type { LatLng } from '@gutad/shared';

export type PinKind = 'me' | 'courier' | 'pickup' | 'dropoff' | 'area' | 'dot';
export interface MapPin extends LatLng { id: string; kind: PinKind; label?: string; color?: string; size?: number }
export interface MapZone { id: string; name: string; coords: [number, number][]; busy: boolean }
export interface GutadMapProps {
  pins: MapPin[];
  zones?: MapZone[];
  /** [lng, lat] points of the road line */
  line?: [number, number][] | null;
  /** fills its parent when omitted */
  height?: number;
  rounded?: boolean;
  zoom?: number;
  /** used when there are no pins and no zones */
  center?: LatLng;
  interactive?: boolean;
}

export const PIN_COLOR: Record<PinKind, string> = { me: '#141210', courier: '#f45d0a', pickup: '#141210', dropoff: '#059669', area: '#059669', dot: '#0284c7' };
export const PIN_ICON = { me: 'navigate', courier: 'bicycle', pickup: 'restaurant', dropoff: 'home', area: 'location', dot: 'ellipse' } as const;
export const PIN_TEXT: Record<PinKind, string> = { me: 'You', courier: 'Courier', pickup: 'Pickup', dropoff: 'Drop-off', area: 'Drop-off area', dot: '' };
export const EMPTY_CENTER: LatLng = { lat: 40.7128, lng: -74.006 };

export const zonesGeo = (zones: MapZone[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: zones.filter((z) => z.coords.length > 2).map((z) => ({ type: 'Feature', properties: { busy: z.busy }, geometry: { type: 'Polygon', coordinates: [z.coords] } })) });
export const lineGeo = (coords: [number, number][]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] });

/** What the camera should show: the pins, else the zones. */
export const framePoints = (pins: MapPin[], zones: MapZone[]): LatLng[] => (pins.length ? pins : zones.flatMap((z) => z.coords.map(([lng, lat]) => ({ lat, lng }))));
/** Changes only when the picture changes by about 1 km, so a moving pin doesn't fight the person panning the map. */
export const frameKey = (pins: MapPin[], zones: MapZone[]) => framePoints(pins, zones).slice(0, 60).map((p) => `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`).join('|') + pins.map((p) => p.kind).join();
