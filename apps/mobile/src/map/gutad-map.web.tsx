import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { GeoJSONSource, Map, Marker } from 'maplibre-gl';
import { boundsOf } from '@gutad/shared';
import { C } from '../ui';
import { useMapStyle } from './style';
import { EMPTY_CENTER, frameKey, framePoints, lineGeo, PIN_COLOR, PIN_TEXT, zonesGeo, type GutadMapProps, type MapPin } from './types';

const GLYPH: Record<string, string> = { me: '▲', courier: '🚲', pickup: '🍴', dropoff: '🏠', area: '', dot: '' };
function pinEl(p: MapPin) {
  const el = document.createElement('div');
  const area = p.kind === 'area';
  const size = area ? 64 : p.kind === 'dot' ? p.size || 12 : 36;
  const color = p.color || PIN_COLOR[p.kind];
  Object.assign(el.style, { width: `${size}px`, height: `${size}px`, borderRadius: '50%', boxSizing: 'border-box', background: area ? 'rgba(5,150,105,.2)' : p.kind === 'dot' || p.kind === 'me' ? color : '#fff', border: p.kind === 'dot' ? '2px solid #fff' : `3px solid ${p.kind === 'me' ? '#fff' : color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '15px' });
  el.textContent = GLYPH[p.kind];
  el.setAttribute('aria-label', p.label || PIN_TEXT[p.kind]);
  return el;
}

/** Web build of the map (MapLibre GL JS), loaded only when a map is shown. */
export function GutadMap({ pins, zones = [], line, height, rounded = true, zoom = 14, center, interactive = true }: GutadMapProps) {
  const style = useMapStyle();
  const box = useRef<HTMLDivElement | null>(null);
  const lib = useRef<typeof import('maplibre-gl') | null>(null);
  const markers = useRef<Marker[]>([]);
  const [map, setMap] = useState<Map | null>(null);
  const [failed, setFailed] = useState(false);
  const points = framePoints(pins, zones);
  const first = points[0] || center || EMPTY_CENTER;
  const z = points.length || center ? zoom : 10;
  useEffect(() => {
    if (!style || !box.current) return;
    let alive = true;
    let m: Map | null = null;
    import('maplibre-gl').then((mod) => {
      if (!alive || !box.current) return;
      // a CommonJS bundle: some bundlers put it under `default`
      const gl = ((mod as unknown as { default?: typeof mod }).default?.Map ? (mod as unknown as { default: typeof mod }).default : mod);
      lib.current = gl;
      const map = new gl.Map({ container: box.current, style, center: [first.lng, first.lat], zoom: z, interactive, dragRotate: false, attributionControl: { compact: true } });
      m = map;
      // the credit shows in full for 5 s, then folds into its (i) button so it can't cover a pin
      setTimeout(() => { const a = map.getContainer().querySelector('.maplibregl-ctrl-attrib'); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open'); }, 5000);
      map.on('load', () => {
        if (!alive) return;
        map.addSource('zones', { type: 'geojson', data: zonesGeo([]) });
        map.addLayer({ id: 'zones-fill', source: 'zones', type: 'fill', paint: { 'fill-color': C.brand, 'fill-opacity': ['case', ['get', 'busy'], 0.28, 0.06] } });
        map.addLayer({ id: 'zones-line', source: 'zones', type: 'line', paint: { 'line-color': C.brand, 'line-opacity': 0.5, 'line-width': 1.5 } });
        map.addSource('route', { type: 'geojson', data: lineGeo([]) });
        map.addLayer({ id: 'route-line', source: 'route', type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.brand, 'line-width': 5 } });
        setFailed(false);
        setMap(map);
      });
      map.on('error', () => { if (alive && !map.isStyleLoaded() && !map.getSource('zones')) setFailed(true); });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; setMap(null); m?.remove(); };
  }, [style, interactive]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { map?.getSource<GeoJSONSource>('zones')?.setData(zonesGeo(zones)); }, [map, JSON.stringify(zones)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { map?.getSource<GeoJSONSource>('route')?.setData(lineGeo(line || [])); }, [map, line]);
  useEffect(() => {
    const gl = lib.current;
    if (!map || !gl) return;
    markers.current.forEach((x) => x.remove());
    markers.current = pins.map((p) => new gl.Marker({ element: pinEl(p) }).setLngLat([p.lng, p.lat]).addTo(map));
  }, [map, JSON.stringify(pins)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!map) return;
    const b = boundsOf(points);
    if (b && points.length > 1) map.fitBounds(b, { padding: { top: 56, left: 56, right: 56, bottom: 72 }, maxZoom: 15, duration: 500 });
    else map.easeTo({ center: [first.lng, first.lat], zoom: z });
  }, [map, frameKey(pins, zones)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={[{ overflow: 'hidden', borderRadius: rounded ? 20 : 0, backgroundColor: C.ink1 }, height ? { height } : { flex: 1 }]}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {failed && <Text style={{ position: 'absolute', alignSelf: 'center', top: 12, backgroundColor: C.white, color: C.ink7, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>Map unavailable right now</Text>}
    </View>
  );
}
