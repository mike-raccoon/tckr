# tckr.trade

Власний графічний термінал: графіки Binance (крипта, EURUSDT), індикатори, малювання, алерти.
Один статичний файл `index.html`, без збірки. Деплой: Cloudflare Pages.

## Environments

| Branch | URL | Database |
|---|---|---|
| `dev` | https://dev.tckr.trade (admin: https://dev.tckr.trade/admin/) | D1 `tckr-dev` (Preview bindings) |
| `main` | https://tckr.trade, admin: https://admin.tckr.trade | D1 `tckr-prod` (Production bindings) |

All new work lands on `dev` first. After review: `git checkout main && git merge --ff-only dev && git push`.
Dev hosts send `X-Robots-Tag: noindex`, serve a disallow-all robots.txt and never load GTM.

## Backend (Cloudflare Pages Functions + D1)

- `functions/_middleware.js` — host routing (admin host → `/admin/`), noindex on dev, hides source folders.
- `functions/api/[[path]].js` → `server/api.js` — auth (magic link via Brevo, Google OAuth + PKCE), sessions, state sync, GDPR (export, delete, consents), first-party analytics; `server/admin.js` — admin CRUD + stats.
- Schema: `migrations/0001_init.sql` (apply in the D1 console for each database).

Pages settings → Variables and secrets (set separately for Production and Preview):

| Name | Type | Example |
|---|---|---|
| `DB` | D1 binding | `tckr-prod` / `tckr-dev` |
| `ADMIN_EMAILS` | text | super-user emails, comma-separated |
| `MAIL_FROM` | text | `login@tckr.trade` |
| `GOOGLE_CLIENT_ID` | text | from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | secret | from Google Cloud Console |
| `BREVO_API_KEY` | secret | from Brevo → SMTP & API |

Local: `wrangler pages dev . --d1 DB=<id> --binding MAIL_PROVIDER=log --binding DEV_ECHO_LINK=1 --binding ADMIN_EMAILS=you@example.com`.
