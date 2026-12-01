// Courier background location decisions. Run: node scripts/test-tracking-rules.mjs (Node 23.6+ runs the TypeScript directly)
import assert from 'node:assert/strict';
import { afterReply, IDLE_LIMIT_MS, MAX_FIX_AGE_MS, MIN_GAP_MS, pickFix, stopsTracking } from '../apps/mobile/src/courier/tracking-rules.ts';

const now = 1_800_000_000_000;
const fix = (ago) => ({ lat: 1, lng: 2, at: now - ago });
// which fix is sent
assert.equal(pickFix([], now, 0), null);
assert.equal(pickFix([fix(5000), fix(1000), fix(9000)], now, 0).at, now - 1000);
assert.equal(pickFix([fix(0)], now, now - MIN_GAP_MS + 1), null);
assert.ok(pickFix([fix(0)], now, now - MIN_GAP_MS));
assert.equal(pickFix([fix(MAX_FIX_AGE_MS + 1)], now, 0), null);
// what happens next
const r = (isAvailable, activeJobs) => ({ isAvailable, activeJobs });
const long = now - IDLE_LIMIT_MS - 1;
assert.equal(afterReply(r(true, 0), now, now), 'keep');
assert.equal(afterReply(r(false, 0), now, now), 'stop');
assert.equal(afterReply(r(false, 1), now, now), 'keep'); // offline, still delivering
assert.equal(afterReply(r(true, 0), now, long), 'go-offline');
assert.equal(afterReply(r(true, 1), now, long), 'keep'); // never in the middle of a delivery
assert.equal(afterReply(r(false, 0), now, long), 'stop');
assert.equal(afterReply({}, now, long), 'keep'); // API without phase 7
// errors
assert.ok(stopsTracking(403) && stopsTracking(404));
assert.ok(!stopsTracking(401) && !stopsTracking(500) && !stopsTracking(null));
console.log('tracking rules: all passed');
