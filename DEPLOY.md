# Put the Legend Portal online with video uploads

The site runs as a Cloudflare Worker, straight from this GitHub repo. Every push to `main` redeploys it within a minute or two.
`public/` is the site. `src/` is the small server that takes uploads and plays videos back. Clips are stored in the R2 bucket `wlegends-media`.
`wrangler.jsonc` already connects the bucket, so there is nothing to set up for storage in the dashboard.

## One time setup

1. **Storage.** In R2, there is a bucket called `wlegends-media` (already made).
2. **Connect the repo.** In **Workers & Pages**, open the `wlegendsapp` Worker, go to **Settings**, then **Build**, and connect the GitHub repo **WLegendsApp** on branch `main`. Leave the build command empty. The deploy command is `npx wrangler deploy`.
3. **Coach key.** Under **Settings**, then **Variables and Secrets**, add a **Secret** called `COACH_KEY`, with a long password only coaches know.
4. **Claude.** Add a second secret called `ANTHROPIC_API_KEY` with an API key from console.anthropic.com. This turns on the voice program builder. Optional: a plain variable `AI_MODEL` to pick a different Claude model.
5. **Bam Bam.** For the live consultation in the sign up, add a secret called `LEMONSLICE_API_KEY` with the key from lemonslice.com/developers. Bam Bam also needs `ANTHROPIC_API_KEY` from step 4, which reads his conversation into the intake answers. Optional variables: `LEMONSLICE_AGENT_ID` to use a different avatar, and `AI_FAST_MODEL` for the model that reads the answers. Bam Bam turns on once `LEMONSLICE_API_KEY` is set. Without `ANTHROPIC_API_KEY` he still talks the client through it, but the answers don't fill in on their own, so the client types them on the review steps.
6. Push anything to `main`, or click **Deploy** on the latest build, so it goes live.

## Upload your first clip

1. Open the Worker's address (it ends in `workers.dev`) and sign in as the coach.
2. Open **Exercise library**, enter the coach key once on that device, and click **Turn on uploads**.
3. Click **Upload clip** on any exercise, or **Upload many clips at once** with files named after the exercises, like `back squat.mp4`. Up to 100 MB a clip.

Clients see a **Demo** button on any exercise that has a clip, on any device.

## Good to know

- **Who can upload:** anyone with the coach key. To change it, edit `COACH_KEY`.
- **Saved on the server:** the exercise library, videos and workout templates.
- **Still in each browser:** client accounts, programs, logs and nutrition, and the logins are demo only. Real logins and a database are the next step before real clients use it.
- **Your own domain:** for an address like `app.thewlegends.com`, use **Settings**, then **Domains & Routes**.

## Connect Muse or Claude

In the coach view, open **Connect AI**, name a code and click **Create access code**. You get an address like `https://<your app>/mcp/wl_...`. It is a remote MCP server.

- **Muse:** tell Muse "Build a custom integration to the MCP server at" and paste the address.
- **Claude:** Settings, Connectors, Add custom connector, and paste the address.

The AI can list clients, read a client, log a session and post a coach note. It cannot delete anything or change programs. Revoke a code any time from the same screen.
