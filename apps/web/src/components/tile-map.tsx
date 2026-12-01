'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as GlMap, Marker } from 'maplibre-gl';
import { boundsOf, DEFAULT_MAP_STYLE, type MapConfig } from '@gutad/shared';
import { api } from '@/lib/api';

export interface MapPolygon { id?: string; coords: [number, number][]; color?: string; dashed?: boolean; label?: string; fillOpacity?: number }
export interface MapMarker { id?: string; lat: number; lng: number; color?: string; label?: string; title?: string; size?: number; icon?: string }
export interface MapCircle { lat: number; lng: number; radiusKm: number; color?: string }

let style: Promise<string> | null = null;
const loadStyle = () => (style ??= api.get<MapConfig>('/public/map-config').then((c) => c.styleUrl || DEFAULT_MAP_STYLE).catch(() => { style = null; return DEFAULT_MAP_STYLE; }));

const close = (c: [number, number][]) => (c.length && (c[0][0] !== c[c.length - 1][0] || c[0][1] !== c[c.length - 1][1]) ? [...c, c[0]] : c);
function circleCoords(c: MapCircle): [number, number][] {
  const dLat = c.radiusKm / 111.32;
  const dLng = dLat / Math.cos((c.lat * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, i) => { const a = (i / 64) * 2 * Math.PI; return [c.lng + dLng * Math.cos(a), c.lat + dLat * Math.sin(a)]; });
}
const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

function markerEl(m: MapMarker) {
  const el = document.createElement('div');
  const s = m.icon ? 36 : (m.size || 6) * 2;
  Object.assign(el.style, { width: `${s}px`, height: `${s}px` });
  const dot = document.createElement('div');
  Object.assign(dot.style, { width: '100%', height: '100%', borderRadius: '50%', boxSizing: 'border-box', background: m.icon ? '#fff' : m.color || '#141210', border: m.icon ? `3px solid ${m.color || '#141210'}` : '2px solid #fff', boxShadow: '0 1px 3px rgba(20,18,16,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' });
  dot.textContent = m.icon || '';
  dot.title = m.title || m.label || '';
  el.appendChild(dot);
  if (m.label && !m.icon) {
    const t = document.createElement('span');
    t.textContent = m.label;
    Object.assign(t.style, { position: 'absolute', left: `${s + 2}px`, top: '50%', transform: 'translateY(-50%)', whiteSpace: 'nowrap', fontSize: '11px', color: '#141210', textShadow: '0 0 2px #fff, 0 0 2px #fff, 0 0 2px #fff', pointerEvents: 'none' });
    el.appendChild(t);
  }
  return el;
}

/** Vector map (MapLibre): polygons, markers, circles, and an optional click handler (used to draw zones). `fit` frames the markers. */
export function TileMap({ center, zoom = 13, height = 380, polygons = [], markers = [], circles = [], onClick, draft = [], fit }: { center: { lat: number; lng: number }; zoom?: number; height?: number; polygons?: MapPolygon[]; markers?: MapMarker[]; circles?: MapCircle[]; onClick?: (p: { lat: number; lng: number }) => void; draft?: [number, number][]; fit?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof import('maplibre-gl') | null>(null);
  const placed = useRef<Marker[]>([]);
  const click = useRef(onClick);
  click.current = onClick;
  const [map, setMap] = useState<GlMap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let m: GlMap | null = null;
    Promise.all([import('maplibre-gl'), loadStyle()]).then(([mod, url]) => {
      if (!alive || !box.current) return;
      const gl = (mod as unknown as { default?: typeof mod }).default?.Map ? (mod as unknown as { default: typeof mod }).default : mod;
      lib.current = gl;
      const map = new gl.Map({ container: box.current, style: url, center: [center.lng, center.lat], zoom: zoom - 1, dragRotate: false, attributionControl: { compact: true } });
      m = map;
      map.addControl(new gl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('click', (e) => click.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
      // the credit shows in full for 5 s, then folds into its (i) button so it can't cover a pin
      setTimeout(() => { const a = map.getContainer().querySelector('.maplibregl-ctrl-attrib'); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open'); }, 5000);
      map.on('load', () => {
        if (!alive) return;
        map.addSource('shapes', { type: 'geojson', data: fc([]) });
        map.addLayer({ id: 'fill', source: 'shapes', type: 'fill', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'opacity'] } });
        map.addLayer({ id: 'line', source: 'shapes', type: 'line', filter: ['!', ['get', 'dashed']], paint: { 'line-color': ['get', 'color'], 'line-width': 2 } });
        map.addLayer({ id: 'dash', source: 'shapes', type: 'line', filter: ['get', 'dashed'], paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [3, 2] } });
        setFailed(false);
        setMap(map);
      });
      map.on('error', () => { if (alive && !map.isStyleLoaded() && !map.getSource('shapes')) setFailed(true); });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; setMap(null); m?.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shapes = JSON.stringify([polygons, circles, draft]);
  useEffect(() => {
    if (!map) return;
    const poly = (coords: [number, number][], color: string, opacity: number, dashed: boolean): GeoJSON.Feature => ({ type: 'Feature', properties: { color, opacity, dashed }, geometry: { type: 'Polygon', coordinates: [close(coords)] } });
    map.getSource<GeoJSONSource>('shapes')?.setData(fc([
      ...circles.map((c) => poly(circleCoords(c), c.color || '#0284c7', 0.08, true)),
      ...polygons.filter((p) => p.coords.length > 2).map((p) => poly(p.coords, p.color || '#f45d0a', p.fillOpacity ?? 0.15, !!p.dashed)),
      ...(draft.length > 1 ? [{ type: 'Feature', properties: { color: '#141210', opacity: 0, dashed: true }, geometry: { type: 'LineString', coordinates: draft } } as GeoJSON.Feature] : []),
    ]));
  }, [map, shapes]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = JSON.stringify([markers, draft, polygons.map((p) => [p.label, p.coords[0]])]);
  useEffect(() => {
    const gl = lib.current;
    if (!map || !gl) return;
    const list: MapMarker[] = [...markers, ...draft.map(([lng, lat]) => ({ lat, lng, size: 4 })), ...polygons.filter((p) => p.label && p.coords[0]).map((p) => ({ lat: p.coords[0][1], lng: p.coords[0][0], label: p.label, size: 2, color: p.color || '#f45d0a' }))];
    placed.current.forEach((x) => x.remove());
    placed.current = list.map((x) => { const el = markerEl(x); if (click.current) el.style.pointerEvents = 'none'; return new gl.Marker({ element: el }).setLngLat([x.lng, x.lat]).addTo(map); });
  }, [map, all]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (map && !fit) map.easeTo({ center: [center.lng, center.lat] }); }, [map, center.lat, center.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  // reframe only when something moved about 1 km, so a live position doesn't fight the person panning
  const frame = fit ? markers.map((x) => `${x.id}${x.lat.toFixed(2)},${x.lng.toFixed(2)}`).join('|') : '';
  useEffect(() => { const b = boundsOf(markers); if (map && fit && b) map.fitBounds(b, { padding: { top: 56, left: 56, right: 56, bottom: 72 }, maxZoom: 15, duration: 500 }); }, [map, frame]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative overflow-hidden rounded-xl border border-ink-100 bg-ink-50" style={{ height }}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} className={onClick ? '[&_.maplibregl-canvas]:!cursor-crosshair' : undefined} />
      {failed && <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-white px-3 py-1 text-sm text-ink-700 shadow">Map unavailable right now</div>}
    </div>
  );
}
