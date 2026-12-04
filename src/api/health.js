/* GET /api/health: lets the app know it is running on the W Legends server, and whether storage, the coach key and Bam Bam are set up. */
export const onRequestGet = ({ env }) => Response.json({ ok: true, media: !!env.MEDIA, keySet: !!env.COACH_KEY, accounts: !!env.DB, bambam: !!(env.LEMONSLICE_API_KEY && env.ANTHROPIC_API_KEY) }, { headers: { 'cache-control': 'no-store' } });
