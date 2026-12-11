'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { deliveryFeeNotes, GutadApiError, type ChefAvailability, type Quote } from '@gutad/shared';
import { api, money, newIdempotencyKey, when } from '@/lib/api';
import { cartSubtotal, useCart } from '@/lib/cart';
import { useApi, useSession } from '@/lib/hooks';
import { Alert, Button, Card, Input, Select, Textarea } from '@/components/ui';
import { SmsOptIn } from '@/components/legal';
import { CardField, type CardToken } from '@/components/card-field';
import { DateSlotPicker, orderByLabel, preferredDate } from '@/components/date-slot-picker';

type Fulfillment = 'PICKUP' | 'DELIVERY' | 'DINE_IN';

export default function CheckoutPage() {
  const { cart, parked, setQty, clear, switchTo, discardParked, subtotal } = useCart();
  const { user, ready } = useSession();
  const router = useRouter();
  const [fulfillment, setFulfillment] = useState<Fulfillment>('PICKUP');
  // start on delivery when the place delivers (a table/QR order stays as it is); a tap always wins
  const pickedFulfillment = useRef(false);
  const pickFulfillment = (f: Fulfillment) => { pickedFulfillment.current = true; setFulfillment(f); };
  const [schedule, setSchedule] = useState<{ date: string; time: string } | null>(null);
  const [tip, setTip] = useState(15);
  const [promo, setPromo] = useState('');
  const [address, setAddress] = useState({ line1: '', city: '', region: '', postalCode: '', instructions: '', lat: 0, lng: 0 });
  const [guest, setGuest] = useState({ name: '', email: '', phone: '', smsOptIn: false });
  const [card, setCard] = useState<CardToken | null>(null);
  const [savedCardId, setSavedCardId] = useState<string>('');
  const [saveCard, setSaveCard] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [blocked, setBlocked] = useState<{ code: string; message: string; nextOpenAt?: string } | null>(null);
  const [useCredits, setUseCredits] = useState(0);
  const [useGift, setUseGift] = useState(false);
  const [utensils, setUtensils] = useState(false);
  const [table, setTable] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('table') || '' : ''));
  const [speed, setSpeed] = useState<'STANDARD' | 'PRIORITY'>('STANDARD');
  const [quote, setQuote] = useState<(Quote & { seller?: { firstParty: boolean; label: string } | null; chefTerms?: { chargedNow: boolean; freeCancelUntil: string | null; lateRefundPct: number } | null }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idem = useRef(newIdempotencyKey());
  const { data: loc } = useApi<{ id: string; name: string; acceptsDelivery: boolean; acceptsPickup: boolean; acceptsDineIn?: boolean; chefKitchen?: boolean; pickupTimes: { date: string; slots: string[] }[]; timezone: string }>(cart.locationId ? `/public/locations/${cart.locationId}` : null);
  const { data: credits } = useApi<{ availableCents: number }>(user ? '/me/credits' : null);
  const { data: gifts, reload: reloadGifts } = useApi<{ balanceCents: number }>(user ? '/me/gift-cards' : null);
  const [giftCode, setGiftCode] = useState('');
  const [giftMsg, setGiftMsg] = useState<string | null>(null);
  const addGift = async () => { try { const r = await api.post<{ walletCents: number }>('/me/gift-cards/claim', { code: giftCode }); setGiftCode(''); setGiftMsg(`Gift balance ${money(r.walletCents)} ready to use.`); setUseGift(true); reloadGifts(); } catch (e) { setGiftMsg((e as Error).message); } };
  const { data: cards } = useApi<{ id: string; brand: string | null; last4: string | null; isDefault: boolean }[]>(user ? '/me/payment-methods' : null);
  useEffect(() => {
    if (!loc || pickedFulfillment.current || cart.channel === 'QR' || table) return;
    setFulfillment(loc.acceptsDelivery ? 'DELIVERY' : 'PICKUP');
  }, [loc?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Gutad Chef Network: chef dishes are cooked to order on a chosen day. The cart's calendar applies the strictest
  // dish's notice and cutoff and every daily limit; quotes hold the portions for this checkout (holdKey).
  const holdKey = useRef(newIdempotencyKey());
  const chef = !!loc?.chefKitchen;
  const [avail, setAvail] = useState<ChefAvailability | null>(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availNonce, setAvailNonce] = useState(0);
  // other chef carts waiting (dish pages park carts per chef): offer one checkout for all of them
  const [parkedChefs, setParkedChefs] = useState(0);
  useEffect(() => {
    if (!chef || !parked.length) { setParkedChefs(0); return; }
    let cancelled = false;
    Promise.all(parked.map((p) => api.get<{ chefKitchen?: boolean }>(`/public/locations/${p.locationId}`).then((l) => !!l.chefKitchen).catch(() => false))).then((r) => { if (!cancelled) setParkedChefs(r.filter(Boolean).length); });
    return () => { cancelled = true; };
  }, [chef, parked]);
  const cartKey = cart.lines.map((l) => `${l.menuItemId}:${l.quantity}`).join(',');
  useEffect(() => {
    if (!chef || !cart.locationId || !cart.lines.length) return;
    let cancelled = false;
    setAvailLoading(true);
    api.post<ChefAvailability>(`/public/chef-kitchens/${cart.locationId}/availability`, { lines: cart.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })), holdKey: holdKey.current })
      .then((a) => { if (cancelled) return; setAvail(a); setSchedule((cur) => { const ok = (d?: string | null) => !!d && a.days.some((x) => x.date === d && x.status === 'AVAILABLE'); if (cur && ok(cur.date)) return a.days.find((x) => x.date === cur.date)!.slots.includes(cur.time) ? cur : { date: cur.date, time: '' }; const pref = preferredDate.get(cart.locationId!); return { date: ok(pref) ? pref! : a.earliestDate || '', time: '' }; }); })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setAvailLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chef, cart.locationId, cartKey, availNonce]);
  useEffect(() => { const d = cards?.find((c) => c.isDefault) || cards?.[0]; if (d && !savedCardId) setSavedCardId(d.id); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [cards]);
  const { data: me } = useApi<{ addresses: { line1: string; city: string; region: string; postalCode: string; lat: number | null; lng: number | null; isDefault: boolean }[] }>(user ? '/auth/me' : null);

  useEffect(() => {
    const d = me?.addresses?.find((a) => a.isDefault) || me?.addresses?.[0];
    if (d && !address.line1) setAddress({ line1: d.line1, city: d.city, region: d.region, postalCode: d.postalCode, instructions: '', lat: d.lat || 0, lng: d.lng || 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const tipCents = Math.round((subtotal * tip) / 100);

  useEffect(() => {
    if (!cart.locationId || !cart.lines.length) { setQuote(null); return; }
    let cancelled = false;
    const run = async () => {
      setError(null);
      try {
        let scheduledFor: string | null = null;
        if (chef && !(schedule?.date && schedule.time)) { if (!cancelled) { setQuote(null); setBlocked(null); } return; }
        if (schedule?.date && schedule.time) scheduledFor = (await api.get<{ iso: string }>(`/public/locations/${cart.locationId}/local-time?date=${schedule.date}&time=${schedule.time}`)).iso;
        const q = await api.post<Quote>('/quotes', { locationId: cart.locationId, channel: cart.channel, fulfillmentType: fulfillment, lines: cart.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, modifierOptionIds: l.modifierOptionIds, specialInstructions: l.specialInstructions, chefRequestQuoteId: l.chefRequestQuoteId })), scheduledFor, tipCents, deliveryOption: fulfillment === 'DELIVERY' ? speed : undefined, promoCode: promo || undefined, useCreditsCents: useCredits || undefined, useGiftBalance: useGift || undefined, deliveryAddress: fulfillment === 'DELIVERY' ? { ...address, lat: address.lat || undefined, lng: address.lng || undefined } : undefined, ...(chef ? { holdKey: holdKey.current } : {}) });
        if (!cancelled) { setQuote(q); setBlocked(null); }
      } catch (e) {
        if (!cancelled) {
          setQuote(null);
          const body = e instanceof GutadApiError ? (e.body as unknown as { code?: string; nextOpenAt?: string } | null) : null;
          if (body?.code) { setBlocked({ code: body.code, message: (e as Error).message, nextOpenAt: body.nextOpenAt }); setError(null); if (CAPACITY_CODES.includes(body.code)) setAvailNonce((n) => n + 1); }
          else { setBlocked(null); setError((e as Error).message); }
        }
      }
    };
    const t = setTimeout(run, 350);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, fulfillment, schedule, tipCents, promo, address.lat, address.lng, address.line1, useCredits, useGift, ready, speed]);

  const geocode = async () => {
    // Pilot geocoder: a demo pin in lower Manhattan. Replace with Google/Mapbox when GEOCODER_PROVIDER=google.
    setAddress((a) => ({ ...a, lat: 40.7346, lng: -73.9975 }));
  };

  const place = async () => {
    if (!quote) return;
    setBusy(true);
    setError(null);
    try {
      if (!user) {
        if (!guest.email || !guest.name) throw new Error('Name and email are required for guest checkout');
      }
      const cardNeeded = quote.totalCents > 0;
      if (cardNeeded && !(user && savedCardId && savedCardId !== 'new') && !card) throw new Error('Choose a card');
      const useSaved = !!user && !!savedCardId && savedCardId !== 'new';
      if (user && saveCard && !useSaved && card) await api.post('/me/payment-methods', { paymentMethodId: card.token, last4: card.last4, brand: card.brand }).catch(() => undefined);
      const order = await api.post<{ id: string }>('/orders', { quoteId: quote.id, utensils, tableNumber: fulfillment === 'DINE_IN' ? table || undefined : undefined, ...(!cardNeeded ? {} : useSaved ? { savedPaymentMethodId: savedCardId } : { paymentMethodId: card!.token }), guest: user ? undefined : guest }, idem.current);
      setDeclined(false);
      clear();
      router.push(`/orders/${order.id}${user ? '' : `?email=${encodeURIComponent(guest.email)}`}`);
    } catch (e) {
      setError((e as Error).message);
      const code = e instanceof GutadApiError ? (e.body as unknown as { code?: string } | null)?.code : undefined;
      // A declined card keeps the same quote; a fresh idempotency key lets the next card be tried.
      if (code === 'PAYMENT_DECLINED') { setDeclined(true); idem.current = newIdempotencyKey(); }
      // capacity went while paying: refresh the calendar so the customer can pick another day
      if (code && CAPACITY_CODES.includes(code)) { idem.current = newIdempotencyKey(); setQuote(null); setAvailNonce((n) => n + 1); }
      if ((e as Error).message.includes('expired')) idem.current = newIdempotencyKey();
    } finally {
      setBusy(false);
    }
  };

  if (!cart.lines.length) return <div className="py-16 text-center text-ink-500">Your cart is empty. <Link href="/search" className="text-brand-600 underline">Find a restaurant</Link>.</div>;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        {chef && parkedChefs > 0 && (
          <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4">
            <div className="font-semibold">Ordering from {parkedChefs + 1} chefs?</div>
            <p className="text-sm text-ink-700">Pick a day for each and pay once for all {parkedChefs + 1} deliveries.</p>
            <Link href="/checkout/chefs"><Button className="mt-2" size="sm">Check out all chefs together</Button></Link>
          </div>
        )}
        {parked.length > 0 && (
          <Card title="Your other saved orders">
            <p className="text-xs text-ink-500">These are separate orders. After you place this one, the next starts automatically.</p>
            <ul className="mt-1 divide-y divide-ink-100 text-sm">{parked.map((p) => <li key={p.locationId} className="flex items-center justify-between py-1.5"><span>{p.locationName} · {p.lines.reduce((a, l) => a + l.quantity, 0)} items · {money(cartSubtotal(p))}</span><span className="flex gap-2"><button className="text-xs underline" onClick={() => switchTo(p.locationId!)}>Check out this one first</button><button className="text-xs text-red-600" onClick={() => discardParked(p.locationId!)}>Remove</button></span></li>)}</ul>
          </Card>
        )}
        <Card title={`Order from ${cart.locationName}`}>
          <ul className="divide-y divide-ink-100 text-sm">
            {cart.lines.map((l) => (
              <li key={l.key} className="flex items-center justify-between py-2">
                <div><div className="font-medium">{l.name}</div>{l.modifierNames.length > 0 && <div className="text-xs text-ink-500">{l.modifierNames.join(', ')}</div>}{l.specialInstructions && <div className="text-xs italic text-ink-500">“{l.specialInstructions}”</div>}</div>
                <div className="flex items-center gap-2">{l.chefRequestQuoteId ? <><span className="text-xs text-ink-500">Quoted × {l.quantity}</span><Button size="sm" variant="ghost" onClick={() => setQty(l.key, 0)} aria-label={`Remove ${l.name}`}>Remove</Button></> : <><Button size="sm" variant="secondary" onClick={() => setQty(l.key, l.quantity - 1)}>−</Button><span>{l.quantity}</span><Button size="sm" variant="secondary" onClick={() => setQty(l.key, l.quantity + 1)}>+</Button></>}<span className="w-16 text-right">{money((l.unitPriceCents + l.modifiersCents) * l.quantity)}</span></div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="How do you want it?">
          <div role="radiogroup" aria-label="Pickup or delivery" className="grid gap-2 sm:grid-cols-2">
            {loc?.acceptsDelivery && <FulfillmentChoice on={fulfillment === 'DELIVERY'} onPick={() => pickFulfillment('DELIVERY')} icon="🛵" title="Delivery" sub="A courier brings it to your address" />}
            {loc?.acceptsPickup !== false && <FulfillmentChoice on={fulfillment === 'PICKUP'} onPick={() => pickFulfillment('PICKUP')} icon="🛍️" title="Pickup" sub={`You collect it at ${loc?.name || 'the restaurant'}`} />}
            {(cart.channel === 'QR' || !!table) && loc?.acceptsDineIn !== false && <FulfillmentChoice on={fulfillment === 'DINE_IN'} onPick={() => pickFulfillment('DINE_IN')} icon="🍽️" title="Dine in" sub="Served at your table" />}
          </div>
          {fulfillment === 'DINE_IN' && <Input className="mt-3 w-40" label="Table number" value={table} onChange={(e) => setTable(e.target.value)} />}
          {fulfillment !== 'DINE_IN' && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={utensils} onChange={(e) => setUtensils(e.target.checked)} /> Include utensils and napkins</label>}
          <div className="mt-3 flex flex-wrap items-end gap-2">
            {!loc?.chefKitchen && <Select label="When" value={schedule ? 'later' : 'now'} onChange={(e) => setSchedule(e.target.value === 'now' ? null : { date: loc?.pickupTimes?.find((d) => d.slots.length)?.date || '', time: '' })}><option value="now">As soon as possible</option><option value="later">Schedule for later</option></Select>}
            {schedule && !chef && <Select label="Day" value={schedule.date} onChange={(e) => setSchedule({ date: e.target.value, time: '' })}>{loc?.pickupTimes?.filter((d) => d.slots.length).map((d) => <option key={d.date} value={d.date}>{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</option>)}</Select>}
            {schedule && !chef && <Select label="Time" value={schedule.time} onChange={(e) => setSchedule({ ...schedule, time: e.target.value })}><option value="">Pick a time</option>{loc?.pickupTimes?.find((d) => d.date === schedule.date)?.slots.map((s) => <option key={s} value={s}>{s}</option>)}</Select>}
          </div>
          {chef && (
            <div className="mt-4 border-t border-ink-100 pt-4">
              <DateSlotPicker availability={avail} value={schedule} onChange={(v) => { setSchedule(v); if (cart.locationId) preferredDate.set(cart.locationId, v.date); }} loading={availLoading} title={fulfillment === 'DELIVERY' ? 'Delivery day and time' : 'Pickup day and time'} />
              {(() => { const q = cart.lines.find((l) => l.serviceDate)?.serviceDate; return q ? <p className={`mt-2 text-sm ${schedule?.date && schedule.date !== q ? 'text-amber-700' : 'text-ink-500'}`}>Your special request is quoted for {new Date(`${q}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}{schedule?.date && schedule.date !== q ? '. Choose that day.' : '.'}</p> : null; })()}
              <p className="mt-2 text-xs text-ink-500">Chef dishes are cooked to order for the day you choose. Your portions are held for 10 minutes while you check out.</p>
            </div>
          )}
          {fulfillment === 'DELIVERY' && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Input label="Street address" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value, lat: 0, lng: 0 })} className="sm:col-span-2" />
              <Input label="City" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
              <div className="grid grid-cols-2 gap-2"><Input label="State" value={address.region} onChange={(e) => setAddress({ ...address, region: e.target.value })} /><Input label="ZIP" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} /></div>
              <Input label="Delivery instructions" value={address.instructions} onChange={(e) => setAddress({ ...address, instructions: e.target.value })} className="sm:col-span-2" />
              {!address.lat && <Button variant="secondary" onClick={geocode}>Verify address</Button>}
              {!!address.lat && <p className="text-xs text-emerald-700">Address verified ✓</p>}
            </div>
          )}
        </Card>
        <Card title="Tip & promo">
          <div className="flex flex-wrap gap-2">{[0, 10, 15, 20, 25].map((p) => <Button key={p} size="sm" variant={tip === p ? 'primary' : 'secondary'} onClick={() => setTip(p)}>{p === 0 ? 'No tip' : `${p}%`}</Button>)}</div>
          <div className="mt-3 flex gap-2"><Input placeholder="Promo code" value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} /></div>
          {!!credits?.availableCents && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={useCredits > 0} onChange={(e) => setUseCredits(e.target.checked ? credits.availableCents : 0)} /> Apply {money(credits.availableCents)} in credits</label>}
          {user && (
            <div className="mt-3 border-t border-ink-100 pt-3">
              {!!gifts?.balanceCents && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useGift} onChange={(e) => setUseGift(e.target.checked)} /> Use my gift card balance ({money(gifts.balanceCents)})</label>}
              <div className="mt-2 flex gap-2"><Input placeholder="Gift card code" value={giftCode} onChange={(e) => setGiftCode(e.target.value.toUpperCase())} /><Button variant="secondary" disabled={giftCode.length < 4} onClick={addGift}>Add</Button></div>
              {giftMsg && <p className="mt-1 text-xs text-ink-500">{giftMsg}</p>}
            </div>
          )}
        </Card>
        <Card title={user ? `Paying as ${user.email}` : 'Your details'}>
          {!user && (
            <div className="grid gap-2 sm:grid-cols-3">
              <Input label="Name" value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} />
              <Input label="Email" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} />
              <Input label="Phone" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} />
              <SmsOptIn className="sm:col-span-3" checked={guest.smsOptIn} onChange={(v) => setGuest({ ...guest, smsOptIn: v })} />
              <p className="text-xs text-ink-500 sm:col-span-3">Checking out as a guest. <Link href="/account" className="underline">Sign in</Link> to save addresses and earn points.</p>
            </div>
          )}
          {user && !!cards?.length && (
            <Select className="mt-2" label="Pay with" value={savedCardId} onChange={(e) => { setSavedCardId(e.target.value); setDeclined(false); }}>
              {cards.map((c) => <option key={c.id} value={c.id}>{c.brand} •••• {c.last4}{c.isDefault ? ' (default)' : ''}</option>)}
              <option value="new">A different card</option>
            </Select>
          )}
          {(!user || !cards?.length || savedCardId === 'new') && <CardField value={card} onChange={(t) => { setCard(t); setDeclined(false); }} />}
          {user && (!cards?.length || savedCardId === 'new') && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} /> Save this card for next time</label>}
          {declined && <div className="mt-2"><Alert>That card was declined. Your order is still held at the same price; choose another card and try again.</Alert></div>}
          {quote?.seller?.firstParty && <p className="mt-1 text-xs font-medium text-ink-700">{quote.seller.label}. Gutad prepares and sells this food and is responsible for it.</p>}
          {chef && <p className="mt-1 text-xs text-ink-500">Chef orders are charged now, sold by Gutad. Full refund if the chef declines or doesn’t confirm in time, or if you cancel before the order cutoff{quote?.chefTerms?.freeCancelUntil && loc ? ` (${orderByLabel(quote.chefTerms.freeCancelUntil, loc.timezone)})` : ''}{quote?.chefTerms ? (quote.chefTerms.lateRefundPct ? `; ${quote.chefTerms.lateRefundPct}% refund after that` : '; no refund after that') : ''}.</p>}
          <p className="mt-1 text-xs text-ink-300">{chef ? '' : 'Card is authorized now and captured only when the restaurant accepts. '} Test mode: numbers ending in 0002 are declined.</p>
        </Card>
      </div>
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Card title="Summary">
          {error && <div className="mb-2"><Alert>{error}</Alert></div>}
          {quote ? (
            <div className="space-y-1 text-sm">
              <Row l="Subtotal" v={money(quote.subtotalCents)} />
              {quote.promotions?.length ? quote.promotions.map((p) => <Row key={p.promotionId} l={p.automatic ? p.name : `${p.name}${p.code ? ` (${p.code})` : ''}`} v={p.discountCents ? `−${money(p.discountCents)}` : 'Free delivery'} />) : quote.discountCents > 0 ? <Row l="Promo" v={`−${money(quote.discountCents)}`} /> : null}
              <Row l="Tax" v={money(quote.taxCents)} />
              {quote.serviceFeeCents > 0 && <Row l="Service fee (delivery)" v={money(quote.serviceFeeCents)} />}
              {fulfillment === 'DELIVERY' && (() => {
                const n = deliveryFeeNotes(quote.delivery, loc?.name || 'the store');
                return (
                  <>
                    <Row l="Delivery" v={quote.delivery && n.free && quote.delivery.standardFeeCents > 0 ? <span><s className="mr-1 text-ink-400">{money(quote.delivery.standardFeeCents)}</s><b className="text-green-700">Free</b></span> : quote.deliveryFeeCents ? money(quote.deliveryFeeCents) : 'Free'} />
                    {n.note && <p className={`text-xs ${n.free ? 'text-green-700' : 'text-ink-500'}`}>{n.note}</p>}
                    {n.nudge && <p className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{n.nudge}</p>}
                    {(quote.delivery?.options?.length ?? 0) > 1 && (
                      <div className="my-2 space-y-1.5" role="radiogroup" aria-label="Delivery speed">
                        {quote.delivery!.options!.map((op) => {
                          const on = (quote.delivery?.option ?? 'STANDARD') === op.id;
                          const extra = op.feeCents - (quote.delivery!.options![0].feeCents);
                          return (
                            <button key={op.id} type="button" role="radio" aria-checked={on} onClick={() => setSpeed(op.id)} className={`w-full rounded-xl border p-2 text-left text-sm ${on ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-400' : 'border-ink-200 hover:bg-ink-50'}`}>
                              <div className="flex justify-between font-semibold"><span>{op.id === 'PRIORITY' ? '⚡ Priority' : 'Standard'}</span><span>{op.id === 'PRIORITY' ? `+${money(extra)}` : op.feeCents ? money(op.feeCents) : 'Free'}</span></div>
                              <div className="text-xs text-ink-500">About {op.etaMinutes} min{op.id === 'PRIORITY' ? ` · goes straight to you, no other orders on the way. If it’s more than ${quote.delivery?.lateGraceMinutes || 10} min late, the priority fee is refunded.` : ' · your courier may pick up another order on the way'}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
              <Row l="Tip" v={money(quote.tipCents)} />
              {quote.paymentMix && (quote.paymentMix.creditsCents + quote.paymentMix.loyaltyCents + quote.paymentMix.giftCents) > 0 ? (
                <>
                  <div className="flex justify-between border-t border-ink-100 pt-2 font-medium"><span>Order total</span><span>{money(quote.totalCents + quote.paymentMix.creditsCents + quote.paymentMix.loyaltyCents + quote.paymentMix.giftCents)}</span></div>
                  <p className="pt-1 text-xs font-semibold uppercase text-ink-500">Paid with</p>
                  {quote.paymentMix.creditsCents > 0 && <Row l="Gutad credits" v={`−${money(quote.paymentMix.creditsCents)}`} />}
                  {quote.paymentMix.loyaltyCents > 0 && <Row l="Points" v={`−${money(quote.paymentMix.loyaltyCents)}`} />}
                  {quote.paymentMix.giftCents > 0 && <Row l="Gift card" v={`−${money(quote.paymentMix.giftCents)}`} />}
                  <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-semibold"><span>{quote.totalCents ? 'Card pays' : 'Nothing to pay by card'}</span><span>{money(quote.totalCents)}</span></div>
                </>
              ) : <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-semibold"><span>Total</span><span>{money(quote.totalCents)}</span></div>}
              <p className="pt-1 text-xs text-ink-500">{quote.promiseAt ? `Estimated ${fulfillment === 'DELIVERY' ? 'delivery' : 'ready'}: ${when(quote.promiseAt)}` : ''}</p>
              {fulfillment === 'DELIVERY' && quote.serviceFeeCents > 0 && <p className="text-xs text-ink-500">Delivery is free. Delivery orders carry a service fee, waived for Gutad+ members. Pickup has no service fee.</p>}
              {quote.warnings.map((w) => <p key={w} className="text-xs text-amber-700">{w}</p>)}
              <Button className="mt-3 w-full" size="lg" disabled={busy} onClick={place}>{busy ? 'Placing…' : `${fulfillment === 'DELIVERY' ? `Place delivery order to ${address.line1 || 'your address'}` : fulfillment === 'DINE_IN' ? 'Place dine-in order' : 'Place pickup order'} · ${money(quote.totalCents)}`}</Button>
              <p className="text-[11px] text-ink-300">Quote valid until {when(quote.expiresAt)}; prices revalidate automatically.</p>
            </div>
          ) : blocked ? (
            <div className="space-y-2 text-sm"><Alert tone="info">{BLOCKED_TEXT[blocked.code] || blocked.message}{blocked.nextOpenAt ? ` Opens ${when(blocked.nextOpenAt)}.` : ''}</Alert>{['CLOSED', 'PAUSED', 'SCHEDULE_TOO_SOON', 'SLOT_FULL', 'KITCHEN_BUSY'].includes(blocked.code) && <p className="text-xs text-ink-500">Choose “Schedule for later” to pick another time.</p>}{blocked.code === 'ACCOUNT_RESTRICTED' && <Link className="text-xs underline" href="/account">See account notice</Link>}</div>
          ) : chef && !schedule?.time ? (
            <p className="text-sm text-ink-500">{schedule?.date ? 'Pick a time to see your total.' : 'Pick a day and time to see your total.'}</p>
          ) : (
            <p className="text-sm text-ink-500">{fulfillment === 'DELIVERY' && !address.lat ? 'Verify your address to get a delivery quote.' : 'Calculating…'}</p>
          )}
        </Card>
      </aside>
    </div>
  );
}

const BLOCKED_TEXT: Record<string, string> = {
  PAUSED: 'This restaurant has paused new orders for a moment.',
  CLOSED: 'This restaurant is closed right now.',
  SCHEDULE_TOO_SOON: 'That time is too soon for this restaurant to prepare your order.',
  SLOT_FULL: 'That time slot is full.',
  DELIVERY_UNAVAILABLE: 'Delivery is not available to this address right now. Pickup may still be possible.',
  ITEM_UNAVAILABLE: 'Something in your cart is no longer available. Remove it to continue.',
  SEPARATE_ORDER_REQUIRED: 'Items from different places need separate orders.',
  ACCOUNT_RESTRICTED: 'Ordering is paused on your account.',
  KITCHEN_BUSY: 'The kitchen is at capacity right now. Schedule for a little later and it will be ready on time.',
  SCHEDULE_REQUIRED: 'Chef dishes are cooked to order. Pick a day and time.',
  CHEF_NOT_COOKING: 'The chef isn’t cooking that day. Pick another day.',
  CHEF_PAUSED: 'The chef is away that day. Pick another day.',
  CHEF_TOO_FAR: 'That day isn’t open for orders yet.',
  CHEF_TIME_UNAVAILABLE: 'That time isn’t available. Pick one of the listed times.',
};
/** the server's own message names the dish and what's left; these refresh the calendar */
const CAPACITY_CODES = ['DISH_CAPACITY_FULL', 'KITCHEN_CAPACITY_FULL', 'CHEF_CUTOFF_PASSED', 'CHEF_PAUSED', 'CHEF_NOT_COOKING'];

function Row({ l, v }: { l: string; v: React.ReactNode }) {
  return <div className="flex justify-between"><span className="text-ink-500">{l}</span><span>{v}</span></div>;
}

/** One big pickup/delivery option, so the choice can't be missed. */
function FulfillmentChoice({ on, onPick, icon, title, sub }: { on: boolean; onPick: () => void; icon: string; title: string; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition ${on ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white hover:border-ink-300'}`}>
      <span className="text-2xl" aria-hidden>{icon}</span>
      <span className="flex-1"><span className="block font-semibold">{title}</span><span className="block text-xs text-ink-500">{sub}</span></span>
      <span className={`h-5 w-5 rounded-full border-2 ${on ? 'border-brand-500 bg-brand-500 shadow-[inset_0_0_0_3px_white]' : 'border-ink-300'}`} aria-hidden />
    </button>
  );
}
