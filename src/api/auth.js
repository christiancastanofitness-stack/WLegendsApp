import { coachOk, deny } from './_lib.js';
/* GET /api/auth: checks a coach key without changing anything. */
export const onRequestGet = async ({ request, env }) => (await coachOk(request, env)) ? Response.json({ ok: true }) : deny();
