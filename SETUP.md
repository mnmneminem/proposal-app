# Other Half setup

Other Half uses Neon Postgres, private Neon Object Storage, Neon Realtime, an authenticated Neon Function for note suggestions, and the Neon AI Gateway. The project is linked to `soft-paper-44237125`, branch `production`, in `aws-eu-central-1` with PostgreSQL 18. No credentials are committed; `.neon` and `.env.local` are ignored by Git.

## Local development

Requirements: Node.js 20.9+ and npm. The Neon CLI is already installed and authenticated for this project.

```powershell
neon env pull
npm install
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. Camera access works on `localhost` or HTTPS. For a fresh checkout, link the same project and branch with `neon link --project-id soft-paper-44237125 --branch production`, then run `neon env pull`.

The CLI supplies the Neon-managed values in `.env.local`. Set the remaining app values there: `APP_URL=http://localhost:3000`, `NEON_STORAGE_BUCKET=uploads`, and private values for `SESSION_TOKEN_SECRET`, `CRON_SECRET`, and `OTHER_HALF_FUNCTION_SECRET`. Generate each secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Use at least 32 random bytes for each. Keep the same `OTHER_HALF_FUNCTION_SECRET` in the Neon Function deployment and the Next.js server environment. To deploy function changes, run `neon deploy --env .env.local`; `neon dev` runs the declared function locally. AI note suggestions require prepaid Neon AI Gateway credits. The app sends only a fixed generic prompt—not a name, message, or photo—to the model.

## Neon services and database

`neon.ts` declares a private `uploads` bucket, Realtime, AI Gateway, and the `suggestnote` Function. The Function is protected by a shared secret and is called only from the Next.js server. Neon-managed `AWS_*`, `NEON_REALTIME_*`, `NEON_AI_GATEWAY_*`, branch, and Postgres variables are pulled by `neon env pull`; never expose secret values with a `NEXT_PUBLIC_` prefix.

The app uses pooled `DATABASE_URL` through a small `pg` Pool for requests. Drizzle migrations prefer `DATABASE_URL_UNPOOLED` so schema changes use a direct connection:

```powershell
npm run db:migrate
```

Photo uploads are streamed through authorized server routes to the private Neon bucket. Objects are addressed by keys, not public URLs; media routes verify the viewer's session cookie before returning any bytes. Uploads are limited to 3 MB and decoded before storage.

Realtime subscriptions use a server-sealed, session-scoped query. The API checks the existing HttpOnly creator/partner cookie before issuing a short-lived query capability; the browser receives only the Realtime URL and sealed query. The waiting room refreshes session details on database changes and retains a slower polling fallback.

Completed and incomplete sessions are retained for 30 days. Vercel calls `/api/cron/cleanup` daily with `Authorization: Bearer <CRON_SECRET>`, removes expired private objects, then cascades their database rows. If storage deletion fails, database records remain so the next run can retry.

## GitHub and Vercel

1. Review `git status` before staging. This checkout began with a pre-existing deletion of `README.md`; `SETUP.md` intentionally documents setup without restoring it.
2. Push the repository to GitHub. If `origin` is already configured, keep its existing URL:

   ```powershell
   git remote -v
   git add .gitignore .env.example package.json package-lock.json next.config.ts postcss.config.mjs tsconfig.json drizzle.config.ts vitest.config.ts vercel.json neon.ts functions src drizzle tests SETUP.md "don't post me"
   git commit -m "Build Other Half photobooth"
   git push -u origin main
   ```

   Otherwise add the GitHub URL first with `git remote add origin https://github.com/OWNER/REPOSITORY.git`.
3. In Vercel, import the GitHub repository. Keep the Next.js preset and build command `npm run build`.
4. Add these values in Vercel Project Settings → Environment Variables for Production (and Preview if those deployments use the same Neon branch):
   - `DATABASE_URL` (pooled Neon connection string)
   - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, and `NEON_STORAGE_BUCKET=uploads`
   - `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`, `NEON_BRANCH_ID`, and `NEON_FUNCTION_HOST_SUFFIX`
   - `OTHER_HALF_FUNCTION_SECRET` (the same secret used when `neon deploy --env .env.local` deployed the function)
   - `APP_URL` (production HTTPS origin), `SESSION_TOKEN_SECRET`, and `CRON_SECRET`

   Do not add any of these under `NEXT_PUBLIC_*`. `NEON_AI_GATEWAY_TOKEN` is held by Neon Functions and does not belong in Vercel. The AI Gateway will return a clear unavailable message until the Neon account has credits.
5. Deploy from Vercel, then apply migrations from a trusted local shell linked to `production` with `neon env pull` and `npm run db:migrate`. This uses the direct Neon connection from `.env.local`. Do not run destructive schema pushes against production.
6. Confirm the daily cron from `vercel.json` is present and test the creator → share link → partner on a second device → completed strip flow over HTTPS. Webcam access is required for the manual two-device camera test.

## Checks

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

The build and unit tests need no Neon credentials. Database migrations, private media access, AI suggestions, live updates, and the complete session flow use the configured Neon services.
