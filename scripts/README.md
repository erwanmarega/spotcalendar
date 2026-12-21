# Standalone deployment

Run `npm ci` and `npm run package` from the repository root with Node 22+, npm and zip installed. Supply only public build-time values to Vite. The script builds the client in a temporary directory, derives the server lockfile offline and checks it with a production dry run before replacing `spotcalendar.zip`.

Extract the archive into a fresh application directory. Run `npm ci --omit=dev` on the target platform so that SQLite native bindings match the runtime. Configure production environment variables and a persistent writable `DATA_DIR` outside the application directory. Back up the database before the first start. Startup clears stored refresh tokens for users without active notifications. Run `npm start` with `NODE_ENV=production`.

## Production checklist

- Deploy the client and API together. The client calls `/api/oauth/start` before redirecting to Spotify. Use the same HTTPS site for both and route each login to the same Node process for up to ten minutes. Restarting that process requires starting any unfinished login again.
- Set `SERVER_URL` to the exact frontend origin without a trailing slash. Set `API_PUBLIC_URL` when email links need a different API origin. The server expects one trusted reverse proxy.
- Match `SPOTIFY_CLIENT_ID` and `REDIRECT_URI` to the build's `VITE_SPOTIFY_CLIENT_ID` and `VITE_REDIRECT_URI`. Keep `SPOTIFY_CLIENT_SECRET` on the server.
- Keep the existing `ENCRYPTION_SECRET` (64 hex characters) to read stored tokens. Use an independent random `UNSUBSCRIBE_SECRET` of at least 32 characters. Changing it invalidates existing unsubscribe links. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for email delivery.
- Check login, token refresh, notification opt-in and unsubscribe with a test account after deployment. The Spotify queue and HTTP rate limits apply per process.

## Backups

The server sends an encrypted nightly copy of the SQLite database to an S3-compatible bucket (Cloudflare R2). The feature is disabled, with a single warning, until all variables below are set. In production, startup warns when they are incomplete.

- `BACKUP_S3_ENDPOINT`: S3 endpoint, for example `https://<account>.r2.cloudflarestorage.com`.
- `BACKUP_S3_BUCKET`: bucket name.
- `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY`: an access key limited to that bucket (object read and write).
- `BACKUP_ENCRYPTION_KEY`: 64 hex characters, independent from `ENCRYPTION_SECRET` (startup rejects identical values). Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Losing this key makes every backup unreadable, so store it outside Railway too.

**Schedule and retention.** A consistent snapshot is taken every day at 03:30 Paris time, gzipped and encrypted with AES-256-GCM. It is stored as `daily/YYYY-MM-DD.sqlite.gz.enc`. On Mondays (Paris date) a copy is also stored as `weekly/YYYY-MM-DD.sqlite.gz.enc`. The 7 newest daily and 4 newest weekly objects are kept. Older ones are deleted.

**Check the setup.** From the Railway console of the service, run `node scripts/backupNow.js`. It prints the resolved database path and the row counts of `users` and `guest_subscriptions`, uploads one backup and prints the object key and size. It exits with code 2 if some retention deletions failed.

**Safeguards.** A backup is refused when its encrypted size is under 50% of the latest `daily/` object, which usually means the wrong or an empty database is being saved. Set `BACKUP_ALLOW_SHRINK=1` for one run to override it after a legitimate large purge. In production, backups are refused when `DATA_DIR` is unset. Each object key is authenticated inside the encryption (AAD), so renaming or copying an object makes it unreadable on purpose. Restore using the original key name. Failed retention deletions are logged as a partial failure.

**List and restore.** `node scripts/restoreBackup.js --list` prints the available keys with size and date. `node scripts/restoreBackup.js <key> <outputPath>` downloads, decrypts and decompresses a backup to a new file, then runs `PRAGMA integrity_check` on it. If the check is not `ok`, the restored file is deleted and the command exits with code 3 (any other failure exits with code 1). It refuses to overwrite an existing file, any file whose name starts with `spotcalendar.db`, or the live database (symlinks are resolved), and never touches the live database.

**Manual swap.**

1. Restore into a temporary path, for example `/tmp/restored.db`, and check that `integrity_check` prints `ok`.
2. Stop the service.
3. Keep a copy of the current `spotcalendar.db` from `DATA_DIR`.
4. Replace `spotcalendar.db` with the restored file and delete any stale `spotcalendar.db-wal` and `spotcalendar.db-shm` files.
5. Start the service and check login and a recap.
