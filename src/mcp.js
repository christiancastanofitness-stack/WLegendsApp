/* The W Legends connector for AI agents such as Meta Muse and Claude: a Model Context Protocol server over HTTP.
   Address: /mcp/<access code>, or /mcp with "Authorization: Bearer <access code>". Codes come from the coach view.
   Everything an AI writes is tagged src "ai" so the app keeps it even if a coach's screen saves an older copy. */
import { coachFromCode } from './api/connect.js';
import { isCoach } from './api/_lib.js';
import { summarize } from './api/ai.js';
const TOOLS = [
  { name: 'list_clients', description: 'List every W Legends client with their goal and current program.', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_client', description: "Get one client's details: intake, assessment, current program, recent sessions and coach notes.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' } }, required: ['client'] } },
  { name: 'log_session', description: "Add a training session to a client's training log, as the coach. Use this for what happened in a session: exercises, sets, reps, loads, how it went.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' }, title: { type: 'string', description: 'Short session name, like Lower strength' }, details: { type: 'string', description: 'What was done, for example: Deadlift 3 x 5 at 225 lb. Knee caved on rep 4.' }, effort: { type: 'number', description: 'Session effort 1 to 10, optional' }, date: { type: 'string', description: 'YYYY-MM-DD, defaults to today in Los Angeles' } }, required: ['client', 'details'] } },
  { name: 'add_coach_note', description: 'Post a note from the coach that the client sees in their app, such as a cue for next week.', inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' }, note: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD, optional' } }, required: ['client', 'note'] } }
];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
async function findClient(env, q) {
  const { results } = await env.DB.prepare('SELECT id, data FROM clients').all(), all = results.map(r => parse(r.data)).filter(Boolean), s = String(q || '').trim().toLowerCase();
  const exact = all.filter(c => c.id === q || String(c.name).toLowerCase() === s); if (exact.length === 1) return { c: exact[0] };
  const part = all.filter(c => String(c.name).toLowerCase().includes(s) || String(c.email || '').toLowerCase() === s);
  if (part.length === 1) return { c: part[0] };
  return { err: part.length ? 'More than one client matches: ' + part.map(c => c.name).join(', ') + '. Say the full name.' : 'No client matches "' + q + '". Clients: ' + all.map(c => c.name).join(', ') };
}
async function saveClient(env, c) { await env.DB.prepare('UPDATE clients SET data = ?, updated = ? WHERE id = ?').bind(JSON.stringify(c), new Date().toISOString(), c.id).run(); }
const text = t => ({ content: [{ type: 'text', text: t }] });
const date = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : today();
async function call(env, coach, name, a) {
  a = a || {};
  if (name === 'list_clients') { const { results } = await env.DB.prepare('SELECT data FROM clients ORDER BY updated DESC').all(); const cs = results.map(r => parse(r.data)).filter(Boolean); return text(cs.length ? cs.map(c => `${c.name} (id ${c.id}): goal ${(c.intake || {}).goal || 'not set'}, program ${c.program ? c.program.name || 'drafted' : 'none yet'}`).join('\n') : 'No clients yet.'); }
  const f = await findClient(env, a.client); if (f.err) return { ...text(f.err), isError: true };
  const c = f.c;
  if (name === 'get_client') return text(summarize(c));
  if (name === 'log_session') {
    const details = String(a.details || '').trim().slice(0, 2000); if (!details) return { ...text('Say what happened in the session.'), isError: true };
    (c.workouts = c.workouts || []).push({ id: 'ai' + crypto.randomUUID().slice(0, 8), src: 'ai', by: coach.name, d: date(a.date), t: String(a.title || 'Session').slice(0, 60), x: details, rpe: a.effort ? Math.max(1, Math.min(10, +a.effort)) : '' });
    await saveClient(env, c); return text(`Logged for ${c.name} on ${date(a.date)}: ${details}`);
  }
  if (name === 'add_coach_note') {
    const note = String(a.note || '').trim().slice(0, 1000); if (!note) return { ...text('The note is empty.'), isError: true };
    (c.notes = c.notes || []).push({ id: 'ai' + crypto.randomUUID().slice(0, 8), src: 'ai', by: coach.name, d: date(a.date), x: note });
    await saveClient(env, c); return text(`Note posted for ${c.name}. They will see it in their app.`);
  }
  return { ...text('Unknown tool ' + name), isError: true };
}
const rpc = (id, result) => ({ jsonrpc: '2.0', id, result }), rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
export async function mcp(request, env, code) {
  if (request.method === 'GET' || request.method === 'DELETE') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  /* The code can come in the address, a ?key= on it, or any of the usual API key headers. Muse and other agents
     put a pasted key in Authorization (with or without "Bearer"), X-API-Key or API-Key. If someone pasted the whole
     connector address as the key, the code is pulled out of it. */
  const url = new URL(request.url), h = n => request.headers.get(n) || '';
  const found = [code, url.searchParams.get('key'), h('authorization'), h('x-api-key'), h('api-key'), h('x-wl-key')]
    .map(v => (/wl_[a-f0-9]{48}/i.exec(String(v || '')) || [])[0]).find(Boolean);
  const coach = await coachFromCode(env, found ? found.toLowerCase() : '');
  if (!coach || !isCoach(env, coach.email)) return Response.json(rpcErr(null, -32001, 'Unknown or revoked W Legends access code. Make a new one in the coach view under Connect AI.'), { status: 401 });
  let msg; try { msg = JSON.parse(await request.text()); } catch (e) { return Response.json(rpcErr(null, -32700, 'Parse error'), { status: 400 }); }
  const one = async m => {
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return rpcErr(m && m.id != null ? m.id : null, -32600, 'Invalid request');
    if (m.id === undefined) return null; /* notifications need no answer */
    if (m.method === 'initialize') return rpc(m.id, { protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'w-legends', version: '1.0.0' }, instructions: `W Legends coaching app. You act for coach ${coach.name}. Log sessions and post notes only for the client the coach names. Confirm the client if a name is unclear.` });
    if (m.method === 'ping') return rpc(m.id, {});
    if (m.method === 'tools/list') return rpc(m.id, { tools: TOOLS });
    if (m.method === 'tools/call') { try { return rpc(m.id, await call(env, coach, m.params && m.params.name, m.params && m.params.arguments)); } catch (e) { return rpc(m.id, { ...text('Something went wrong saving that. Try again.'), isError: true }); } }
    return rpcErr(m.id, -32601, 'Method not found');
  };
  const out = Array.isArray(msg) ? (await Promise.all(msg.map(one))).filter(Boolean) : await one(msg);
  if (out === null || (Array.isArray(out) && !out.length)) return new Response(null, { status: 202 });
  return Response.json(out, { headers: { 'cache-control': 'no-store' } });
}
