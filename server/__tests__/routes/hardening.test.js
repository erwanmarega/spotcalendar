import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createRequire } from 'module';
import os from 'os';
import fs from 'fs';
import path from 'path';

// CJS modules use require('axios'): stub the network via the shared adapter.
const require = createRequire(import.meta.url);
const axios = require('axios');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-test-'));
process.env.SPOTIFY_CLIENT_ID = 'test-client-id';
process.env.SPOTIFY_CLIENT_SECRET = 'test-client-secret';
process.env.REDIRECT_URI = 'http://localhost/cb';
process.env.ENCRYPTION_SECRET = 'b'.repeat(64);
process.env.NODE_ENV = 'test';

const db = require('../../db.js');
const { decrypt, encrypt } = require('../../utils/tokenCrypto.js');
const service = require('../../services/spotifyService.js');
const spotifyRouter = require('../../routes/spotify.js');
const emailRouter = require('../../routes/email.js');
const authRouter = require('../../routes/auth.js');

const originalAdapter = axios.defaults.adapter;
let calls;
let handler;

const ok = (data) => ({ status: 200, data, headers: {} });

beforeEach(() => {
  calls = [];
  handler = async () => ok({});
  service.__resetResultCache();
  axios.defaults.adapter = async (config) => {
    calls.push({ url: config.url, method: (config.method || 'get').toLowerCase(), timeout: config.timeout });
    const out = await handler(config);
    if (out instanceof Error) throw out;
    return { statusText: '', config, ...out };
  };
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
});

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', authRouter);
  app.use('/api', spotifyRouter);
  app.use('/api', emailRouter);
  return app;
}

function httpError(status, data = {}) {
  const err = new Error(`HTTP ${status}`);
  err.response = { status, data, headers: {} };
  err.isAxiosError = true;
  return err;
}

function artists(n) {
  return Array.from({ length: n }, (_, i) => ({ id: `art${i}`, name: `Artist ${i}` }));
}

// Followed artists, no recent listening, artist albums delegated to `albums`
function spotifyHandler(followed, albums = () => ok({ items: [] })) {
  return async (config) => {
    const url = config.url;
    if (url.includes('/me/following')) return ok({ artists: { items: followed, next: null } });
    if (url.includes('/recently-played')) return ok({ items: [] });
    if (url.includes('/albums')) return albums(config);
    if (url.includes('/me/top/artists')) return ok({ items: [] });
    if (url.includes('/browse/new-releases')) return ok({ albums: { items: [] } });
    return ok({});
  };
}

describe('POST /api/test-email', () => {
  it('is no longer reachable with GET', async () => {
    const res = await request(createApp()).get('/api/test-email').set('Cookie', ['access_token=t']);
    expect(res.status).toBe(404);
  });

  it('requires an access token', async () => {
    const res = await request(createApp()).post('/api/test-email');
    expect(res.status).toBe(401);
  });

  it('returns a generic error without leaking details', async () => {
    handler = async () => httpError(500, { secret: 'boom-detail' });
    const res = await request(createApp()).post('/api/test-email').set('Cookie', ['access_token=t']);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Erreur lors de l’envoi de l’email de test' });
  });
});

