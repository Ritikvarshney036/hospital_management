# Hospital Medical Store Website

A React (Vite) website for a hospital medical store, hosted on Cloudflare Workers.

- **Website** – licence numbers, pharmacist, services, medicines, timings, FAQ, contact.
- **Admin panel** at `/admin` – pharmacy stock & billing:
  - **Medicines** – master list (type, manufacturer, HSN, GST %, Rx, low-stock alert)
  - **Stockists** – suppliers, with GSTIN and drug licence number
  - **Stock In** – every purchase is a batch: medicine + stockist + batch no + expiry + qty + cost + MRP.
    The same medicine can come from many stockists with different batches and expiries.
  - **New Bill** – pick medicine → pick batch (earliest expiry pre-selected, expired batches blocked)
    → qty. Saving reduces stock of that exact batch and prints a bill with batch no + expiry.
  - **Bills** – history by date, search, reprint, cancel (stock goes back to the same batch)
  - **Dashboard** – today's/month's sales, expired stock, expiring within 3 months, low stock
- **Database** – everything is stored in Cloudflare D1 (SQLite), see `migrations/`.
- **Security** – Argon2id password check (done in the browser, so it fits the Workers Free plan),
  HttpOnly server-side sessions, CSRF checks, login lockout and an activity log (see **Security** below).

Shop details (name, licences, timings, contact) are in **`src/storeData.js`**.
Medicine types are in **`src/medicineTypes.js`**.

## Project layout

| Path | What it is |
| --- | --- |
| `src/` | React website + admin panel (`src/admin/`) |
| `worker/index.js` | Cloudflare Worker: the `/api` endpoints |
| `worker/auth.js` | Argon2id password check, session tokens, login lockout |
| `migrations/` | Database tables (run with `db:migrate:*`) |
| `scripts/hash-password.mjs` | Makes the `ADMIN_PASSWORD_HASH` secret (Argon2id + SHA-256) from your password |
| `wrangler.jsonc` | Cloudflare config |

## One-time setup on Cloudflare

```bash
# 1. Log in to Cloudflare
npx wrangler login

# 2. Create the database, then paste the printed "database_id" into wrangler.jsonc
npx wrangler d1 create hospital-medicines

# 3. Create the tables in the real database
npm run db:migrate:remote

# 4. Choose your admin password (typed hidden). --save writes the hash and a random
#    SESSION_SECRET into secrets.production.json (git-ignored)
npm run hash-password -- --save

# 5. FIRST deploy only: upload code + secrets together, then delete the file
npm run build
npx wrangler deploy --secrets-file secrets.production.json

# 6. After that, push to GitHub (Cloudflare builds and deploys automatically)
```

To **change the admin password** later: `npm run hash-password`, then update the
`ADMIN_PASSWORD_HASH` secret in the Cloudflare dashboard (or `npx wrangler secret put ADMIN_PASSWORD_HASH`).

> **Works on the Cloudflare Workers Free plan.** The slow Argon2id step runs in the admin's
> browser at login (~0.3 s); the server only does a SHA-256 check, well under the Free
> plan's 10 ms CPU limit per request.

## Run locally

```bash
npm install
npm run db:migrate:local      # first time only: creates the local database
npm run build
npm run dev:api               # site + API + admin at http://localhost:8787
```

For live-reload while editing the design, run `npm run dev` in a second terminal and open
http://localhost:5173 (API calls are forwarded to the Worker on port 8787).

## Security

| Protection | How |
| --- | --- |
| Admin password | Never stored or sent. The browser derives an **Argon2id** key (19 MiB, 2 passes); the secret `ADMIN_PASSWORD_HASH` holds only SHA-256 of that key, so a leak still costs a full Argon2id run per guess |
| Brute force | 5 wrong passwords from one IP → that IP is blocked for 15 minutes |
| Login session | Random 256-bit token in an **HttpOnly, Secure, SameSite=Strict** cookie (`__Host-` prefix); JavaScript can't read it |
| Session storage | Server-side `sessions` table holds only an HMAC of the token; logout / revoke takes effect immediately |
| Session lifetime | 12 hours maximum, 2 hours idle |
| CSRF | Every change must come from this site (Origin / Sec-Fetch-Site check) and be JSON |
| Request limits | JSON only, 256 KB max body, all inputs validated, SQL always parameterised |
| Prices & totals | Always calculated on the server from the batch MRP |
| Headers | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy (`public/_headers`) |
| Activity log | Every login, failed login and change is recorded (admin → 🔒 Security) |
| Sessions page | See logged-in devices, log out one or all other devices |
| Search engines | `/admin` and `/api` are `noindex` and disallowed in `robots.txt` |
| Backups | `npm run db:backup` saves a full SQL copy of the live database to `backups/` (not committed). D1 also keeps 30 days of point-in-time history (Time Travel). |

If you suspect someone knows the password: run `npm run hash-password`, update the
`ADMIN_PASSWORD_HASH` secret, then use **Log out all other devices** on the Security page
(or change `SESSION_SECRET` to end every session at once).

## Secrets & environment

No secret is stored in the code or in git.

| Where | How the secrets are provided |
| --- | --- |
| Local (`npm run dev:api`) | `.env` in the project root. Copy `.env.example` to `.env` and fill it in. `.env` is in `.gitignore`. |
| Production (Cloudflare) | Worker secrets: `npx wrangler secret put ADMIN_PASSWORD_HASH` and `npx wrangler secret put SESSION_SECRET`, or Cloudflare dashboard → Workers → hospital-management → Settings → Variables and Secrets → Add (type **Secret**). |

The two secrets are listed under `secrets.required` in `wrangler.jsonc`, so `wrangler dev` warns
and `wrangler deploy` **stops** if one of them is missing.

In `.env`, write every `$` in the hash as `\$`. When pasting into Cloudflare, paste the hash as-is.
