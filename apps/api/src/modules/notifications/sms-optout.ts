import { Controller, ForbiddenException, Header, HttpCode, Inject, Injectable, Logger, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { createHmac, createPublicKey, timingSafeEqual, verify as verifySignature } from 'node:crypto';
import type { Request } from 'express';
import { eq } from 'drizzle-orm';
import { Public } from '../../common/auth';
import { loadConfig } from '../../config/config';
import { DB, Db } from '../../db/db.module';
import { smsOptOuts } from '../../db/schema';
import { TELNYX_OPTED_OUT_CODE, toE164 } from './senders';

const STOP_WORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT']);
// YES is left out: people answer other questions with it, and it must not undo a STOP.
const START_WORDS = new Set(['START', 'UNSTOP']);

/** What an inbound text means for consent. Twilio's Advanced Opt-Out sets OptOutType; otherwise the whole body must be the keyword. */
export function optOutAction(body: string, optOutType?: string | null): 'STOP' | 'START' | null {
  if (optOutType === 'STOP' || optOutType === 'START') return optOutType;
  if (optOutType === 'HELP') return null;
  const word = body.trim().toUpperCase();
  return STOP_WORDS.has(word) ? 'STOP' : START_WORDS.has(word) ? 'START' : null;
}

/** X-Twilio-Signature: base64 HMAC-SHA1 (auth token) over the URL followed by every name+value pair, sorted by name. */
export function twilioSignature(authToken: string, url: string, params: URLSearchParams): string {
  const names = [...new Set(params.keys())].sort();
  const data = names.map((k) => [...new Set(params.getAll(k))].sort().map((v) => k + v).join('')).join('');
  return createHmac('sha1', authToken).update(url + data, 'utf8').digest('base64');
}

export function validTwilioSignature(authToken: string, url: string, params: URLSearchParams, given?: string): boolean {
  if (!authToken || !given) return false;
  const a = Buffer.from(twilioSignature(authToken, url, params));
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Replayed Telnyx webhooks older than this are refused. */
const TELNYX_TOLERANCE_S = 300;
// DER SubjectPublicKeyInfo prefix for a raw 32-byte Ed25519 key.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Telnyx signs `${telnyx-timestamp}|${raw body}` with Ed25519; telnyx-signature-ed25519 is the base64 signature
 * and the portal's Public Key is the base64 raw key.
 */
export function validTelnyxSignature(publicKeyB64: string, rawBody: Buffer, signatureB64?: string, timestamp?: string, nowS = Date.now() / 1000): boolean {
  if (!publicKeyB64 || !signatureB64 || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowS - ts) > TELNYX_TOLERANCE_S) return false;
  try {
    const raw = Buffer.from(publicKeyB64.trim(), 'base64');
    if (raw.length !== 32) return false;
    const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
    const message = Buffer.concat([Buffer.from(`${timestamp}|`, 'utf8'), rawBody]);
    return verifySignature(null, message, key, Buffer.from(signatureB64, 'base64'));
  } catch {
    return false;
  }
}

interface TelnyxEvent {
  data?: {
    event_type?: string;
    payload?: {
      id?: string;
      text?: string;
      from?: { phone_number?: string };
      to?: { phone_number?: string; status?: string }[];
      errors?: { code?: string | number; title?: string }[];
    };
  };
}

/** Numbers that replied STOP. Keyed by number, not user: guests, couriers and store fallback phones get texts too. */
@Injectable()
export class SmsOptOutService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async isOptedOut(phone: string): Promise<boolean> {
    const [r] = await this.db.select({ phone: smsOptOuts.phone }).from(smsOptOuts).where(eq(smsOptOuts.phone, toE164(phone))).limit(1);
    return !!r;
  }

  async add(phone: string, source: 'REPLY' | 'CARRIER_BLOCK') {
    await this.db.insert(smsOptOuts).values({ phone: toE164(phone), source }).onConflictDoNothing();
  }

  async remove(phone: string) {
    await this.db.delete(smsOptOuts).where(eq(smsOptOuts.phone, toE164(phone)));
  }
}

