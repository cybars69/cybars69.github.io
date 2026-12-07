// The site's one Worker. The Astro build in dist/ is served as static assets straight from the CDN:
// wrangler.jsonc routes only /api/* through this code, so pages never run it.

import { contact } from './contact';

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  RESEND_API_KEY: string;
  MAIL_FROM: string;
  MAIL_TO: string;
  LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
}

const routes: Record<string, (req: Request, env: Env) => Promise<Response>> = {
  '/api/contact': contact,
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    const route = routes[pathname.replace(/\/+$/, '')];
    if (route) return route(req, env);
    if (pathname.startsWith('/api/')) return Response.json({ error: 'not found' }, { status: 404 });
    // only reached if run_worker_first is widened later
    return env.ASSETS.fetch(req);
  },
};
