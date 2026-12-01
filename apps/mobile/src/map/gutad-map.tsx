import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { boundsOf } from '@gutad/shared';
import { C } from '../ui';
import { useMapStyle } from './style';
import { EMPTY_CENTER, frameKey, framePoints, lineGeo, PIN_COLOR, PIN_ICON, PIN_TEXT, zonesGeo, type GutadMapProps, type MapPin } from './types';

function Pin({ p }: { p: MapPin }) {
  const color = p.color || PIN_COLOR[p.kind];
  if (p.kind === 'dot') return <View style={{ width: p.size || 12, height: p.size || 12, borderRadius: 20, backgroundColor: color, borderWidth: 2, borderColor: '#fff' }} />;
  const area = p.kind === 'area';
  const size = area ? 64 : 36;
  return (
    <View accessible accessibilityLabel={p.label || PIN_TEXT[p.kind]} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: area ? 'rgba(5,150,105,0.2)' : color, borderWidth: 3, borderColor: area ? color : '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={PIN_ICON[p.kind]} size={17} color={area ? color : '#fff'} />
    </View>
  );
}

/** Native MapLibre map (iOS and Android). The web build uses gutad-map.web.tsx. */
export function GutadMap({ pins, zones = [], line, height, rounded = true, zoom = 14, center, interactive = true }: GutadMapProps) {
  const style = useMapStyle();
  const cam = useRef<CameraRef>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const points = framePoints(pins, zones);
  const first = points[0] || center || EMPTY_CENTER;
  const bounds = boundsOf(points);
  const spread = !!bounds && (bounds[2] - bounds[0] > 0.002 || bounds[3] - bounds[1] > 0.002);
  const key = frameKey(pins, zones);
  useEffect(() => {
    if (!ready) return;
    if (bounds && spread) cam.current?.fitBounds(bounds, { padding: { top: 56, right: 48, bottom: 56, left: 48 }, duration: 500 });
    else cam.current?.easeTo({ center: [first.lng, first.lat], zoom: points.length || center ? zoom : 10, duration: 400 });
  }, [key, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={[{ overflow: 'hidden', borderRadius: rounded ? 20 : 0, backgroundColor: C.ink1 }, height ? { height } : { flex: 1 }]}>
      {style && (
        <Map style={{ flex: 1 }} mapStyle={style} dragPan={interactive} touchZoom={interactive} touchRotate={false} touchPitch={false} logo={false} compass={false} attribution androidView="texture" onDidFinishLoadingStyle={() => { setReady(true); setFailed(false); }} onDidFailLoadingMap={() => setFailed(true)}>
          <Camera ref={cam} maxZoom={18} initialViewState={{ center: [first.lng, first.lat], zoom: points.length || center ? zoom : 10 }} />
          <GeoJSONSource id="zones" data={zonesGeo(zones)}>
            <Layer id="zones-fill" type="fill" paint={{ 'fill-color': C.brand, 'fill-opacity': ['case', ['get', 'busy'], 0.28, 0.06] }} />
            <Layer id="zones-line" type="line" paint={{ 'line-color': C.brand, 'line-opacity': 0.5, 'line-width': 1.5 }} />
          </GeoJSONSource>
          <GeoJSONSource id="route" data={lineGeo(line || [])}>
            <Layer id="route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': C.brand, 'line-width': 5 }} />
          </GeoJSONSource>
          {pins.map((p) => <Marker key={p.id} id={p.id} lngLat={[p.lng, p.lat]}><Pin p={p} /></Marker>)}
        </Map>
      )}
      {failed && <Text style={{ position: 'absolute', alignSelf: 'center', top: 12, backgroundColor: C.white, color: C.ink7, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' }}>Map unavailable right now</Text>}
    </View>
  );
}
