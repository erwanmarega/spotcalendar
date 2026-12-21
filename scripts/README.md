# Standalone deployment

Run `npm ci` and `npm run package` from the repository root with Node 22+, npm and zip installed. Supply only public build-time values to Vite. The script builds the client in a temporary directory, derives the server lockfile offline and checks it with a production dry run before replacing `spotcalendar.zip`.

Extract the archive into a fresh application directory. Run `npm ci --omit=dev` on the target platform so that SQLite native bindings match the runtime. Configure production environment variables and a persistent writable `DATA_DIR` outside the application directory. Back up the database before the first start. Startup clears stored refresh tokens for users without active notifications. Run `npm start` with `NODE_ENV=production`.

## Production checklist

- Deploy the client and API together. The client calls `/api/oauth/start` before redirecting to Spotify. Use the same HTTPS site for both and route each login to the same Node process for up to ten minutes. Restarting that process requires starting any unfinished login again.
- Set `SERVER_URL` to the exact frontend origin without a trailing slash. Set `API_PUBLIC_URL` when email links need a different API origin. The server expects one trusted reverse proxy.
- Match `SPOTIFY_CLIENT_ID` and `REDIRECT_URI` to the build's `VITE_SPOTIFY_CLIENT_ID` and `VITE_REDIRECT_URI`. Keep `SPOTIFY_CLIENT_SECRET` on the server.
- Keep the existing `ENCRYPTION_SECRET` (64 hex characters) to read stored tokens. Use an independent random `UNSUBSCRIBE_SECRET` of at least 32 characters. Changing it invalidates existing unsubscribe links. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for email delivery.
- Check login, token refresh, notification opt-in and unsubscribe with a test account after deployment. The Spotify queue and HTTP rate limits apply per process.
