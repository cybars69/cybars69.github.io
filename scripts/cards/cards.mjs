// Renders the project cards (1200×630) as sketch diagrams and writes them over the old images at the same
// paths, so URLs and og:image references keep working. Then run `npm run images` for the WebP/AVIF variants.
//   CHROME="/path/to/chromium" node scripts/cards/cards.mjs [slug… | og]    (og: the share image, from scripts/og/og-image.html)
// Needs any Chromium-based browser for rendering (the fonts are the site's own woff2 files).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '../..');
const fonts = path.join(root, 'public/fonts/geist');

// `flow` is the main path, `with` the supporting pieces; `hot` is the one box filled with marker.
const cards = [
  { file: 'bio-rad-internal-tools.png', kicker: '9 apps · 60 days · 6 business units', title: 'Internal tools at Bio-Rad', flow: ['Email + Excel', 'Workflow', 'Approval', 'Signed PDF'], hot: 'Workflow', with: ['Audit trail'] },
  { file: 'tender-authorisation-portal.png', kicker: 'Approvals · signed documents', title: 'Tender authorisation', flow: ['Request', 'Checks', 'Approvals', 'Signed letter'], hot: 'Approvals', with: ['Audit trail', 'Outcome tracking'] },
  { file: 'hardware-procurement-tracker.png', kicker: 'Procurement', title: 'Hardware procurement', flow: ['Request', 'Quotes', 'Compare', 'Order', 'Receipt'], hot: 'Compare', with: ['One shared status'] },
  { file: 'offline-lead-capture.png', kicker: 'Offline-first PWA', title: 'Event lead capture', flow: ['Booth iPad', 'Encrypt', 'IndexedDB', 'Sync', 'Export'], hot: 'Encrypt', with: ['Form builder'] },
  { file: 'booking-agent.png', kicker: 'Conversational AI', title: 'WhatsApp booking agent', flow: ['WhatsApp', 'Chatwoot', 'Classifier', 'Handler', 'Tools + DB'], hot: 'Classifier', with: ['Human handoff', 'Onboard from URL'] },
  { file: 'commerce-platform.png', kicker: 'Multi-tenant platform', title: 'White-label commerce', flow: ['Merchant', 'Control plane', 'Per-store Worker', 'Storefront'], hot: 'Per-store Worker', with: ['Signed entitlements', 'MCP for AI agents'] },
  { file: 'agency-site-geo.png', kicker: 'Search and answer engines', title: 'Agency site + GEO audit', flow: ['Astro site', 'GEO audit', 'Search Console', 'Action plan'], hot: 'GEO audit', with: ['llms.txt', 'Schema', 'Long-tail'] },
  { file: 'billing-tracker.png', kicker: 'Internal tool', title: 'Billing tracker', flow: ['Clients', 'Projects', 'Invoices', 'Ledger', 'Reports'], hot: 'Invoices', with: ['PDF', 'DOCX', 'XLSX', 'CSV'] },
  { file: 'ble-image-transfer.png', kicker: 'Web Bluetooth', title: 'BLE image transfer', flow: ['Browser', 'Web Bluetooth', 'BLE receiver', 'E-paper'], hot: 'Web Bluetooth', with: [] },
  { file: 'clinic-lead-pipeline.png', kicker: 'Agent-readable web', title: 'Clinic site + leads', flow: ['Ad click', 'Landing page', 'Lead sheet', 'Purchase event'], hot: 'Lead sheet', with: ['MCP server', 'OpenAPI', 'llms.txt'] },
  { file: 'concentration-prediction.png', kicker: 'Machine learning', title: 'Concentration prediction', flow: ['Data', 'ML model', 'FastAPI', 'Intranet'], hot: 'ML model', with: [] },
  { file: 'healthcare-logistics.png', kicker: 'Multi-portal platform', title: 'Healthcare logistics', flow: ['Clinic', 'Distributor', 'Rider', 'Patient app'], hot: 'Distributor', with: ['RBAC + tenant scope', 'Grafana · Loki · Prometheus'] },
  { file: 'hospitality-marketplace.png', kicker: 'Marketplace · payments', title: 'Hospitality marketplace', flow: ['Search', 'Quote', 'Pay', 'Booking', 'Payout'], hot: 'Booking', with: ['Merchant PWA', 'Inventory', 'iCal sync', 'Admin'] },
  { file: 'interview-practice.png', kicker: 'Streaming voice', title: 'Interview practice', flow: ['Mic', 'AudioWorklet', 'Socket.IO', 'STT + LLM', 'TTS reply'], hot: 'STT + LLM', with: [] },
  { file: 'lms-platform.png', kicker: 'Per-customer deploys', title: 'White-label LMS', flow: ['Learner', 'Portal', 'Worker + D1', 'Quiz engine'], hot: 'Quiz engine', with: ['Single session', 'Pathways', 'Certificates'] },
  { file: 'word2video.png', kicker: 'Python · ffmpeg', title: 'Word2Video', flow: ['PDF', 'Find word', 'Frames', 'ffmpeg', 'Video'], hot: 'Find word', with: [] },
  { file: 'work-order-board.png', kicker: 'Deliberately minimal', title: 'Work-order board', flow: ['Sales', 'Work order', 'Design + print', 'Delivery'], hot: 'Work order', with: ['Self pickup', 'Activity feed', 'R2 uploads'] },
  { file: 'agent-assist-contact-centers.png', kicker: 'Streaming voice · 10 s → <1 s', title: 'Agent-assist for contact centers', flow: ['Call audio', 'Stream', 'Lambda', 'Speech-to-text', 'Agent'], hot: 'Lambda', with: ['Salesforce', 'Amazon Connect', 'Talkdesk', 'NICE CXone'] },
  { file: 'airline-pricing-pipelines.png', kicker: 'Data pipelines · 10 GB → 800 MB', title: 'Airline pricing pipelines', flow: ['BigQuery', 'Generators', 'Lambda fan-out', 'Results'], hot: 'Generators', with: ['SQS DLQs', 'Redis config', 'DynamoDB backpressure'] },
  { file: 'construction-ledger.png', kicker: 'Double-entry · spec to prod in 4 days', title: 'Construction ledger', flow: ['Document', 'Post', 'Journal', 'Reports'], hot: 'Post', with: ['Balance trigger', 'Append-only', 'Frozen snapshots'] },
  { file: 'clinic-queue-platform.png', kicker: 'Durable Objects · built in 4 days', title: 'Clinic queue platform', flow: ['Reception + CRM', 'Clinic DO', 'Waiting-room TV', 'Room call'], hot: 'Clinic DO', with: ['Hibernating sockets', 'Silent printing', 'MCP designer'] },
  { file: 'members-video-platform.png', kicker: 'One Worker · encrypted HLS', title: 'Members video platform', flow: ['Upload', 'Queue', 'ffmpeg', 'Encrypted HLS'], hot: 'ffmpeg', with: ['Session-bound tokens', 'R2', 'Astro + Hono'] },
  {
    file: 'aeo-skills.jpg',
    kicker: 'Open-source agent skills',
    title: 'AEO score, 0–100',
    score: {
      command: '$ /aeo-audit https://example.com',
      formula: 'AEO = Extractability×0.35 + Questions×0.25 + Schema×0.20 + Evidence×0.20',
      rows: [['Answer extractability', 35], ['Question coverage', 25], ['Answer schema', 20], ['Evidence & freshness', 20]],
    },
  },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const arrow = '<svg class="arr" viewBox="0 0 34 20" aria-hidden="true"><path d="M2 11 C11 7 20 13 31 10" /><path d="M23 3 L32 10 L24 17" /></svg>';

function body(c) {
  if (c.score) {
    return `
      <div class="cmd">${esc(c.score.command)}</div>
      <div class="score">
        ${c.score.rows.map(([k, v], i) => `<div class="srow"><span>${esc(k)}</span><span class="pct">${v}%</span><span class="bar"><i style="width:${v * 2.6}%" class="${i === 0 ? 'hot' : ''}"></i></span></div>`).join('')}
      </div>
      <div class="formula">${esc(c.score.formula)}</div>`;
  }
  const node = (n, cls = '') => `<span class="node ${cls} ${n === c.hot ? 'hot' : ''}">${esc(n)}</span>`;
  return `<div class="diagram">
    <div class="flow">${c.flow.map((n) => node(n)).join(arrow)}</div>
    ${c.with.length ? `<div class="with">${c.with.map((n) => node(n, 'aux')).join('')}</div>` : ''}
  </div>`;
}

const html = (c) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Geist'; src: url('file://${fonts}/geist-latin-wght-normal.woff2'); font-weight: 100 900; }
@font-face { font-family: 'Geist Mono'; src: url('file://${fonts}/geist-mono-latin-wght-normal.woff2'); font-weight: 100 900; }
/* the light values in src/styles/tokens.css */
:root { --paper: #F6F3EA; --paper-2: #EDE8DA; --ink: #1B1A17; --ink-2: #55524A; --marker: #F5D547; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; background: var(--paper); color: var(--ink); overflow: hidden; font-family: 'Geist', sans-serif; }
.card { position: absolute; inset: 60px; display: flex; flex-direction: column; }
.kicker { font: 500 19px 'Geist Mono', monospace; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ink-2); }
h1 { font-size: 64px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.05; margin-top: 14px; }
.flow, .with { display: flex; align-items: center; flex-wrap: nowrap; }
.diagram { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 36px; padding-top: 20px; }
.flow { gap: 10px; }
.with { gap: 14px; }
.node { font: 500 25px 'Geist Mono', monospace; letter-spacing: -0.02em; border: 3px solid var(--ink); border-radius: 14px; padding: 26px 20px; white-space: nowrap; }
.node.hot { background: var(--marker); font-weight: 600; }
.node.aux { font-size: 20px; padding: 14px 16px; border: 2.5px dashed var(--ink-2); border-radius: 12px; color: var(--ink-2); }
.arr { width: 36px; height: 22px; flex: none; fill: none; stroke: var(--ink); stroke-width: 2.75; stroke-linecap: round; stroke-linejoin: round; }
.cmd { font: 500 22px 'Geist Mono', monospace; color: var(--ink-2); margin-top: 34px; }
.score { margin-top: 26px; display: grid; gap: 18px; }
.srow { display: grid; grid-template-columns: 340px 80px 1fr; align-items: center; font-size: 26px; font-weight: 500; }
.pct { font: 600 24px 'Geist Mono', monospace; text-align: right; padding-right: 22px; }
.bar { height: 24px; }
.bar i { display: block; height: 100%; border: 2.5px solid var(--ink); border-radius: 7px; }
.bar i.hot { background: var(--marker); }
.formula { font: 500 18px 'Geist Mono', monospace; letter-spacing: -0.02em; color: var(--ink-2); margin-top: auto; }
</style></head><body><div class="card"><div class="kicker">${esc(c.kicker)}</div><h1>${esc(c.title)}</h1>${body(c)}</div></body></html>`;

// --- minimal Chrome DevTools Protocol driver ------------------------------------------------------------------
const CHROME = process.env.CHROME ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Chromium.app/Contents/MacOS/Chromium'].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('Set CHROME to a Chromium-based browser binary');
const port = 9400 + Math.floor(Math.random() * 400);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cards-'));
const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}/profile`, '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 100 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(100); }
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });

