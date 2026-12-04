# Tally

Tally finds every subscription you pay for, from your Gmail receipts and your M-Pesa or bank statements, and emails you before each renewal.

For each subscription it shows what you pay, whether it is weekly, monthly or yearly, when it next renews, and your yearly total across everything.

## How it works

1. **Sign in with Google** with read-only Gmail access (`gmail.readonly`).
2. **Scan** the last 18 months of mail for receipts, invoices, renewal notices and known subscription senders (`src/lib/services.ts`).
3. **Extract** the service, amount, currency, plan, charge date, billing cycle and a confidence score from each email with Claude, as structured JSON (`src/lib/extract.ts`). Emails that name no amount of money are skipped without calling Claude, and long emails are shortened first (`src/lib/prefilter.ts`), which keeps the cost of a scan down.
4. **Infer the pattern** (`src/lib/cycles.ts`): group charges by service, take the cycle from the gaps between charges, set next renewal to last charge plus one cycle, and mark a service "possibly cancelled" when an expected charge is overdue.
5. **Review**: confirm, edit or dismiss what was found, and add anything missing by hand.
6. **Drill down and tag**: tap a subscription on Home to see every payment Tally found for it, with M-Pesa receipt numbers and links to the emails. Records of the same payment are shown once. Add your own tags, such as Rent; rescans keep them.
7. **Wrapped**: your year in payments as a story of slides: total spent, top places, your regular, biggest payment, busiest month, habits, subscriptions by tag and what you bought (`src/lib/wrapped.ts`). Wrap one source on its own (Email, M-Pesa or Bank) or combine them; a payment seen in two sources is counted once.
8. **M-Pesa statement**: upload the PDF. Tally finds paybills and tills you pay on a regular schedule with similar amounts (`src/lib/mpesa.ts`) and merges them with the email results. The same payment seen in both places is counted once.
9. **Bank statement**: upload the same way. Tally tells the two apart on its own. Bank layouts vary, so with `ANTHROPIC_API_KEY` set Claude lists the payments out (the statement text is sent to the Claude API). Without a key, a rule-based reader works out each debit from the running balance (`src/lib/bank.ts`). Both feed the same recurring detection (`src/lib/recurring.ts`).
10. **Reminders**: a daily Vercel Cron job (`/api/cron/reminders`) emails you a few days before each renewal, through Brevo, and sends a push notification to each device you turned notifications on for (`src/lib/push.ts`). Tally is an installable app; on iPhone and iPad, notifications need it added to the Home Screen first.

## Demo mode

You can try everything without any credentials. In demo mode the app reads a built-in inbox (`src/fixtures/emails.ts`) and generated sample M-Pesa and bank statements (`src/fixtures/mpesa-statement.ts`, `src/fixtures/bank-statement.ts`). Fixture dates are relative to today, so the demo always looks current.

Demo mode is on when `DEMO_MODE=true`, or automatically when no Google client is configured. Without `ANTHROPIC_API_KEY`, emails go through a small rule-based extractor instead of Claude. Without `BREVO_API_KEY`, reminders are written to the server log instead of sent.

A sample statement PDF is also in `fixtures/sample-mpesa-statement.pdf` if you want to test the upload form. Regenerate it with `pnpm mpesa:sample`.

## Run it locally

You need Node 20 or later, pnpm, and Postgres.

```bash
pnpm install
cp .env.example .env          # then fill in DATABASE_URL and AUTH_SECRET at least
pnpm db:migrate               # creates the tables
pnpm dev                      # http://localhost:3000
```

For a local database:

```bash
createuser -s tally 2>/dev/null; psql -c "alter user tally with password 'tally';"
createdb -O tally tally
# DATABASE_URL="postgresql://tally:tally@localhost:5432/tally?schema=public"
```

Generate `AUTH_SECRET` with `openssl rand -base64 32`.

Checks:

```bash
pnpm test     # unit tests for cycle inference, M-Pesa and bank statement parsing, and extraction
pnpm lint
pnpm e2e      # drives the demo flow in a browser; needs `pnpm dev` running
```

## Set up Google sign-in (testing mode)

Gmail read access is a *restricted* scope. While the OAuth app stays in **testing mode** you can use it with up to 100 test users and without Google's verification review. Tokens for test users expire after 7 days, so you may need to sign in again each week.

