# Put the Legend Portal online with video uploads

The site runs on Cloudflare Pages, straight from this GitHub repo. Every push to `main` updates it within a minute or two.
Demo clips are stored in Cloudflare R2. The code in `functions/api` is the small server that handles uploads and plays the videos back.

## 1. Make a Cloudflare account

Sign up at https://dash.cloudflare.com/sign-up. The free plan is enough to start.

## 2. Make the storage bucket

1. In the Cloudflare dashboard, open **R2 Object Storage**. Cloudflare may ask you to add a payment method to turn R2 on. It has a free monthly allowance, and it doesn't charge for people watching videos.
2. Click **Create bucket**, name it `wlegends-media`, and create it with the default settings. Keep it private.

## 3. Connect this repo

1. Open **Workers & Pages**, click **Create**, choose the **Pages** tab, then **Connect to Git**.
2. Sign in to GitHub when asked and give Cloudflare access to **WLegendsApp**.
3. Build settings: framework preset **None**, build command **empty**, build output directory **/**.
4. Click **Save and Deploy**. You get an address like `wlegendsapp.pages.dev`.

## 4. Plug in storage and the coach key

In your Pages project, open **Settings**:

1. **Bindings**, then **Add**, then **R2 bucket**. Variable name `MEDIA`, bucket `wlegends-media`. Save.
2. **Variables and Secrets**, then **Add**. Type **Secret**, name `COACH_KEY`, and for the value a long password only coaches know. Save.
3. Open **Deployments** and click **Retry deployment** on the latest one, so these settings take effect.

## 5. Upload your first clip

1. Open your `pages.dev` address and sign in as the coach.
2. Open **Exercise library**, enter the coach key once on that device, and click **Turn on uploads**.
3. Click **Upload clip** on any exercise, or **Upload many clips at once** with files named after the exercises, like `back squat.mp4`. Up to 100 MB a clip.

Clients see a **Demo** button on any exercise that has a clip, on any device.

## Good to know

- **Who can upload:** anyone with the coach key. To change it, edit `COACH_KEY` and retry the deployment.
- **Saved on the server:** the exercise library, videos and workout templates.
- **Still in each browser:** client accounts, programs, logs and nutrition, and the logins are demo only. Real logins and a database are the next step before real clients use it.
- **Inside Claude:** the Claude version of the portal keeps working the way it did.
- **Your own domain:** for an address like `app.thewlegends.com`, use **Custom domains** in the Pages project.