const shoot = async (url) => {
  await send('Page.navigate', { url });
  await sleep(300);
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
  return sharp(Buffer.from(shot.result.data, 'base64'));
};

const only = process.argv.slice(2);
if (!only.length || only.includes('og')) {
  await (await shoot(`file://${path.join(root, 'scripts/og/og-image.html')}`)).png({ compressionLevel: 9 }).toFile(path.join(root, 'public/images/og/arsalan.png'));
  console.log('wrote public/images/og/arsalan.png');
}
for (const c of cards.filter((c) => !only.length || only.some((o) => c.file.startsWith(o)))) {
  const file = path.join(tmp, c.file.replace(/\.\w+$/, '.html'));
  fs.writeFileSync(file, html(c));
  const img = await shoot(`file://${file}`);
  // fail loudly if a flow is wider than the card
  const over = (await send('Runtime.evaluate', { expression: '[...document.querySelectorAll(".flow,.with")].some(e => e.scrollWidth > e.clientWidth + 1)', returnByValue: true })).result.result.value;
  if (over) console.warn(`! ${c.file}: flow overflows the card`);
  const out = path.join(root, 'public/images/projects', c.file);
  if (c.file.endsWith('.jpg')) await img.jpeg({ quality: 90 }).toFile(out);
  else await img.png({ compressionLevel: 9 }).toFile(out);
  console.log('wrote', path.relative(root, out));
}
ws.close();
const closed = new Promise((r) => proc.once('exit', r));
proc.kill();
await closed;
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(0);