describe('GET /api/spotify/:path', () => {
  it('rejects paths longer than 200 characters', async () => {
    const res = await request(createApp())
      .get(`/api/spotify/me/${'a'.repeat(250)}`)
      .set('Cookie', ['access_token=t']);
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('missed-releases / smart-releases', () => {
  it('returns 503 when Spotify answers 429 and stops issuing calls', async () => {
    handler = spotifyHandler(artists(100), () => httpError(429));
    const res = await request(createApp()).get('/api/missed-releases').set('Cookie', ['access_token=t429']);
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('Spotify est très sollicité, réessaie dans un instant');
    const albumCalls = calls.filter((c) => c.url.includes('/albums'));
    expect(albumCalls.length).toBeLessThanOrEqual(5);
  });

  it('serves a second call from the per-token cache', async () => {
    handler = spotifyHandler(artists(3));
    const app = createApp();
    const a = await request(app).get('/api/missed-releases').set('Cookie', ['access_token=cache1']);
    const n = calls.length;
    const b = await request(app).get('/api/missed-releases').set('Cookie', ['access_token=cache1']);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(calls.length).toBe(n);

    await request(app).get('/api/missed-releases').set('Cookie', ['access_token=other']);
    expect(calls.length).toBeGreaterThan(n);
  });

  it('dedupes concurrent computations for the same token', async () => {
    handler = spotifyHandler(artists(2));
    const app = createApp();
    await Promise.all([
      request(app).get('/api/smart-releases').set('Cookie', ['access_token=same']),
      request(app).get('/api/smart-releases').set('Cookie', ['access_token=same']),
    ]);
    expect(calls.filter((c) => c.url.includes('/me/following'))).toHaveLength(1);
  });

  it('caps concurrency at 5 and followed artists at 500, with timeouts', async () => {
    let active = 0;
    let peak = 0;
    handler = spotifyHandler(artists(50), async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return ok({ items: [] });
    });
    await service.computeMissedReleases('tok');
    expect(peak).toBeLessThanOrEqual(5);
    expect(peak).toBeGreaterThan(1);
    expect(calls.every((c) => c.timeout === 10000)).toBe(true);
  });

  it('caps followed artists at 500', async () => {
    let page = 0;
    handler = async (config) => {
      if (config.url.includes('/me/following')) {
        const items = Array.from({ length: 50 }, (_, i) => ({ id: `p${page}-${i}`, name: 'x' }));
        page++;
        return ok({ artists: { items, next: 'https://api.spotify.com/v1/me/following?after=x' } });
      }
      return ok({});
    };
    const list = await service.fetchAllFollowedArtists('tok');
    expect(list).toHaveLength(500);
    expect(page).toBe(10);
  });
});

describe('POST /api/refresh-token', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM users').run();
    db.prepare('INSERT INTO users (user_id, email, refresh_token, email_notifications) VALUES (?, ?, ?, 1)')
      .run('user1', 'u@example.com', encrypt('old-refresh'));
  });

  it('updates the stored refresh token when Spotify rotates it', async () => {
    handler = async (config) => {
      if (config.url.includes('accounts.spotify.com')) {
        return ok({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 });
      }
      if (config.url.endsWith('/v1/me')) return ok({ id: 'user1' });
      return ok({});
    };
    const res = await request(createApp()).post('/api/refresh-token').set('Cookie', ['refresh_token=old-refresh']);
    expect(res.status).toBe(200);
    const row = db.prepare('SELECT refresh_token FROM users WHERE user_id = ?').get('user1');
    expect(decrypt(row.refresh_token)).toBe('new-refresh');
    expect(calls.find((c) => c.url.endsWith('/v1/me')).timeout).toBe(10000);
  });

  it('still succeeds when the DB sync fails', async () => {
    handler = async (config) => {
      if (config.url.includes('accounts.spotify.com')) {
        return ok({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 });
      }
      return httpError(500);
    };
    const res = await request(createApp()).post('/api/refresh-token').set('Cookie', ['refresh_token=old-refresh']);
    expect(res.status).toBe(200);
    const row = db.prepare('SELECT refresh_token FROM users WHERE user_id = ?').get('user1');
    expect(decrypt(row.refresh_token)).toBe('old-refresh');
  });
});

