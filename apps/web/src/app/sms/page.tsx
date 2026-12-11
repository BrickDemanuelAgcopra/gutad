import Link from 'next/link';
import { LEGAL_EFFECTIVE, SUPPORT_EMAIL, smsDisclosure } from '@/components/legal';

export const metadata = {
  title: 'Gutad text messages',
  description: 'How to opt in to Gutad order, delivery and reservation texts, what we send, how often, and how to stop with STOP or get help with HELP.',
};

/** Static picture of the opt-in, so carriers reviewing the 10DLC campaign can see it without signing in or filling a cart. */
function OptInPreview({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="rounded-2xl border border-ink-100 bg-ink-50/40 p-4">
      <figcaption className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</figcaption>
      <div aria-hidden className="pointer-events-none select-none space-y-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">{children}</div>
    </figure>
  );
}

function FakeField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-ink-500">{label}</span>
      <div className="w-full rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm text-ink-900">{value}</div>
    </div>
  );
}

function FakeOptIn() {
  return (
    <div className="flex items-start gap-2 text-sm">
      <span className="mt-1 inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-ink-300 bg-white" />
      <span>
        <span className="text-ink-900">Text me updates about my orders and reservations</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">
          {smsDisclosure()} Consent is not a condition of purchase. See our <u>SMS terms</u> and <u>Privacy Policy</u>.
        </span>
      </span>
    </div>
  );
}

const SAMPLES = [
  'Gutad: Order #A1B2 is confirmed. Track it at gutad.io/orders',
  'Gutad: Your order #A1B2 is ready — show code 4821 at the counter.',
  'Gutad: Your courier is on the way with order #A1B2.',
  'Gutad: See you at Luna Bistro on Fri 7:30 PM (code R7K2QX).',
  'Gutad: New sign-in to your account from Chrome on Windows. Not you? Reset your password at gutad.io',
];

export default function SmsProgramPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold">Gutad text messages</h1>
      <p className="mt-1 text-sm text-ink-500">Effective {LEGAL_EFFECTIVE} · Gutad LLC</p>
      <p className="mt-4 text-ink-700">
        Gutad sends text messages about orders, deliveries, reservations and account security to people who ask for them. This page shows where you opt in, what we send, and how to stop.
      </p>

      <div className="mt-6 space-y-8 rounded-2xl border border-ink-100 bg-white p-6 text-sm leading-relaxed text-ink-700 shadow-card">
        <section id="opt-in">
          <h2 className="text-lg font-semibold text-ink-900">How you opt in</h2>
          <p className="mt-2">
            You opt in on gutad.io or in the Gutad app by entering your mobile number and ticking the <b>&quot;Text me updates about my orders and reservations&quot;</b> box. The box is never ticked for you. It appears in three places:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><b>Creating an account:</b> the Create account form, under the phone field.</li>
            <li><b>Checking out as a guest:</b> the checkout page, under the guest phone field.</li>
            <li><b>Booking a table:</b> the reservation form on a restaurant&apos;s page, under the phone field.</li>
          </ul>
          <p className="mt-2">If you leave the box unticked, we keep your number only so the restaurant or courier can reach you about that order, and we send no texts. Opting in is not required to order or book.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <OptInPreview title="Create account">
              <FakeField label="Name" value="Alex Rivera" />
              <FakeField label="Phone (for SMS updates)" value="(555) 010-0123" />
              <FakeOptIn />
              <div className="rounded-lg bg-brand-500 py-2 text-center text-sm font-semibold text-white">Create account</div>
            </OptInPreview>
            <OptInPreview title="Guest checkout">
              <FakeField label="Email" value="alex@example.com" />
              <FakeField label="Phone" value="(555) 010-0123" />
              <FakeOptIn />
              <div className="rounded-lg bg-brand-500 py-2 text-center text-sm font-semibold text-white">Place order</div>
            </OptInPreview>
          </div>
        </section>

        <section id="messages">
          <h2 className="text-lg font-semibold text-ink-900">What we send</h2>
          <p className="mt-2">Transactional messages only: order confirmations and status, pickup codes, delivery updates, reservation confirmations and reminders, waitlist alerts and account security alerts. Couriers who apply to deliver with Gutad also get texts about their application, delivery offers and active deliveries, and home chefs who opt in on their application get alerts about new orders and customer requests. We do not send marketing texts under this program.</p>
          <p className="mt-2 font-medium text-ink-900">Examples:</p>
          <ul className="mt-1 space-y-1">
            {SAMPLES.map((s) => <li key={s} className="rounded-lg bg-ink-50 px-3 py-2 font-mono text-xs text-ink-900">{s}</li>)}
          </ul>
        </section>

        <section id="frequency">
          <h2 className="text-lg font-semibold text-ink-900">How often</h2>
          <p className="mt-2">Message frequency varies with your activity, typically 2 to 5 messages per order or reservation.</p>
        </section>

        <section id="cost">
          <h2 className="text-lg font-semibold text-ink-900">Cost</h2>
          <p className="mt-2">Message and data rates may apply. Gutad does not charge for text messages.</p>
        </section>

        <section id="stop">
          <h2 className="text-lg font-semibold text-ink-900">How to stop</h2>
          <p className="mt-2">Reply <b>STOP</b> to any message. You will get one confirmation text and no more messages unless you reply <b>START</b>. You can also turn texts off under Account → Notifications.</p>
        </section>

        <section id="help">
          <h2 className="text-lg font-semibold text-ink-900">Help</h2>
          <p className="mt-2">Reply <b>HELP</b> to any message, or email <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Carriers are not liable for delayed or undelivered messages.</p>
        </section>

        <section id="privacy">
          <h2 className="text-lg font-semibold text-ink-900">Privacy</h2>
          <p className="mt-2">
            No mobile information will be shared with third parties or affiliates for marketing or promotional purposes. Text messaging opt-in data and consent are not shared with any third parties, except the service providers that deliver our messages. Read our <Link className="underline" href="/privacy#sms">Privacy Policy</Link> and <Link className="underline" href="/terms#sms">SMS terms</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
