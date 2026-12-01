/** Free OpenStreetMap vector tiles, no key. GET /public/map-config can point every client at another provider. */
export const DEFAULT_MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';

export interface MapConfig { styleUrl: string }
export interface LatLng { lat: number; lng: number }

/** [west, south, east, north] around the points, or null when there are none. */
export function boundsOf(points: LatLng[]): [number, number, number, number] | null {
  if (!points.length) return null;
  const lat = points.map((p) => p.lat);
  const lng = points.map((p) => p.lng);
  return [Math.min(...lng), Math.min(...lat), Math.max(...lng), Math.max(...lat)];
}

type MaybePoint = { lat?: number | null; lng?: number | null } | null | undefined;

export const exactPoint = (p: MaybePoint): LatLng | null =>
  p && typeof p.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng } : null;

/** A position rounded to about 1 km: an area, never a doorstep. */
export const areaPoint = (p: MaybePoint): LatLng | null => {
  const e = exactPoint(p);
  return e && { lat: Math.round(e.lat * 100) / 100, lng: Math.round(e.lng * 100) / 100 };
};
