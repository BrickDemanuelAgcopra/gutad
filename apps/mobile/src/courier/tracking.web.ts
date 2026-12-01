import { api } from '../api';
import { pickFix, type Fix, type LocationReply } from './tracking-rules';

/** Browsers have no background location: positions are sent only while the page is open. */
export interface PingResult { pos: Fix; reply?: LocationReply; error?: string }
let listeners: ((r: PingResult) => void)[] = [];
export const onPing = (l: (r: PingResult) => void) => { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); }; };

let lastSentAt = 0;
export async function report(fixes: Fix[]): Promise<void> {
  const pos = pickFix(fixes, Date.now(), lastSentAt);
  if (!pos) return;
  lastSentAt = Date.now();
  try {
    const reply = await api.post<LocationReply>('/driver/location', { lat: pos.lat, lng: pos.lng });
    listeners.forEach((l) => l({ pos, reply }));
  } catch (e) {
    listeners.forEach((l) => l({ pos, error: (e as Error).message }));
  }
}
export const startTracking = async () => false;
export const stopTracking = async () => undefined;
