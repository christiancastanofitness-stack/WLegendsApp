/* W Legends server, on Cloudflare Workers. Files in public/ are served as the site.
   Anything under /api/ comes here: uploads, video streaming and the shared exercise library, stored in R2 (MEDIA). */
import * as health from './api/health.js';
import * as auth from './api/auth.js';
import * as library from './api/library.js';
import * as upload from './api/upload.js';
import * as media from './api/media.js';
import * as acct from './api/accounts.js';
import * as data from './api/data.js';
import * as ai from './api/ai.js';
import * as connect from './api/connect.js';
import * as plan from './api/plan.js';
import * as bambam from './api/bambam.js';
import * as call from './api/call.js';
import * as review from './api/review.js';
import { mcp } from './mcp.js';
const ROUTES = { '/api/health': health, '/api/auth': auth, '/api/library': library, '/api/upload': upload,
  '/api/signup': { onRequestPost: acct.signup }, '/api/login': { onRequestPost: acct.login }, '/api/logout': { onRequestPost: acct.logout },
  '/api/me': { onRequestGet: acct.whoami }, '/api/check-email': { onRequestPost: acct.checkEmail },
  '/api/state': { onRequestGet: data.state }, '/api/shared': { onRequestPut: data.putShared },
  '/api/ai/program': { onRequestPost: ai.program }, '/api/ai/prefs': { onRequestGet: ai.prefs, onRequestPut: ai.prefs },
  '/api/ai/plan': { onRequestGet: plan.get, onRequestPost: plan.start },
  '/api/bambam/room': { onRequestPost: bambam.room }, '/api/bambam/extract': { onRequestPost: bambam.extract }, '/api/call/room': { onRequestPost: call.room }, '/api/review': { onRequestGet: review.get },
  '/api/tokens': { onRequestGet: connect.tokens, onRequestPost: connect.tokens, onRequestDelete: connect.tokens } };
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), params = {};
    if (url.pathname === '/mcp' || url.pathname.startsWith('/mcp/')) return mcp(request, env, url.pathname.slice(5));
    let mod = ROUTES[url.pathname];
    if (!mod && url.pathname.startsWith('/api/client/')) { mod = { onRequestPut: data.putClient }; params.id = decodeURIComponent(url.pathname.slice(12)); }
    if (!mod && url.pathname.startsWith('/api/review/')) { mod = { onRequestGet: review.get }; params.code = url.pathname.slice('/api/review/'.length); }
    if (!mod && url.pathname.startsWith('/api/media/')) { mod = media; params.path = url.pathname.slice('/api/media/'.length).split('/'); }
    if (!mod) return url.pathname.startsWith('/api/') ? new Response('Not found', { status: 404 }) : env.ASSETS.fetch(request);
    const m = request.method, fn = mod['onRequest' + m[0] + m.slice(1).toLowerCase()];
    if (!fn) return new Response('Method not allowed', { status: 405 });
    try { return await fn({ request, env, params, ctx }); }
    catch (e) { return Response.json({ error: 'Server error' }, { status: 500 }); }
  },
  /* Sunday evening in Los Angeles: text each opted in client their week in review (see src/api/review.js) */
  async scheduled(event, env, ctx) { ctx.waitUntil(review.weekly(env)); }
};
