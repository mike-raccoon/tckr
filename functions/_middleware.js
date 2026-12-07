// Host routing and headers for all requests (static + API).
//  - admin.tckr.trade → admin app (/admin/), app pages redirect to the main site
//  - dev hosts (dev.tckr.trade, *.pages.dev, localhost) → noindex, robots disallow
//  - source folders are never served
import { hostKind } from '../server/lib.js';

const PRIVATE = /^\/(server|migrations|functions|docs|tests?)\/|^\/wrangler\.toml$|^\/package(-lock)?\.json$/;
const ADMIN_OK = /^\/(api\/|admin\/|fonts\/|vendor\/|favicon|logo|apple-touch-icon|icon-|translations\.js|auth\.html)/;

export async function onRequest(ctx) {
  const url = new URL(ctx.request.url), k = hostKind(url.host), p = url.pathname;
  if (PRIVATE.test(p)) return new Response('Not found', { status: 404 });

  if (k.admin) {
    if (p === '/' || p === '/index.html') return withHeaders(await ctx.env.ASSETS.fetch(new Request(new URL('/admin/', url), ctx.request)), k, true);
    if (p === '/robots.txt') return robots();
    if (!ADMIN_OK.test(p)) return Response.redirect(new URL('/', url), 302);
  } else if (!k.dev && p.startsWith('/admin')) {
    // production admin lives on its own host
    return Response.redirect('https://admin.' + url.host.replace(/^www\./, '') + '/', 302);
  }
  if (k.dev && p === '/robots.txt') return robots();

  const res = await ctx.next();
  return withHeaders(res, k, k.admin || p.startsWith('/admin'));
}

function robots() { return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } }); }

function withHeaders(res, k, admin) {
  const r = new Response(res.body, res);
  r.headers.set('X-Content-Type-Options', 'nosniff');
  if (!r.headers.has('Referrer-Policy')) r.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (k.dev || admin) r.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (admin) { r.headers.set('X-Frame-Options', 'DENY'); r.headers.set('Cache-Control', 'no-store'); }
  r.headers.set('X-TCKR-Env', k.dev ? 'dev' : 'prod');
  return r;
}
