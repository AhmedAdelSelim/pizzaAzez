# Deploying

**Do step 0 first.** It is not optional and it is not about deployment
convenience — until it is done, the database is readable and deletable by
anyone.

Two pieces, deployed separately:

| Piece | Where | How |
| --- | --- | --- |
| `web/` — Next.js customer + admin site | Vercel | git push |
| `backend/` — Fastify API | Vercel (second project), **or** a VPS / EC2 | `vercel deploy`, or PM2 |

If the API goes on Vercel, do step 1-V and skip the rest of step 1.

**Then do step 1 before step 2.** The site is served over HTTPS, and a browser will
refuse to let an HTTPS page talk to an `http://` API — it blocks the request as
mixed content. Deploying the site first just gets you a site where nothing
loads.

---

## 0. Close the database

Production and development share one Supabase project, so this is live data.

1. **Move the API onto the secret key.** Supabase dashboard → Project Settings →
   API → copy the `service_role` key into the server's `backend/.env` as
   `SUPABASE_KEY`. It bypasses Row Level Security; the publishable key does not.
   Never put it in a `NEXT_PUBLIC_*` variable.
2. **Run `backend/migrations/004_enable_rls.sql`.** Order matters — running it
   while the API is still on the publishable key takes the API down. The file
   explains why and includes verification queries.
   Then run `005_menu_item_columns.sql` (until it has run, admins cannot add,
   edit or hide menu items) and `006_suggestions_user_id.sql` (until it has
   run, every customer suggestion fails with a uuid error).
3. **Rotate `JWT_SECRET`** to `openssl rand -hex 32`. The previous value was the
   published fallback `super-secret-key`, which is enough to forge an admin
   token. This logs everyone out, so pick a quiet moment.
4. **Change the admin account's password.** The old one was committed to a public
   repo as a test default. Update `TEST_ADMIN_PASSWORD` in `web/.env.local`
   afterwards or the suite will stop being able to log in.
5. **Set `TEST_SUPABASE_KEY`** in `web/.env.local` to the service_role key —
   after step 2 the publishable key can no longer delete test rows.

Verify from outside afterwards. This must return `[]`, not data:

```bash
curl "https://<project>.supabase.co/rest/v1/users?select=id&limit=1" \
  -H "apikey: <publishable key>"
```

---

## 1-V. The API on Vercel

A second Vercel project with Root Directory `backend`. `backend/api/index.js` is
the entry point and `backend/vercel.json` the config.

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | your Supabase project URL |
| `SUPABASE_KEY` | the **secret** key; the API will not boot on the publishable one |
| `JWT_SECRET` | `openssl rand -hex 32` |
| `ADMIN_PHONE` | the master admin's phone |
| `CRON_SECRET` | `openssl rand -hex 32`; authorises the daily story cleanup |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | browser notifications: `npx web-push generate-vapid-keys`. Without them the site just offers no notifications |

How it differs from the VPS:

- Live events cross instances through Supabase Realtime, encrypted with a key
  derived from `JWT_SECRET` (`src/services/eventBus.js`).
- Each live stream is closed after 280s, under Vercel's 300s limit. The site
  reconnects and refetches by itself.
- An open stream keeps a function instance running, which counts towards the
  plan's memory usage. Watch it if an admin screen stays open all day.

---

## 1. Give the API a domain and HTTPS

The browser talks to the API **directly**, not through Vercel. That is on
purpose: `web/lib/sseClient.js` holds a long-lived streaming connection open for
live order updates, and routing an indefinite stream through Vercel's proxy
would have it cut. So the API needs its own TLS.

### 1a. Point a subdomain at the server

Add a DNS `A` record:

    api.YOUR-DOMAIN.com   →   <your server's public IP>

Wait for it to resolve (`dig +short api.YOUR-DOMAIN.com`) before continuing —
certificate issuance fails if it does not.

### 1b. Terminate TLS with Caddy

