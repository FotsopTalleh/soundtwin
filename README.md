# Soundtwin

Find the "audio twin" your Wrapped told you about, and chat with them. Unofficial fan project, not affiliated with Spotify.

## Run locally

```bash
cp .env.example .env.local   # optional in development
npm install
npm run dev                  # http://localhost:3000
```

In a second terminal, start the screenshot reader (first run creates a Python venv and downloads ~20 MB of models):

```bash
npm run ocr                  # http://127.0.0.1:8001, needs Python 3.10+
```

Requires Node 22.13+ (uses the built-in `node:sqlite`). Without SMTP settings, emails (verification links etc.) **print to the terminal** so you can click them. Delete `data/` to reset the database.

## Deploy

The app is one Docker container with a SQLite database on a persistent volume. It runs on any host that supports Dockerfiles and volumes: **Railway, Fly.io, Render (with a disk), a VPS**, etc.

> ⚠️ It does **not** run on serverless platforms like Vercel or Netlify. Their filesystems are wiped between requests, and the email worker needs a long-running process. Run **one instance**; SQLite and the in-process worker are single-node by design.

### 1. Set up email (required)

Users must confirm their email before they can be matched, so email has to work. Any SMTP provider is fine. Resend is the quickest:
1. Create an account, add your domain, and add the DNS records it shows (SPF/DKIM) so mail isn't marked as spam.
2. Create an API key. Then `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465`, `SMTP_USER=resend`, `SMTP_PASS=<api key>`, `MAIL_FROM="Soundtwin <hello@yourdomain.com>"`.

### 2. Set environment variables

| Variable | Required | Notes |
|---|---|---|
| `APP_URL` | ✅ | Public URL, e.g. `https://soundtwin.app`. Used in email links |
| `AUTH_SECRET` | ✅ | `openssl rand -hex 32`. The server refuses to start without it |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | ✅ | See above |
| `OCR_URL` | set by compose | Screenshot reader. `docker compose` runs it as the internal `ocr` service |
| `ANTHROPIC_API_KEY` | optional | Use Claude instead of local OCR for screenshot reading |
| `EXTRACT_DAILY_LIMIT` | optional | App-wide daily cap on screenshot reads (default 1000) |

### 3. Deploy

**Docker Compose (VPS):**
```bash
cp .env.example .env.production   # fill it in
docker compose up -d --build
```
Put it behind a reverse proxy with HTTPS (Caddy, nginx, Cloudflare). Session cookies are `Secure`, so login only works over HTTPS.

**Railway / Fly.io / Render:** point the service at this repo (it detects the Dockerfile), add the variables above, and attach a volume mounted at **`/data`**. Health check path: **`/api/health`**. Deploy `ocr/` as a second, private service (its own Dockerfile) and set `OCR_URL` to its internal address.

### After deploying

- Visit `/api/health`. It should show `"db":"ok","smtp":"configured"`. `failedEmails` counts emails that failed six delivery attempts; check the logs if it goes up.
- Back up `/data/soundtwin.db` regularly (e.g. a daily volume snapshot).

## Deploy from GitHub (prebuilt images)

Every push to `main` runs type-check, lint and build, then publishes two images to GitHub Container Registry:
`ghcr.io/<user>/<repo>-app` and `ghcr.io/<user>/<repo>-ocr` (tags: `latest`, `sha-<commit>`, and `x.y.z` for `v*` tags).

On any server with Docker:

```bash
# once: copy .env.example to .env.production and fill it in (AUTH_SECRET, APP_URL, ...)
IMAGE_PREFIX=ghcr.io/<user>/<repo> docker compose -f docker-compose.prod.yml pull
IMAGE_PREFIX=ghcr.io/<user>/<repo> docker compose -f docker-compose.prod.yml up -d
```

If the repo is private, run `docker login ghcr.io` first (or make the packages public in GitHub → Packages).
The same images work on any container host (Railway, Fly.io, Render, a VPS); give the app a persistent volume at `/data`.

## Live deployment (Railway)

Project `soundtwin` on Railway, two services deployed with `railway up`:

