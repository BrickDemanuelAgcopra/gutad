import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { loadConfig } from '../../config/config';
import { blocksFromText, renderEmailHtml } from './email-layout';
import type { Rendered } from './templates';

const TIMEOUT_MS = 15_000;

/** Full branded HTML for an email: the template's designed blocks, or its text in the same layout. */
export function emailHtml(r: Rendered): string {
  const cfg = loadConfig();
  return renderEmailHtml(r.email || blocksFromText(r.subject, r.text), { webUrl: cfg.PUBLIC_WEB_URL, supportEmail: cfg.EMAIL_REPLY_TO || 'support@gutad.io', subject: r.subject });
}

/** The recipient replied STOP, so the provider refuses the message (Twilio 21610, Telnyx 40300). Never retried. */
export class SmsOptedOutError extends Error {}

/** Telnyx: "Blocked due to STOP message". */
export const TELNYX_OPTED_OUT_CODE = '40300';

/** Carriers require the sender to be identified in every message (A2P 10DLC). */
export function smsBody(text: string): string {
  return /^gutad\b/i.test(text) ? text : `Gutad: ${text}`;
}

/** Twilio wants E.164. Drops punctuation; a number without a country code is read as US/Canada (+1) when it is a valid one. */
export function toE164(phone: string): string {
  const p = phone.trim().replace(/[\s\-().]/g, '');
  if (p.startsWith('+')) return p;
  if (p.startsWith('00')) return `+${p.slice(2)}`;
  const us = /^1?([2-9]\d{2}[2-9]\d{6})$/.exec(p);
  return us ? `+1${us[1]}` : p;
}

/**
 * Channel senders. "log" providers write to the application log so pilots run without external accounts.
 * - Email: Brevo transactional API (EMAIL_PROVIDER=brevo), or an HTTP relay at SMTP_URL that accepts {from,to,subject,text}.
 * - SMS: Twilio REST (sender number or Messaging Service) or Telnyx Messaging v2 (number or messaging profile).
 * - Push: Expo.
 * A thrown error marks the notification FAILED; failed rows are retried for a day.
 */

/** Expo push delivery hints: Android channel, sound file bundled in the app, delivery priority. */
export interface PushOptions { channelId?: string; sound?: string; priority?: 'default' | 'normal' | 'high' }

@Injectable()
export class Senders {
  private readonly log = new Logger('Notify');
  private smtp?: { key: string; t: Transporter };

  private brevoSmtp(cfg: ReturnType<typeof loadConfig>): Transporter {
    const key = `${cfg.BREVO_SMTP_HOST}:${cfg.BREVO_SMTP_PORT}:${cfg.BREVO_SMTP_LOGIN}:${cfg.BREVO_API_KEY}`;
    if (this.smtp?.key !== key) {
      this.smtp = {
        key,
        t: createTransport({
          host: cfg.BREVO_SMTP_HOST, port: cfg.BREVO_SMTP_PORT, secure: cfg.BREVO_SMTP_PORT === 465, requireTLS: cfg.BREVO_SMTP_PORT !== 465,
          auth: { user: cfg.BREVO_SMTP_LOGIN, pass: cfg.BREVO_API_KEY },
          pool: true, maxConnections: 3, connectionTimeout: TIMEOUT_MS, greetingTimeout: TIMEOUT_MS, socketTimeout: TIMEOUT_MS,
        }),
      };
    }
    return this.smtp.t;
  }

