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
    db.prepare('INSERT INTO users (user_id, email, refresh_token) VALUES (?, ?, ?)')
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
