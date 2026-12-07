// The contact form's two emails, drawn like the site: ink on paper, Geist where it's installed, plain headings.
// Table layout and inline styles, because mail clients ignore most CSS; the <style> block only adds dark mode and
// the phone width where clients support it. Colours and type mirror src/styles/tokens.css. Keep the two in step.

import { site } from '../src/data/site';

const HOST = new URL(site.url).host;

const C = { paper: '#F6F3EA', paper2: '#EDE8DA', ink: '#1B1A17', ink2: '#55524A', line: '#D9D3C3' };
const SANS = "Geist, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";

export type Request = { ref: string; received: Date; name: string; email: string; phone: string; message: string };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// "2026-11-01 14:05 UTC"
const stamp = (d: Date) => `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const link = (href: string, text: string) =>
  `<a href="${esc(href)}" style="color:${C.ink};text-decoration:underline;text-underline-offset:3px" class="ink">${text}</a>`;

const para = (html: string) =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink}" class="ink">${html}</p>`;

function rows(items: [string, string][]): string {
  const body = items
    .map(
      ([k, v]) => `<tr>
  <td class="row ink2" style="padding:10px 16px 10px 0;border-top:1px solid ${C.line};vertical-align:top;width:96px;font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink2}">${k}</td>
  <td class="row ink" style="padding:10px 0;border-top:1px solid ${C.line};vertical-align:top;font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink};word-break:break-word">${v}</td>
</tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0 24px">${body}</table>`;
}

const panel = (title: string, html: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 24px"><tr>
  <td class="panel" style="background:${C.paper2};border-radius:14px;padding:20px 24px">
    <h2 style="margin:0 0 8px;font-family:${SANS};font-size:16px;line-height:1.3;font-weight:600;color:${C.ink}" class="ink">${title}</h2>
    <div style="font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink};white-space:pre-wrap;word-break:break-word" class="ink">${html}</div>
  </td></tr></table>`;

const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 24px"><tr>
  <td class="btn" style="background:${C.ink};border-radius:10px"><a href="${esc(href)}" style="display:inline-block;padding:14px 22px;font-family:${SANS};font-size:16px;font-weight:600;color:${C.paper};text-decoration:none" class="btn-text">${text}</a></td>
</tr></table>`;

function page(opts: { preheader: string; title: string; body: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${opts.title}</title>
<style>
  @media (max-width: 600px) { .page { padding: 24px 20px 32px !important; } }
  @media (prefers-color-scheme: dark) {
    body, .bg { background: #141310 !important; }
    .ink { color: #EFEBE0 !important; }
    .ink2 { color: #B5B0A2 !important; }
    .row { border-color: #3A372F !important; }
    .rule { border-color: #EFEBE0 !important; }
    .panel { background: #211F1A !important; }
    .btn { background: #EFEBE0 !important; }
    .btn-text { color: #141310 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper}" class="bg">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:${C.paper}" class="bg"><tr><td align="center" style="padding:0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:600px"><tr><td class="page" style="padding:40px 32px">

  <p style="margin:0 0 32px"><a href="${site.url}/" style="font-family:${MONO};font-size:20px;font-weight:500;color:${C.ink};text-decoration:none" class="ink">arsalan</a></p>
  <h1 style="margin:0 0 16px;font-family:${SANS};font-size:30px;line-height:1.15;letter-spacing:-0.03em;font-weight:700;color:${C.ink}" class="ink">${opts.title}</h1>
  ${opts.body}
  <p style="margin:32px 0 0;padding:16px 0 0;border-top:1.5px solid ${C.ink};font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink2}" class="ink2 rule">${esc(site.name)} · ${link(site.url + '/', HOST)} · ${link('mailto:' + site.email, site.email)}</p>

</td></tr></table>
</td></tr></table>
</body>
</html>`;
}

const requestRows = (r: Request): [string, string][] => [
  ['Name', esc(r.name)],
  ['Email', link('mailto:' + r.email, esc(r.email))],
  ...(r.phone ? ([['Phone', link('tel:' + r.phone.replace(/[^\d+]/g, ''), esc(r.phone))]] as [string, string][]) : []),
  ['Received', esc(stamp(r.received))],
  ['Reference', r.ref],
];

// To the site owner: the whole message, with reply-to set to the sender.
export function ownerEmail(r: Request) {
  const subject = `Message from ${r.name} (${r.ref})`;
  const html = page({
    preheader: r.message.slice(0, 140),
    title: `Message from ${esc(r.name)}`,
    body: `${panel('Message', esc(r.message))}
${button(`mailto:${r.email}?subject=${encodeURIComponent(`Re: your message (${r.ref})`)}`, `Reply to ${esc(r.name)}`)}
${rows(requestRows(r))}`,
  });
  const text = [
    `Message from ${r.name}`,
    '',
    r.message,
    '',
    `Name:      ${r.name}`,
    `Email:     ${r.email}`,
    ...(r.phone ? [`Phone:     ${r.phone}`] : []),
    `Received:  ${stamp(r.received)}`,
    `Reference: ${r.ref}`,
    '',
    'Reply to this email to answer them directly.',
  ].join('\n');
  return { subject, html, text };
}

// To the person who filled in the form. It repeats nothing they typed except a short first name, so the form
// can't be used to send someone else an email with arbitrary content in it.
export function confirmationEmail(r: Request) {
  const first = r.name.split(/\s+/)[0].slice(0, 40);
  const subject = `Got your message (${r.ref})`;
  const html = page({
    preheader: `Your message reached ${site.name}. Reference ${r.ref}.`,
    title: `Got it, ${esc(first)}.`,
    body: `${para(`Your message reached me. I’ll reply from ${link('mailto:' + site.email, site.email)}.`)}
${para('To add anything, reply to this email. It comes straight to me.')}
${rows([
  ['Reference', r.ref],
  ['Received', esc(stamp(r.received))],
])}
${panel('Didn’t send this?', `Someone entered your address on the contact form at ${esc(HOST)}. You can ignore this email; nothing else will be sent.`)}`,
  });
  const text = [
    `Got it, ${first}.`,
    '',
    `Your message reached me. I’ll reply from ${site.email}.`,
    'To add anything, reply to this email. It comes straight to me.',
    '',
    `Reference: ${r.ref}`,
    `Received:  ${stamp(r.received)}`,
    '',
    `Didn’t send this? Someone entered your address on the contact form at ${HOST}. You can ignore this email; nothing else will be sent.`,
    '',
    site.name,
    `${site.url}/`,
  ].join('\n');
  return { subject, html, text };
}
