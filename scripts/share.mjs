// npm run share: builds the site, runs the Worker locally (assets + /api) and exposes it on a temporary
// https://*.trycloudflare.com URL through a Cloudflare quick tunnel. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { bin, install } from 'cloudflared';

const PORT = Number(process.env.PORT ?? 8790);
const local = `http://localhost:${PORT}`;

if (!existsSync(bin)) await install(bin);

// wrangler.jsonc's build.command runs `npm run build` before serving
const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT)], { stdio: 'inherit' });
let tunnel;

const stop = (code = 0) => {
  tunnel?.kill();
  dev.kill();
  process.exit(code);
};
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
dev.on('exit', (code) => stop(code ?? 1));

// wait for the local Worker before opening the tunnel
for (let i = 0; ; i++) {
  try {
    await fetch(local);
    break;
  } catch {
    if (i > 240) {
      console.error(`wrangler dev did not start on ${local}`);
      stop(1);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

tunnel = spawn(bin, ['tunnel', '--no-autoupdate', '--url', local], { stdio: ['ignore', 'pipe', 'pipe'] });
let shown = false;
const watch = (chunk) => {
  const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(chunk.toString())?.[0];
  if (url && !shown) {
    shown = true;
    console.log(`\n  Public preview: ${url}\n  (local: ${local}; Ctrl+C to stop)\n`);
  }
};
tunnel.stdout.on('data', watch);
tunnel.stderr.on('data', watch);
tunnel.on('exit', (code) => stop(code ?? 1));