Caddy is the shortest path: it obtains and renews the Let's Encrypt certificate
on its own, with no cron job.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install caddy
```

Put this in `/etc/caddy/Caddyfile` (see `backend/Caddyfile.example`):

```
api.YOUR-DOMAIN.com {
    reverse_proxy localhost:3000 {
        # Server-sent events must stream, not be buffered up and delivered at
        # the end — without this the admin order list stops updating live.
        flush_interval -1
    }
}
```

```bash
sudo systemctl reload caddy
curl https://api.YOUR-DOMAIN.com/api/categories   # expect 200 and JSON
```

Leave the API itself on `localhost:3000`; Caddy is the only thing that should be
exposed. Close port 3000 in your firewall / security group.

### 1c. Run the API under PM2

```bash
cd backend
cp .env.example .env      # then fill in real values — see the checklist below
npm ci --omit=dev
pm2 start ecosystem.config.js
pm2 save && pm2 startup   # survive a reboot
```

`.env` must have, at minimum:

- `SUPABASE_URL`
- `SUPABASE_KEY` — the **secret (service_role)** key, not the publishable one.
  See step 0.
- `JWT_SECRET` — `openssl rand -hex 32`
- `ADMIN_PHONE`
- `NODE_ENV=production`

`src/config/index.js` validates these at startup and refuses to boot in
production on a publishable Supabase key, a short `JWT_SECRET`, or a secret that
has previously been published — so a misconfigured deploy fails immediately
instead of running exposed.

---

## 2. Deploy the site to Vercel

1. **New Project → import the GitHub repo.**
2. **Set Root Directory to `web`.** This matters: the repository root is the
   React Native app, and Vercel will build the wrong thing if left at `/`.
   Framework preset should auto-detect as Next.js.
3. Add the environment variables below for **Production**.
4. Deploy.

### Environment variables

Every one is `NEXT_PUBLIC_*`, which means it is **inlined into the JavaScript
bundle at build time, not read at runtime**. Changing any of them requires a
redeploy — editing the value in the Vercel dashboard alone changes nothing.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://api.YOUR-DOMAIN.com/api` |
| `NEXT_PUBLIC_SUPABASE_URL` | your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the publishable key |
| `NEXT_PUBLIC_ADMIN_PHONE` | same value as `ADMIN_PHONE` in the backend `.env` |

Note the `/api` suffix on the first one — `web/lib/api.js` appends paths
directly to it.

### CORS

Nothing to do. `backend/server.js` registers `@fastify/cors` with
`origin: true`, so it reflects whatever origin calls it, including the
`*.vercel.app` preview domains.

Worth knowing: that also means *any* website can call your API from a browser.
Requests still need a valid JWT, so this is not an open door, but if you would
rather lock it down, replace `origin: true` with an explicit allow-list of your
production and preview domains.

---

## 3. Check it works

Against the deployed site, not localhost:

- Log in. If the network tab shows `Mixed Content` or `ERR_FAILED`, step 1 is
  not finished.
- Place an order as a customer.
- Open `/admin/orders` as the admin **in a second browser** and confirm the new
  order appears **without a refresh** — that is the SSE stream, and it is the
  thing most likely to break behind a misconfigured proxy.
- Confirm an order and check the receipt print dialog opens.

## 4. Optional: silent one-tap printing

On the counter machine, launch Chrome with `--kiosk-printing` and set the
receipt printer as the system default. The confirm-order print dialog then stops
appearing and the ticket prints straight away. No code change.

---

## Not covered here

- **PartyKit** (`pizzaAzez-party/`) deploys separately with `npx partykit deploy`;
  the resulting `wss://` URL goes in the RN app's `EXPO_PUBLIC_PARTYKIT_WS_URL`.
- **The React Native app** ships through EAS, not Vercel.
- **Database migrations** in `backend/migrations/` are run by hand against
  Supabase (SQL Editor or psql). 001–003 are already applied on the shared
  project, and so are `004_enable_rls.sql`, `005_menu_item_columns.sql`,
  `006_suggestions_user_id.sql` and `007_order_rejection_reason.sql`
  (22 Dec 2026). `008_order_created_at.sql` gives orders a timestamp so the
  order lists can show the newest first; run it before deploying the API that
  sorts on it (the API falls back to the day if it is missing).
  `009_birthday_discount_once.sql` records the year a customer used their
  birthday discount; run it **before** deploying the API that limits the
  discount to one order per birthday (without the column, birthday orders fail).
  `010_admin_orders.sql` adds `customer_name` and `placed_by` to orders for
  orders an admin enters from the dashboard; run it **before** deploying the
  API with `POST /api/admin/orders`.
  `011_points_credit.sql` keeps redeemed loyalty points as credit on the
  account; run it **before** deploying the API that prices orders on the
  server (without the column, redeeming points fails).
  `012_users_phone_unique.sql` makes the database refuse a second account on
  the same phone number (the API already checks; this closes the race).
  `013_coupon_limits_login_lock.sql` adds coupon usage limits (existing
  coupons become once per customer) and the login lockout columns; run it
  **before** deploying the API that uses them (without it the lockout and coupon limits silently do nothing).
  `014_store_hours.sql` adds the one-row `app_settings` table for opening
  hours (without it the shop simply counts as always open).
  `015_app_theme.sql` adds the admin-chosen site theme (without it the
  customer site stays on the classic colours).
  `016_weekly_hours_auto_ramadan.sql` adds per-weekday hours, Ramadan hours
  and the automatic Ramadan theme switch (without it saving opening hours
  fails, because the API now writes those columns).
  `017_printers.sql` stores the restaurant's printers (admin → الطابعات).
  `018_welcome_seen.sql` remembers who has seen the welcome guide.
  `019_referrals.sql` and `020_referral_bonus_pending.sql` add referral
  codes; a referred customer's points wait for their first delivered order.
  `021_eta_toppings_push.sql` adds delivery minutes per area (kept on each
  order), the admin-edited toppings list, and the `push_subscriptions` table
  for browser notifications. Run it before deploying the API that uses them
  (orders fail without the `estimated_time` column).
