import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { GutadApiError } from '@gutad/shared';
import { api, session, unlockSession } from '../api';
import { afterReply, pickFix, stopsTracking, type Fix, type LocationReply } from './tracking-rules';

/**
 * Courier location while online, also when another app (Google Maps) is in front or the screen is locked.
 * Started from the courier screen, so "While using the app" is enough: a foreground service with a notification on
 * Android, the location background mode with the status-bar indicator on iOS. Imported by index.js, because the system
 * may run the task without opening any screen. Web uses tracking.web.ts.
 */
const TASK = 'gutad-courier-location';
const OPENED = 'gutad.courier.opened';

export interface PingResult { pos: Fix; reply?: LocationReply; error?: string }
let listeners: ((r: PingResult) => void)[] = [];
export const onPing = (l: (r: PingResult) => void) => { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); }; };

/** A request that hangs on a bad connection must not hold up every later position. */
const withTimeout = <T,>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('No connection')), 25_000))]);

let lastSentAt = 0;
let sending = false;

/** Send one position. The task and the on-screen timer both come through here, so they never send twice. */
export async function report(fixes: Fix[]): Promise<void> {
  const pos = pickFix(fixes, Date.now(), lastSentAt);
  if (!pos || sending) return;
  sending = true;
  lastSentAt = Date.now();
  try {
    if (!(await session.token())) { await stopTracking(); return; }
    const reply = await withTimeout(api.post<LocationReply>('/driver/location', { lat: pos.lat, lng: pos.lng }));
    listeners.forEach((l) => l({ pos, reply }));
    if (AppState.currentState === 'active') await markOpened();
    const next = afterReply(reply, Date.now(), Number(await AsyncStorage.getItem(OPENED)) || Date.now());
    if (next === 'go-offline') {
      await api.post('/driver/availability', { isAvailable: false });
      await Notifications.scheduleNotificationAsync({ content: { title: 'You’re offline now', body: 'You hadn’t opened Gutad for 2 hours, so we took you offline and stopped using your location.', data: { kind: 'courier.offer' } }, trigger: null }).catch(() => undefined);
    }
    if (next !== 'keep') await stopTracking();
  } catch (e) {
    const status = e instanceof GutadApiError ? e.status : null;
    listeners.forEach((l) => l({ pos, error: (e as Error).message }));
    if (stopsTracking(status)) await stopTracking();
  } finally {
    sending = false;
  }
}

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await report(data.locations.map((l) => ({ lat: l.coords.latitude, lng: l.coords.longitude, at: l.timestamp })));
});

const markOpened = () => AsyncStorage.setItem(OPENED, String(Date.now()));

let starting: Promise<boolean> | null = null;
/** True when background updates are running. Only possible with the app on screen and location already allowed. */
export function startTracking(): Promise<boolean> {
  return (starting ??= begin().catch(() => false).finally(() => { starting = null; }));
}
async function begin(): Promise<boolean> {
  if (AppState.currentState !== 'active') return false;
  if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') return false;
  await markOpened();
  await unlockSession();
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return true;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 20_000,
    distanceInterval: 0,
    activityType: Location.ActivityType.AutomotiveNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'You’re online with Gutad',
      notificationBody: 'Sharing your location for deliveries. Go offline in Gutad to stop.',
      notificationColor: '#f45d0a',
      // a swipe-away must not end tracking in the middle of a delivery; going offline does
      killServiceOnDestroy: false,
    },
  });
  return true;
}

export async function stopTracking(): Promise<void> {
  if (starting) await starting;
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
}

// signing out on this phone ends tracking, whichever screen does it
session.subscribe(() => { void session.user().then((u) => { if (!u) return stopTracking(); }); });