/** Public, authenticated by Twilio's signature. PUBLIC_API_URL must match the URL configured in Twilio exactly. */
@ApiExcludeController()
@SkipThrottle()
@Controller('webhooks/twilio')
export class TwilioWebhookController {
  private readonly log = new Logger('Twilio');

  constructor(private readonly optOuts: SmsOptOutService) {}

  /** Inbound texts. Twilio sends the STOP/START/HELP confirmations itself, so the reply is empty TwiML. */
  @Public() @Post('sms') @HttpCode(200) @Header('Content-Type', 'text/xml')
  async inbound(@Req() req: Request & { rawBody?: Buffer }) {
    const p = this.verify(req, '/webhooks/twilio/sms');
    const from = p.get('From') || '';
    const action = optOutAction(p.get('Body') || '', p.get('OptOutType'));
    if (from && action === 'STOP') await this.optOuts.add(from, 'REPLY');
    if (from && action === 'START') await this.optOuts.remove(from);
    return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
  }

  /** Delivery status. 21610 (recipient opted out) can arrive here instead of in the send response. */
  @Public() @Post('status') @HttpCode(204)
  async status(@Req() req: Request & { rawBody?: Buffer }) {
    const p = this.verify(req, '/webhooks/twilio/status');
    const code = p.get('ErrorCode');
    const to = p.get('To');
    if (code === '21610' && to) await this.optOuts.add(to, 'CARRIER_BLOCK');
    else if (code) this.log.warn(`message ${p.get('MessageSid')} ${p.get('MessageStatus')}: error ${code}`);
  }

  private verify(req: Request & { rawBody?: Buffer }, path: string): URLSearchParams {
    const cfg = loadConfig();
    const params = new URLSearchParams((req.rawBody || Buffer.alloc(0)).toString('utf8'));
    const url = `${cfg.PUBLIC_API_URL.replace(/\/+$/, '')}${path}`;
    if (!validTwilioSignature(cfg.TWILIO_AUTH_TOKEN, url, params, req.header('x-twilio-signature'))) throw new ForbiddenException({ code: 'BAD_SIGNATURE', message: 'Invalid signature' });
    return params;
  }
}

/**
 * Public, authenticated by Telnyx's Ed25519 signature. One URL takes both inbound texts (set it as the messaging
 * profile's webhook) and delivery reports (sent per message by Senders).
 */
@ApiExcludeController()
@SkipThrottle()
@Controller('webhooks/telnyx')
export class TelnyxWebhookController {
  private readonly log = new Logger('Telnyx');

  constructor(private readonly optOuts: SmsOptOutService) {}

  @Public() @Post() @HttpCode(204)
  async event(@Req() req: Request & { rawBody?: Buffer }) {
    const raw = req.rawBody || Buffer.alloc(0);
    if (!validTelnyxSignature(loadConfig().TELNYX_PUBLIC_KEY, raw, req.header('telnyx-signature-ed25519'), req.header('telnyx-timestamp'))) {
      throw new ForbiddenException({ code: 'BAD_SIGNATURE', message: 'Invalid signature' });
    }
    let ev: TelnyxEvent;
    try { ev = JSON.parse(raw.toString('utf8')) as TelnyxEvent; } catch { return; }
    const type = ev.data?.event_type;
    const p = ev.data?.payload;
    if (!p) return;
    if (type === 'message.received') {
      // Telnyx answers STOP/START/HELP itself; this keeps our own list in step so we stop queueing texts.
      const from = p.from?.phone_number;
      const action = optOutAction(p.text || '');
      if (from && action === 'STOP') await this.optOuts.add(from, 'REPLY');
      if (from && action === 'START') await this.optOuts.remove(from);
      return;
    }
    if (type === 'message.finalized' || type === 'message.sent') {
      const codes = (p.errors || []).map((e) => String(e.code));
      if (!codes.length) return;
      const to = p.to?.[0]?.phone_number;
      if (codes.includes(TELNYX_OPTED_OUT_CODE) && to) await this.optOuts.add(to, 'CARRIER_BLOCK');
      else this.log.warn(`message ${p.id} ${p.to?.[0]?.status ?? type}: error ${codes.join(',')}`);
    }
  }
}
