/* GET /api/health: lets the app know it is running on the W Legends server, and whether storage and the coach key are set up. */
export const onRequestGet = ({ env }) => Response.json({ ok: true, media: !!env.MEDIA, keySet: !!env.COACH_KEY, accounts: !!env.DB }, { headers: { 'cache-control': 'no-store' } });
