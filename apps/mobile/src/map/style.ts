import { useEffect, useState } from 'react';
import { DEFAULT_MAP_STYLE, type MapConfig } from '@gutad/shared';
import { api } from '../api';

let cached: Promise<string> | null = null;
const load = () => (cached ??= api.get<MapConfig>('/public/map-config').then((c) => c.styleUrl || DEFAULT_MAP_STYLE).catch(() => { cached = null; return DEFAULT_MAP_STYLE; }));

/** The map style from the server, so a provider change needs no app release. Null for the moment it takes to load. */
export function useMapStyle() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; void load().then((u) => { if (on) setUrl(u); }); return () => { on = false; }; }, []);
  return url;
}