  async email(to: string, r: Rendered): Promise<{ provider: string; id?: string }> {
    const cfg = loadConfig();
    if (cfg.EMAIL_PROVIDER === 'brevo') {
      if (!cfg.BREVO_API_KEY) throw new Error('EMAIL_PROVIDER=brevo but BREVO_API_KEY is empty');
      // An SMTP key (xsmtpsib-…) only works on Brevo's SMTP relay; an API key (xkeysib-…) uses the HTTP API.
      if (cfg.BREVO_API_KEY.startsWith('xsmtpsib-')) {
        if (!cfg.BREVO_SMTP_LOGIN) throw new Error('BREVO_API_KEY is a Brevo SMTP key: set BREVO_SMTP_LOGIN (Brevo > SMTP & API > SMTP, e.g. 9a1b2c001@smtp-brevo.com)');
        const info = await this.brevoSmtp(cfg).sendMail({
          from: { name: cfg.EMAIL_FROM_NAME, address: cfg.EMAIL_FROM },
          to,
          ...(cfg.EMAIL_REPLY_TO ? { replyTo: cfg.EMAIL_REPLY_TO } : {}),
          subject: r.subject,
          text: r.text,
          html: emailHtml(r),
        });
        return { provider: 'brevo-smtp', id: info.messageId };
      }
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': cfg.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: cfg.EMAIL_FROM, name: cfg.EMAIL_FROM_NAME },
          to: [{ email: to }],
          ...(cfg.EMAIL_REPLY_TO ? { replyTo: { email: cfg.EMAIL_REPLY_TO } } : {}),
          subject: r.subject,
          textContent: r.text,
          htmlContent: emailHtml(r),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j = (await res.json().catch(() => ({}))) as { messageId?: string };
      return { provider: 'brevo', id: j.messageId };
    }
    if (cfg.EMAIL_PROVIDER === 'smtp' && cfg.SMTP_URL.startsWith('http')) {
      const res = await fetch(cfg.SMTP_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: cfg.EMAIL_FROM, to, subject: r.subject, text: r.text, html: emailHtml(r) }), signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`email relay ${res.status}`);
      return { provider: 'smtp' };
    }
    this.log.log(`[email → ${to}] ${r.subject} :: ${r.text}`);
    return { provider: 'log' };
  }

  async sms(to: string, r: Rendered): Promise<{ provider: string; id?: string }> {
    const cfg = loadConfig();
    if (cfg.SMS_PROVIDER === 'twilio') {
      if (!cfg.TWILIO_ACCOUNT_SID || !cfg.TWILIO_AUTH_TOKEN) throw new Error('SMS_PROVIDER=twilio but TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN is empty');
      if (!cfg.TWILIO_MESSAGING_SERVICE_SID && !cfg.TWILIO_FROM) throw new Error('Set TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID');
      const params = new URLSearchParams({ To: toE164(to), Body: smsBody(r.sms) });
      if (cfg.TWILIO_MESSAGING_SERVICE_SID) params.set('MessagingServiceSid', cfg.TWILIO_MESSAGING_SERVICE_SID);
      else params.set('From', cfg.TWILIO_FROM);
      // Twilio must be able to reach the callback, so only a public https API asks for delivery reports.
      const api = cfg.PUBLIC_API_URL.replace(/\/+$/, '');
      if (api.startsWith('https://')) params.set('StatusCallback', `${api}/webhooks/twilio/status`);
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${Buffer.from(`${cfg.TWILIO_ACCOUNT_SID}:${cfg.TWILIO_AUTH_TOKEN}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        const text = await res.text();
        let code: unknown;
        try { code = (JSON.parse(text) as { code?: number }).code; } catch { /* not JSON */ }
        if (code === 21610) throw new SmsOptedOutError('Recipient opted out of texts (replied STOP)');
        throw new Error(`twilio ${res.status}: ${text.slice(0, 300)}`);
      }
      const j = (await res.json().catch(() => ({}))) as { sid?: string };
      return { provider: 'twilio', id: j.sid };
    }
    if (cfg.SMS_PROVIDER === 'telnyx') return this.telnyxSms(cfg, to, r);
    this.log.log(`[sms → ${to}] ${r.sms}`);
    return { provider: 'log' };
  }

  /** Telnyx Messaging API v2. Delivery reports come back to /webhooks/telnyx (see sms-optout.ts). */
  private async telnyxSms(cfg: ReturnType<typeof loadConfig>, to: string, r: Rendered): Promise<{ provider: string; id?: string }> {
    if (!cfg.TELNYX_API_KEY) throw new Error('SMS_PROVIDER=telnyx but TELNYX_API_KEY is empty');
    if (!cfg.TELNYX_FROM && !cfg.TELNYX_MESSAGING_PROFILE_ID) throw new Error('Set TELNYX_FROM or TELNYX_MESSAGING_PROFILE_ID');
    const body: Record<string, string> = { to: toE164(to), text: smsBody(r.sms) };
    if (cfg.TELNYX_FROM) body.from = toE164(cfg.TELNYX_FROM);
    if (cfg.TELNYX_MESSAGING_PROFILE_ID) body.messaging_profile_id = cfg.TELNYX_MESSAGING_PROFILE_ID;
    // Telnyx must be able to reach the callback, so only a public https API asks for delivery reports.
    const api = cfg.PUBLIC_API_URL.replace(/\/+$/, '');
    if (api.startsWith('https://')) body.webhook_url = `${api}/webhooks/telnyx`;
    const res = await fetch('https://api.telnyx.com/v2/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.TELNYX_API_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text();
      let codes: string[] = [];
      try { codes = ((JSON.parse(text) as { errors?: { code?: string | number }[] }).errors || []).map((e) => String(e.code)); } catch { /* not JSON */ }
      if (codes.includes(TELNYX_OPTED_OUT_CODE)) throw new SmsOptedOutError('Recipient opted out of texts (replied STOP)');
      throw new Error(`telnyx ${res.status}: ${text.slice(0, 300)}`);
    }
    const j = (await res.json().catch(() => ({}))) as { data?: { id?: string } };
    return { provider: 'telnyx', id: j.data?.id };
  }

  async push(token: string, r: Rendered, data: Record<string, unknown>, opts?: PushOptions): Promise<void> {
    const cfg = loadConfig();
    if (token.startsWith('ExponentPushToken')) {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cfg.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${cfg.EXPO_ACCESS_TOKEN}` } : {}) },
        body: JSON.stringify({ to: token, title: r.subject, body: r.sms, data, ...(opts?.sound ? { sound: opts.sound } : {}), ...(opts?.channelId ? { channelId: opts.channelId } : {}), ...(opts?.priority ? { priority: opts.priority } : {}) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`expo push ${res.status}`);
      return;
    }
    this.log.log(`[push → ${token}] ${r.subject}`);
  }
}
