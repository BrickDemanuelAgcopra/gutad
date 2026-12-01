/** Maps: config, courier zones and route access, and the tracker coordinates on the customer's own order. */
export async function mapsPhase({ call, check, C }) {
  const cfg = await call('GET', '/public/map-config');
  check('Maps: style is public', cfg.status === 200 && /^https:\/\//.test(cfg.json.styleUrl), cfg.json);
  const login = await call('POST', '/auth/login', { email: 'driver@demo.gutad.io', password: 'driver12345' });
  const D = login.json.accessToken;
  const zones = await call('GET', '/driver/map-zones', undefined, D);
  check('Maps: courier sees zones', zones.status === 200 && Array.isArray(zones.json) && zones.json.every((z) => z.id && Array.isArray(z.coords) && typeof z.busy === 'boolean'), zones.json);
  check('Maps: zones need sign-in', (await call('GET', '/driver/map-zones')).status === 401);
  check('Maps: zones are for couriers', (await call('GET', '/driver/map-zones', undefined, C)).status === 404);
  const none = '00000000-0000-4000-8000-000000000000';
  check('Maps: no route for a job that isn’t yours', (await call('GET', `/driver/jobs/${none}/route?lat=40.7&lng=-74`, undefined, D)).status === 404);
  check('Maps: route validates the position', (await call('GET', `/driver/jobs/${none}/route?lat=999&lng=-74`, undefined, D)).status === 400);
  const jobs = (await call('GET', '/driver/jobs', undefined, D)).json;
  if (Array.isArray(jobs) && jobs.length) {
    const r = await call('GET', `/driver/jobs/${jobs[0].id}/route?lat=40.7&lng=-74`, undefined, D);
    check('Maps: own route is null without a routing provider', r.status === 200 && r.json.route === null, r.json);
    check('Maps: another person can’t read it', (await call('GET', `/driver/jobs/${jobs[0].id}/route?lat=40.7&lng=-74`, undefined, C)).status === 404);
  }
  const list = (await call('GET', '/me/orders', undefined, C)).json;
  const mine = Array.isArray(list) ? list.filter((o) => o.fulfillmentType === 'DELIVERY') : [];
  let seen = null;
  for (const o of mine) { const r = await call('GET', `/orders/${o.id}`, undefined, C); if (r.json.delivery) { seen = r.json; break; } }
  check('Maps: a delivery order carries tracker coordinates', !!seen && 'pickup' in seen.delivery.map && 'dropoff' in seen.delivery.map, seen?.delivery ?? mine.length);
  if (seen) {
    const pub = await call('GET', `/public/delivery/${seen.delivery.id}/track`);
    check('Maps: the public tracker has no address coordinates', pub.status === 200 && !('map' in pub.json) && !('pickup' in pub.json) && !('dropoff' in pub.json), pub.json);
    check('Maps: strangers can’t read the order', (await call('GET', `/orders/${seen.id}`)).status >= 400);
  }
}