| Service | What | Notes |
|---|---|---|
| `app` | Next.js app (root `Dockerfile`) | Public URL https://app-production-5bb1bb32.up.railway.app, volume `/data` (SQLite), vars `AUTH_SECRET`, `APP_URL`, `DATA_DIR=/data`, `OCR_URL=http://ocr.railway.internal:8001`, `PORT=3000` |
| `ocr` | Screenshot reader (`ocr/Dockerfile`) | Private network only, listens on `::` |

Redeploy after changes: `railway up -s app` (and `railway up ocr --path-as-root -s ocr` for the reader).
Custom domain later: Railway → app → Settings → Networking → Custom Domain, add the CNAME it shows at your DNS provider, then update `APP_URL`.
Email is off (no `SMTP_*` vars): notifications are in-app and no email confirmation is required.

## How it works

### User flow
1. **Sign up**, then confirm the email address (link valid 48 h). Unverified accounts are never matched.
2. **About me:** city/country, Wrapped and actual age, star sign, Spotify join month, 5–20 top artists.
3. **About my twin:** upload the two twin screenshots. The OCR service (RapidOCR + PP-OCRv5 mobile, CPU-only) reads them and fills in the form, and the user checks it.
4. **Matching** runs on save and when the email is confirmed. New matches email **both** people with the reasons.
5. Both tap "That's my twin" (each step is emailed), then names are revealed and **chat** opens.

### Emails
| Email | When |
|---|---|
| Confirm your email | On signup and on "resend" (max 3/hour) |
| We may have found your twin | New match. Includes score and the reasons: connection card, shared artists, distance, star sign, age, join date. Names stay hidden |
| Your possible twin confirmed | The other person accepted first |
| You can chat now | Both accepted |
| Reset your password | Forgot password (link valid 1 h, single use, signs out all devices) |

Emails go into an **outbox table** and a background worker sends them, retrying up to 6 times over about 9 hours if the SMTP server fails. A request never waits on email, and a temporary outage doesn't lose messages. Match emails include one-click unsubscribe headers (`List-Unsubscribe`), are capped at 10 per user per day, and can be turned off in Settings.

### Rate limits (`src/lib/ratelimit.ts`)
Stored in the database, so they survive restarts. Exceeding one returns `429` with a `Retry-After` header.

| Action | Limit |
|---|---|
| Sign up | 5 / hour per IP |
| Log in | 8 / 15 min per email, 30 / 15 min per IP |
| Forgot password | 3 / hour per email, 10 / hour per IP |
| Reset password | 20 / hour per IP |
| Resend verification | 3 / hour per user |
| Screenshot reading | 10 / hour and 25 / day per user, plus `EXTRACT_DAILY_LIMIT` app-wide |
| Save profile | 20 / hour per user |
| Accept/decline/report | 60 / hour per user |
| Chat messages | 20 / 30 s and 1000 / day per user |
| Match emails | 10 / day per user |

IP limits use the first `X-Forwarded-For` address, which is correct behind a hosting proxy. Don't expose the container port directly to the internet.

### Security
- Passwords hashed with bcrypt. Login takes the same time whether or not the email exists, and "forgot password" gives the same response either way.
- Sessions are signed `__Host-` cookies (HttpOnly, Secure, SameSite=Lax). Resetting a password revokes every session.
- Cross-site POSTs to the API are rejected (Origin check in `src/middleware.ts`).
- Security headers: CSP, HSTS, `X-Frame-Options: DENY`, nosniff, Referrer-Policy.
- Verification and reset tokens are random, stored only as SHA-256 hashes, single use, and expiring.
- Opening an unsubscribe or verify link can't be abused by email link scanners: unsubscribing needs a button press, and an already-verified owner sees success.
- Users can delete their account (password required), which removes all their data.

### Matching (`src/lib/matching.ts`)
| Signal | Points | Rule |
|---|---|---|
| Star sign | 10 | **Hard filter**, both directions |
| Location | 10 | **Hard filter**: same country, within 250 km (Open-Meteo geocoding) |
| Connection card | 35 | Exact fingerprint (artist pair sorted, names normalized) or partial credit |
| Top artists | 25 | Overlap of both lists, worth more when more artists were entered |
| Age | 10 | Twin card age vs. Wrapped listening age (then actual age), ±1 |
| Joined | 10 | Same month, or partial credit |

50% or more is shown as a candidate; 75% or more is marked "Strong".
