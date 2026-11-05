# Vercel deployment

Production: https://lelekanotes.vercel.app

The Vite frontend is served by Vercel. `/api/*` and `/p/*` are routed to
`api/index.mjs`, which uses a shared Turso database over HTTPS. Local development
and the CLI continue using local SQLite. Production never uses a temporary SQLite
file or includes `.leleka` in the deployment.

## Configuration

Required production environment variables in Vercel:

- `APP_URL=https://lelekanotes.vercel.app`
- `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, provided by the Turso integration.
- Optional `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable Google login.

For Google, add this exact authorized redirect URI in Google Cloud Console:
`https://lelekanotes.vercel.app/api/auth/google/callback`.
Google login stays disabled until both credentials are configured. Email/password
registration works independently. Email verification and password recovery are not
implemented in this MVP.

Turso uses the Starter plan ($0/month at provisioning) in Dublin; the Vercel
function also runs in `dub1`. Database tables are created idempotently at startup.
Account creation is transactional; document updates use an atomic revision check;
login limits are shared across function instances; OAuth state is consumed atomically.

Production workspace requests are limited to 4 MiB, below Vercel's function payload
limit. Local requests retain the 20 MiB limit. The database and session secrets are
server-only and never use `VITE_` variables.

## Redeploy

```powershell
npm ci
npm test
npm run build
npm run test:e2e
npx vercel deploy --prod
```

The Vercel project is connected to `sekhvolodymyr/LelekaNotes` on GitHub.
Changes pushed to the production branch trigger deployments. Preview deployments
have no database credentials by default; provision a separate database before
enabling their API. Do not share the production database with untrusted previews.

`.env*`, `.vercel`, `.leleka`, and SQLite/backup files are excluded from deployment
or Git. Keep real credentials in Vercel environment settings. Never commit them.

The cloud database starts empty. Existing local accounts and diary files are not
uploaded automatically. To move journal content, export a backup locally, create
the intended cloud account, import the backup, and explicitly synchronize it.

Verified on production: registration, Secure/HttpOnly session cookie, workspace
write, rejection of stale revisions, logout revocation, login, and persisted data.
Only the temporary verification account was removed after checking these flows.
