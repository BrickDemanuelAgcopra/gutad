/** Decisions of the background location task, kept free of native code so they can be tested. */
export const MIN_GAP_MS = 15_000;
export const MAX_FIX_AGE_MS = 120_000;
/** online, no delivery, and the app not opened for this long: go offline rather than keep tracking somebody who forgot */
export const IDLE_LIMIT_MS = 2 * 3_600_000;

export interface Fix { lat: number; lng: number; at: number }
export interface LocationReply { at?: string; isAvailable?: boolean; activeJobs?: number; nearest?: { name: string; km: number } | null; radiusKm?: number }

/** The newest usable fix of a batch, or null when it is stale or the last send was moments ago. */
export function pickFix(fixes: Fix[], now: number, lastSentAt: number): Fix | null {
  if (now - lastSentAt < MIN_GAP_MS) return null;
  const f = fixes.reduce<Fix | null>((a, b) => (!a || b.at > a.at ? b : a), null);
  return f && now - f.at <= MAX_FIX_AGE_MS ? f : null;
}

/** stop: the server says this courier is offline and has no delivery. go-offline: idle too long. An older API says neither. */
export function afterReply(r: LocationReply, now: number, lastOpenedAt: number): 'keep' | 'stop' | 'go-offline' {
  if (r.isAvailable === undefined || r.activeJobs === undefined) return 'keep';
  if (r.activeJobs > 0) return 'keep';
  if (!r.isAvailable) return 'stop';
  return now - lastOpenedAt > IDLE_LIMIT_MS ? 'go-offline' : 'keep';
}

/** Errors that mean this phone has no business sending a location: not a courier, or not allowed. */
export const stopsTracking = (status: number | null) => status === 403 || status === 404;
