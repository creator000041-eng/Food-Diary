# Pair a phone and PC

Sync is off by default. The app works without a cloud account. To turn it on,
one person needs to set up a personal Cloudflare Worker. Choose the Workers Free
plan with SQLite Durable Objects. Free quotas and storage limits apply.
One Worker holds one diary. Anyone with the pairing code and address can read
and change the diary, so keep both private.

1. Export JSON from Settings on **each device** and keep those backups safe.
2. On your PC open [Food Diary](https://creator000041-eng.github.io/Food-Diary/).
   In Settings expand **Set up encrypted sync → First device setup**.
   Generate a pairing code. Save the pairing code in your password manager before
   leaving the page. It cannot be recovered from Cloudflare.
3. Open **Deploy to Cloudflare** in the setup panel, sign in to Cloudflare and
   follow its GitHub deployment steps. Use a new Worker. After the first deployment, open
   **Workers & Pages → food-diary-sync → Settings → Variables and Secrets → Add**.
   Choose **Secret**, enter `ACCESS_TOKEN` as the name, paste the **server token**
   from Food Diary as the value, then deploy. Until then, diary requests are blocked. Never put the pairing code in Cloudflare or GitHub.
4. Copy the new Worker's HTTPS address ending in `.workers.dev` into the app.
   Select **Enable encrypted sync** and wait for **Synced**. If the setup page
   closed, enter the saved pairing code again.
5. On your phone open the installed app's Settings. Enter the same Worker URL
   and **pairing code**. Enable sync. Generate a code only once.

### Alternative deployment from a checkout

With Node.js 22 or newer, run these in the repository root. Use a fresh
Cloudflare account or verify the Worker name is unused before deploying.

```sh
npx wrangler@4 login
npx wrangler@4 deploy
npx wrangler@4 secret put ACCESS_TOKEN
```

Paste the server token at the hidden prompt. If deploying your own frontend
at a different origin, change the allowed origin in cloud/worker.mjs first.

### How it works

The app checks for updates when opened, after saving, on reconnect and once a
minute while visible. It waits for editors to close. Use **Sync now** in Settings
before switching devices. A closed iPhone app cannot sync in the background.
Changes made offline stay on the device until the next successful sync.

Different IDs are combined, even if two food logs look alike. Weight records have one ID per date and sync with the encrypted diary. Refresh both devices to the latest version before using weight logging. Older clients cannot open a v2 diary; no Worker redeployment is needed. Edits and deletions
propagate. Conflicting changes to the same ID pause automatic sync. Export
both copies before resolving conflicts via Sync now. The choice applies to all
conflicting records. Disconnect before restoring an older backup. Reconnecting
merges it as a new device and can bring back previously deleted records.

Update both devices before pairing or syncing. Before each cloud write, the
app saves a local merged diary, the encrypted proposal, and the observed
server baseline. If a connection drops after the server has saved, the
next sync recognizes the exact proposal; if the server advanced meanwhile,
uncertain conflicting changes wait for manual resolution rather than
silently restoring deleted records. If local storage cannot save this
recovery information, the cloud write is not attempted. These are client
changes; no Worker redeployment is needed.

The browser compresses and encrypts the diary with AES-GCM before transmission.
The random pairing code stays in local browser storage, along with a compressed
encrypted merge baseline. The server receives an access token and encrypted
data. Requests also reveal ordinary network metadata such as IP and timing.
Only use trusted devices. Other scripts on the same site origin may access
browser storage. JSON exports are unencrypted and exclude the pairing code,
sync metadata and USDA key. Each device manages its USDA key separately.

The Worker limits a compressed encrypted diary to 1.9 MB. Browser storage
limits also apply. Keep regular offline backups. Disconnect stops sync on that
device and keeps its local diary. To remove the cloud copy, disconnect all
clients and delete the dedicated Worker and Durable Object namespace.
