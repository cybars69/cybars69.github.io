// POST /api/contact, JSON { name, email, phone?, message, company? } -> two emails via the Resend API:
// the request to MAIL_TO, and a receipt to the sender. Both are drawn in worker/emails.ts.
// `company` is a honeypot: visitors never see it, so a filled-in value is dropped silently.
// The form is served from this Worker's own origin, so there is no CORS: anything cross-origin is refused.

import type { Env } from './index';
import { confirmationEmail, ownerEmail, type Request as ContactRequest } from './emails';
import { site } from '../src/data/site';

type Form = { name?: string; email?: string; phone?: string; message?: string; company?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const reply = (status: number, body: object) => Response.json(body, { status });

export async function contact(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'method not allowed' });
  if (req.headers.get('Origin') !== new URL(req.url).origin) return reply(403, { error: 'origin not allowed' });

  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (env.LIMITER && !(await env.LIMITER.limit({ key: ip })).success) return reply(429, { error: 'too many requests' });

  let form: Form;
  try {
    form = await req.json();
  } catch {
    return reply(400, { error: 'invalid json' });
  }
  if (form.company) return reply(200, { ok: true });

  const name = (form.name ?? '').trim().slice(0, 200);
  const email = (form.email ?? '').trim().slice(0, 320);
  const phone = (form.phone ?? '').trim().slice(0, 40);
  const message = (form.message ?? '').trim().slice(0, 5000);
  if (!name || !message || !EMAIL.test(email)) return reply(422, { error: 'name, a valid email and details are required' });

  const r: ContactRequest = { ref: reference(), received: new Date(), name, email, phone, message };
  const send = (body: object) =>
    fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, ...body }),
    });

  // the owner's copy decides success; the receipt is a courtesy, so its failure is only logged
  const owner = await send({ to: [env.MAIL_TO], reply_to: email, ...ownerEmail(r) });
  if (!owner.ok) {
    console.error('resend failed (owner)', owner.status, await owner.text());
    return reply(502, { error: 'could not send' });
  }
  const receipt = await send({ to: [email], reply_to: site.email, ...confirmationEmail(r) });
  if (!receipt.ok) console.error('resend failed (receipt)', receipt.status, await receipt.text());

  return reply(200, { ok: true, ref: r.ref });
}

// RQ-261101-7F3A: date for sorting, four hex digits to tell same-day requests apart
function reference(): string {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const n = crypto.getRandomValues(new Uint16Array(1))[0];
  return `RQ-${d}-${n.toString(16).toUpperCase().padStart(4, '0')}`;
}