describe('Notification consent and token retention', () => {
  const row = () => db.prepare("SELECT * FROM users WHERE user_id = 'subscriber'").get();
  const preferences = (enabled) => request(createApp()).post('/api/email-preferences')
    .set('Cookie', ['access_token=access', 'refresh_token=refresh']).send({ enabled });

  beforeEach(() => {
    db.prepare('DELETE FROM users').run();
    db.prepare("INSERT INTO users (user_id, email, refresh_token) VALUES ('subscriber', 'test@example.com', '')").run();
    handler = async (config) => {
      if (config.url.includes('accounts.spotify.com')) return ok({ access_token: 'fresh', refresh_token: 'rotated' });
      if (config.url.endsWith('/v1/me')) return ok({ id: 'subscriber' });
      if (config.url.includes('following')) return ok({ artists: { items: [] } });
      return ok({ items: [] });
    };
  });

  it('stores only an encrypted matching refresh token and clears it on opt-out', async () => {
    const response = await preferences(true);
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie'].join()).toContain('refresh_token=rotated');
    expect(row().refresh_token).toMatch(/^enc:/);
    expect(decrypt(row().refresh_token)).toBe('rotated');
    expect(calls.every((call) => call.timeout === 10000)).toBe(true);
    expect((await preferences(false)).status).toBe(200);
    expect(row()).toMatchObject({ refresh_token: '', email_notifications: 0 });
  });

  it('rejects refresh credentials from a different account', async () => {
    handler = async (config) => config.url.includes('accounts.spotify.com')
      ? ok({ access_token: 'different' })
      : ok({ id: config.headers.Authorization === 'Bearer access' ? 'subscriber' : 'other' });
    expect((await preferences(true)).status).toBe(403);
    expect(row()).toMatchObject({ refresh_token: '', email_notifications: 0 });
  });

  it('does not re-enable consent when a disable completes during verification', async () => {
    const started = Promise.withResolvers();
    const delayed = Promise.withResolvers();
    handler = ({ url }) => {
      if (url.includes('accounts.spotify.com')) {
        started.resolve();
        return delayed.promise;
      }
      return ok({ id: 'subscriber' });
    };
    const pending = preferences(true).then(response => response.status);
    await started.promise;
    expect((await preferences(false)).status).toBe(200);
    delayed.resolve(ok({ access_token: 'fresh' }));
    expect(await pending).toBe(409);
    expect(row()).toMatchObject({ refresh_token: '', email_notifications: 0, consent_revision: 1 });
  });

  it('removes credentials on signed unsubscribe', async () => {
    process.env.UNSUBSCRIBE_SECRET = 'u'.repeat(32);
    db.prepare('UPDATE users SET email_notifications = 1, refresh_token = ?').run(encrypt('refresh'));
    const token = require('../../services/emailService').generateUnsubscribeToken('subscriber');
    await request(createApp()).post(`/api/unsubscribe/${token}`).expect(200);
    expect(row()).toMatchObject({ refresh_token: '', email_notifications: 0 });
  });

  const cron = require('node-cron');
  const schedule = cron.schedule;
  let runWeeklyEmail;
  try {
    cron.schedule = () => {};
    ({ runWeeklyEmail } = require('../../jobs/weeklyEmail'));
  } finally {
    cron.schedule = schedule;
  }

  it('claims once across overlapping runs and persists rotated tokens', async () => {
    db.prepare('UPDATE users SET email_notifications = 1, refresh_token = ?').run(encrypt('refresh'));
    await Promise.all([runWeeklyEmail(), runWeeklyEmail()]);
    await runWeeklyEmail();
    expect(calls.filter(({ url }) => url.includes('accounts.spotify.com'))).toHaveLength(1);
    expect(decrypt(row().refresh_token)).toBe('rotated');
    expect(row().last_email_sent).toBeTruthy();
  });

  it('drops revoked tokens and releases failed claims', async () => {
    db.prepare('UPDATE users SET email_notifications = 1, refresh_token = ?').run(encrypt('refresh'));
    handler = async () => httpError(400, { error: 'invalid_grant' });
    await runWeeklyEmail();
    expect(row()).toMatchObject({ refresh_token: '', email_notifications: 0, last_email_sent: null });
  });
});

describe('Spotify transport', () => {
  const { createSpotifyHttp } = require('../../utils/spotifyHttp');

  it('shares bounded FIFO capacity between GET and token requests', async () => {
    const http = createSpotifyHttp(1, 2, 1000);
    let release;
    handler = ({ url }) => url === '/first' ? new Promise((resolve) => {
      release = () => resolve(ok({}));
    }) : ok({});
    const first = http.get('/first');
    const second = http({ method: 'post', url: '/second' });
    const third = http.get('/third');
    await expect(http.get('/overflow')).rejects.toMatchObject({ status: 503 });
    expect(calls.map(c => c.url)).toEqual(['/first']);
    release();
    await Promise.all([first, second, third]);
    expect(calls.map(c => c.url)).toEqual(['/first', '/second', '/third']);
  });

  it('drops timed-out requests and releases capacity after failures', async () => {
    const http = createSpotifyHttp(1, 1, 5);
    let release;
    handler = () => new Promise(resolve => { release = () => resolve(httpError(500)); });
    const first = http.get('/first');
    await expect(http.get('/expired')).rejects.toMatchObject({ status: 503 });
    release();
    await expect(first).rejects.toThrow();
    handler = () => ok({});
    await http.get('/next');
    expect(calls.map(c => c.url)).toEqual(['/first', '/next']);
  });

  it('uses confidential credentials only on invalid_client, never invalid_grant', async () => {
    const credentials = [];
    handler = ({ data }) => {
      credentials.push(new URLSearchParams(data).has('client_secret'));
      return credentials.length === 1 ? httpError(401, { error: 'invalid_client' }) : ok({ access_token: 'ok' });
    };
    await service.refreshSpotifyToken('legacy');
    expect(credentials).toEqual([false, true]);
    handler = () => httpError(400, { error: 'invalid_grant' });
    await expect(service.refreshSpotifyToken('revoked')).rejects.toThrow();
    expect(calls).toHaveLength(3);
  });
});