1. Go to the [Google Cloud console](https://console.cloud.google.com/) and create a project (for example `tally`).
2. **APIs & Services > Library**: search for **Gmail API** and click **Enable**.
3. **Google Auth Platform > Branding** (older consoles: **OAuth consent screen**):
   - App name: Tally. User support email and developer contact: your email.
   - Audience / user type: **External**.
   - Leave the publishing status as **Testing**. Do not publish it.
4. **Audience > Test users**: click **Add users** and add your own Gmail address (and anyone else who should try it, up to 100).
5. **Data Access** (or **Scopes**): add `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `https://www.googleapis.com/auth/gmail.readonly`.
6. **Clients > Create client** (or **Credentials > Create credentials > OAuth client ID**):
   - Application type: **Web application**.
   - Authorized JavaScript origins:
     - `http://localhost:3000`
     - `https://YOUR-APP.vercel.app` (when deployed)
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google`
     - `https://YOUR-APP.vercel.app/api/auth/callback/google`
7. Copy the **Client ID** and **Client secret** into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

When you sign in, Google warns that the app is unverified. Click **Continue**: that is expected in testing mode.

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string used by the app. On Supabase use the pooled "Transaction pooler" string (port 6543) with `?pgbouncer=true`. |
| `DIRECT_URL` | Supabase only | Direct connection (port 5432). Used by `prisma migrate`. |
| `AUTH_SECRET` | yes | Random string that signs sessions. `openssl rand -base64 32`. |
| `AUTH_URL` | production | Public URL of the app, e.g. `https://tally.vercel.app`. |
| `AUTH_GOOGLE_ID` | for Gmail | Google OAuth client ID. |
| `AUTH_GOOGLE_SECRET` | for Gmail | Google OAuth client secret. |
| `DEMO_MODE` | no | `true` shows "Try the demo". Defaults to on when Google is not configured; `false` hides it. |
| `ANTHROPIC_API_KEY` | for Claude | Claude API key. Without it the rule-based extractor is used. |
| `ANTHROPIC_MODEL` | no | Model for bank statements. Default `claude-opus-5-5`. |
| `EMAIL_MODEL` | no | Model that reads billing emails. Default `claude-haiku-5-5`, about 40 times cheaper than Opus; reading a receipt does not need more. |
| `BREVO_API_KEY` | for reminders | Brevo API key (SMTP & API > API keys). Without it reminders are only logged. |
| `REMINDER_FROM_EMAIL` | for reminders | Sender address, verified in Brevo. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | for push | Web Push keys. Generate once with `npx web-push generate-vapid-keys`. |
| `NEXT_PUBLIC_BASE_PATH` | no | Sub-path to serve under, e.g. `/tally`. Set at build time. |
| `VAPID_SUBJECT` | for push | Contact for push services, e.g. `mailto:you@example.com`. |
| `CRON_SECRET` | yes in production | Protects `/api/cron/reminders`. Vercel Cron sends it as a bearer token when it is set in the project. |
| `APP_URL` | no | Link used in reminder emails. Defaults to `AUTH_URL`. |
| `SCAN_MONTHS` | no | How far back to scan Gmail. Default 18. |
| `SCAN_MAX_EMAILS` | no | Most new emails one scan reads. Default 2000. Emails already read are skipped, so the next scan continues further back. |
| `SCAN_BATCH`, `SCAN_BUDGET_SECONDS` | no | Background scan tuning: emails per batch (default 40) and reading time per request before handing over to the next one (default 210). |
| `GOOGLE_PICKER_API_KEY` | no | Browser API key for the Google Drive picker on statement uploads. Without it the Drive option is hidden. |
| `PAYSTACK_SECRET_KEY` | for credits | Paystack secret key (test or live). Without it, users can only bring their own Anthropic key. |
| `PAYSTACK_WEBHOOK_SECRET` | no | Paystack webhook signing secret (`whsec_...`). When set, webhooks are checked with the newer `Paystack-Signature` header; otherwise with `x-paystack-signature`. |
| `TOP_UP_KES` | no | Price of one top-up. Default 200. |
| `CREDIT_MARKUP` | no | Multiplies the Claude cost taken off credits. Default 1 (charge exactly what Claude cost). |
| `FREE_EMAILS` | no | Comma-separated emails that read with Tally's key at no charge, such as your own. |
| `KEY_ENCRYPTION_SECRET` | no | Encrypts users' own Anthropic keys. Defaults to `AUTH_SECRET`; changing it means users add their key again. |
| `FX_LIVE` | no | Set to `off` to stop refreshing exchange rates from the live feed and keep the rates stored in the `ExchangeRate` table. |
| `APP_TIMEZONE` | no | Time zone for dates. Default `Africa/Nairobi`. |
| `NEXT_PUBLIC_LOGOS` | no | `off` shows initials instead of loading logos from Google's favicon service. |

Never commit `.env`. It is in `.gitignore`; only `.env.example` is tracked.

## Deploying to Vercel with Supabase

1. Create a Supabase project. From **Connect**, copy the transaction pooler string into `DATABASE_URL` (add `?pgbouncer=true`) and the direct string into `DIRECT_URL`.
2. Run `pnpm db:deploy` once with those variables set, to create the tables.
3. Import the repo into Vercel and add the environment variables above.
4. `vercel.json` schedules the reminder job daily at 05:00 UTC (08:00 in Nairobi).
5. Add the production redirect URI to your Google OAuth client.

### Serving under a sub-path

Tally runs at `www.annastacia.dev/tally`, as a zone of the portfolio site (Next.js multi-zones):

- Set `NEXT_PUBLIC_BASE_PATH=/tally` in Tally's Vercel project. Every page, asset and API route then lives under `/tally`, including Auth.js (`/tally/api/auth`) and the service worker.
- Set `APP_URL=https://www.annastacia.dev/tally` and `AUTH_URL=https://www.annastacia.dev/tally/api/auth`. `APP_URL` is used for links in emails and to allow server actions from that host.
- The portfolio project rewrites `/tally` and `/tally/:path*` to this deployment.
- The Google redirect URI is `https://www.annastacia.dev/tally/api/auth/callback/google`.
- The cron path in `vercel.json` is `/tally/api/cron/reminders`. Change it if you deploy at the root.

Leave `NEXT_PUBLIC_BASE_PATH` empty to run at the root of a domain, as in local development.

## Statements from Google Drive

Next to each statement upload there is "Choose from Google Drive". It opens Google's Drive picker in the browser with the `drive.file` scope, which only covers the file picked. The token comes from Google Identity Services in the browser, separate from the Gmail sign-in, and is never sent to the server. The picked PDF is downloaded in the browser and uploaded like any other file.

To switch it on, in the same Google Cloud project as the sign-in client:

1. Enable the **Google Picker API** and the **Google Drive API**.
2. Create an **API key**. Restrict it to websites (`https://www.annastacia.dev/*`, `http://localhost:3001/*` and `https://docs.google.com/*`) and to the Google Picker API.
3. Add the `.../auth/drive.file` scope under Google Auth Platform, Data Access.
4. Set `GOOGLE_PICKER_API_KEY` to that key.

## Paying for Claude

Reading emails and bank statements with Claude costs money, so each user picks one:

- **Their own Anthropic key.** Added on Sources, checked with Anthropic, stored encrypted (AES-256-GCM) and shown only by its last four characters. Anthropic bills them directly; Tally charges nothing.
- **Credits.** A top-up (KES 200 by default) goes through Paystack checkout, card or M-Pesa. Each scan takes the real Claude cost, converted to KES with the stored rates, off the balance. When it runs out, scanning stops until they top up; emails already read are kept.

Demo accounts and `FREE_EMAILS` read for free. M-Pesa statements never use Claude, and without a key or credits bank statements fall back to the built-in rules.

Paystack setup: set `PAYSTACK_SECRET_KEY`, and in the Paystack dashboard set the webhook URL to `<APP_URL>/api/paystack/webhook` (for example `https://www.annastacia.dev/tally/api/paystack/webhook`). After checkout, Paystack returns the user to `/api/paystack/callback`, which verifies the payment. The webhook verifies it too, and credits are added once per payment, whichever arrives first. Credits are only added after Paystack's verify API confirms the full amount was paid in KES.

## Notes and limits of this first version

- Inbox scans run in the background. Starting one saves the matching email ids on the scan; each request reads them 40 at a time for about three and a half minutes, then hands the rest to a fresh request (`/api/scan/continue`, signed with `AUTH_SECRET`). A scan whose request dies is picked up again when Sources is opened, or by the daily cron. A notification is sent when a long scan finishes.
- Exchange rates live in the `ExchangeRate` table (KES per unit of each currency). The free [ExchangeRate-API](https://www.exchangerate-api.com) feed (open.er-api.com) refreshes it every 12 hours. To pin a rate, set it on its row and mark the row `manual`; the feed leaves manual rows alone. Totals convert everything to KES.
- Locked statement PDFs (Safaricom sends the M-Pesa password by SMS) open with the password typed next to the file. The password is only used to read the file and is never stored.
- One-off purchases can be edited, recategorised or removed from Home. Removed ones stay hidden, so a rescan does not add them back.
- Logos come from Google's favicon service when the domain is known, with a coloured initial as fallback.

## Later

- **Forwarding address**: each user gets a unique address and auto-forwards receipts to it, so other people can use Tally without Google's restricted-scope review.

## Project layout

```
src/
  app/                 pages (landing, dashboard, review, sources), server actions, API routes
  components/          UI pieces (logo, chart, nav, forms)
  lib/
    cycles.ts          cycle inference, next renewal, possibly cancelled
    extract.ts         Claude extraction + rule-based fallback
    gmail.ts           read-only Gmail client
    mpesa.ts           statement parsing + recurring detection
    pipeline.ts        sources -> charges -> subscriptions
    reminders.ts       daily reminder job + Brevo
  fixtures/            demo inbox and sample M-Pesa and bank statements
prisma/schema.prisma   data model
```
