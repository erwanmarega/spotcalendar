import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRequire } from 'module';

// The services use require('axios') (CJS instance). vi.mock does not reach it,
// so we stub the network layer through the shared instance's adapter instead.
const require = createRequire(import.meta.url);
const axios = require('axios');

process.env.SPOTIFY_CLIENT_ID = 'test-client-id';
process.env.SPOTIFY_CLIENT_SECRET = 'test-client-secret';
process.env.NODE_ENV = 'test';

const { default: publicRouter } = await import('../../routes/public.js');
const catalog = require('../../services/catalogService.js');

const originalAdapter = axios.defaults.adapter;
let handler;
let calls;

function installAdapter() {
  axios.defaults.adapter = async (config) => {
    const url = config.url;
    const method = (config.method || 'get').toLowerCase();
    const params = config.params || {};
    calls.push({ url, method, params, headers: config.headers });
    let out;
    if (url.includes('accounts.spotify.com')) {
      out = await handler.token(config);
    } else {
      out = await handler.get(url, params, config);
    }
    if (out instanceof Error) throw out;
    return { status: 200, statusText: '', headers: {}, config, ...out };
  };
}

const ok = (data, headers = {}) => ({ status: 200, data, headers });
const st = (status, data = {}, headers = {}) => ({ status, data, headers });

const id = (n) => String(n).padStart(22, 'a').slice(-22).replace(/[^A-Za-z0-9]/g, 'a');
const ID1 = 'A'.repeat(22);
const ID2 = 'B'.repeat(22);
const spotifyCalls = () => calls.filter((c) => c.url.includes('api.spotify.com'));
const tokenCalls = () => calls.filter((c) => c.url.includes('accounts.spotify.com'));

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', publicRouter);
  return app;
}

function isoDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function album(over = {}) {
  return {
    id: 'alb1',
    name: 'Album',
    album_type: 'album',
    album_group: 'album',
    release_date: isoDaysAgo(5),
    artists: [{ id: ID1, name: 'Artist A' }],
    images: [{ url: 'http://img/1' }],
    external_urls: { spotify: 'http://sp/alb1' },
    ...over,
  };
}

beforeEach(() => {
  catalog.__resetCaches();
  calls = [];
  handler = {
    token: async () => ok({ access_token: 'tok-1', expires_in: 3600 }),
    get: async () => st(500),
  };
  installAdapter();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
  delete process.env.LASTFM_API_KEY;
});

describe('GET /api/public/search', () => {
  const artistItem = {
    id: ID1,
    name: 'Rosalía',
    images: [{ url: 'u1' }, { url: 'u2' }],
    genres: ['pop'],
    external_urls: { spotify: 'http://sp/a' },
    followers: { total: 5 },
    popularity: 80,
  };

  it('returns trimmed ArtistDTOs with max one image and no extra fields', async () => {
    handler.get = async () => ok({ artists: { items: [artistItem, null, { name: 'noid' }] } });
    const res = await request(createApp()).get('/api/public/search').query({ q: '  rosalia  ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      artists: [
        { id: ID1, name: 'Rosalía', images: [{ url: 'u1' }], genres: ['pop'], external_urls: { spotify: 'http://sp/a' } },
      ],
    });
    expect(spotifyCalls()[0].params.q).toBe('rosalia');
    expect(spotifyCalls()[0].headers.Authorization || spotifyCalls()[0].headers.get?.('Authorization')).toBe('Bearer tok-1');
  });

  it('defaults missing images/genres/url', async () => {
    handler.get = async () => ok({ artists: { items: [{ id: ID1, name: 'X' }] } });
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.body.artists[0]).toEqual({ id: ID1, name: 'X', images: [], genres: [], external_urls: { spotify: '' } });
  });

  it.each([
    ['missing q', ''],
    ['blank q', '?q=%20%20'],
    ['too long q', `?q=${'a'.repeat(101)}`],
    ['array q', '?q=a&q=b'],
  ])('returns 400 for %s', async (_n, qs) => {
    const res = await request(createApp()).get(`/api/public/search${qs}`);
    expect(res.status).toBe(400);
    expect(spotifyCalls()).toHaveLength(0);
  });

  it('accepts a 100-char query', async () => {
    handler.get = async () => ok({ artists: { items: [] } });
    const res = await request(createApp()).get(`/api/public/search?q=${'a'.repeat(100)}`);
    expect(res.status).toBe(200);
  });

  it('caches searches case-insensitively', async () => {
    handler.get = async () => ok({ artists: { items: [artistItem] } });
    await request(createApp()).get('/api/public/search?q=Rosalia');
    await request(createApp()).get('/api/public/search?q=rosalia');
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('returns 502 with generic error and no leaks on upstream failure', async () => {
    handler.get = async () => st(500, { error: 'boom' });
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(502);
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/tok-1|test-client-secret|stack/i);
    expect(res.body.error).toBe('Service Spotify indisponible');
  });

  it('returns 502 on network error', async () => {
    handler.get = async () => Object.assign(new Error('ECONNRESET'), { code: 'ECONNRESET' });
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNRESET/);
  });

  it('returns 502 when token fetch fails', async () => {
    handler.token = async () => Object.assign(new Error('bad creds'), { code: 'X' });
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toMatch(/bad creds|test-client-secret/);
  });
});

describe('Spotify token handling', () => {
  it('fetches the token once and reuses it across calls', async () => {
    handler.get = async () => ok({ artists: { items: [] } });
    const app = createApp();
    await request(app).get('/api/public/search?q=a');
    await request(app).get('/api/public/search?q=b');
    await request(app).get('/api/public/search?q=c');
    expect(tokenCalls()).toHaveLength(1);
    expect(spotifyCalls()).toHaveLength(3);
  });

  it('shares one token fetch across concurrent requests', async () => {
    handler.get = async () => ok({ artists: { items: [] } });
    const app = createApp();
    await Promise.all(['a', 'b', 'c'].map((q) => request(app).get(`/api/public/search?q=${q}`)));
    expect(tokenCalls()).toHaveLength(1);
  });

  it('refreshes the token and retries once on 401', async () => {
    let n = 0;
    handler.token = async () => ok({ access_token: `tok-${++n}`, expires_in: 3600 });
    handler.get = async (_u, _p, config) => {
      const auth = config.headers.Authorization || config.headers.get('Authorization');
      return auth === 'Bearer tok-1' ? st(401) : ok({ artists: { items: [] } });
    };
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(200);
    expect(tokenCalls()).toHaveLength(2);
    expect(spotifyCalls()).toHaveLength(2);
  });

  it('gives up with 502 after a second 401', async () => {
    handler.get = async () => st(401);
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(502);
    expect(spotifyCalls()).toHaveLength(2);
  });

  it('returns 503 on 429 and fails fast during the cooldown', async () => {
    let n = 0;
    handler.get = async () => (++n === 1 ? st(429, {}, { 'retry-after': '2' }) : ok({ artists: { items: [] } }));
    const app = createApp();
    const r1 = await request(app).get('/api/public/search?q=x');
    expect(r1.status).toBe(503);
    const r2 = await request(app).get('/api/public/search?q=y');
    expect(r2.status).toBe(503);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('resumes calling Spotify once the cooldown has elapsed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      let n = 0;
      handler.get = async () => (++n === 1 ? st(429, {}, { 'retry-after': '1' }) : ok({ artists: { items: [] } }));
      const app = createApp();
      expect((await request(app).get('/api/public/search?q=x')).status).toBe(503);
      vi.setSystemTime(Date.now() + 1500);
      expect((await request(app).get('/api/public/search?q=y')).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes a timeout to upstream calls and maps a timeout to 502', async () => {
    let seen;
    handler.get = async (_u, _p, config) => {
      seen = config.timeout;
      const e = new Error('timeout of 8000ms exceeded');
      e.code = 'ECONNABORTED';
      return e;
    };
    const res = await request(createApp()).get('/api/public/search?q=x');
    expect(res.status).toBe(502);
    expect(seen).toBe(8000);
  });

  it('shares one upstream call between concurrent identical searches', async () => {
    handler.get = async () => {
      await new Promise((r) => setTimeout(r, 20));
      return ok({ artists: { items: [] } });
    };
    const app = createApp();
    const [a, b] = await Promise.all([
      request(app).get('/api/public/search?q=same'),
      request(app).get('/api/public/search?q=same'),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('returns 503 from releases when every fetch hit the cooldown', async () => {
    handler.get = async () => st(429, {}, { 'retry-after': '1' });
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: [ID1, ID2] });
    expect(res.status).toBe(503);
  });
});

describe('POST /api/public/releases', () => {
  it.each([
    ['missing body', undefined],
    ['non-array', { artistIds: ID1 }],
    ['empty array', { artistIds: [] }],
    ['invalid id', { artistIds: [ID1, 'short'] }],
    ['non-string id', { artistIds: [123] }],
    ['id with symbols', { artistIds: ['!'.repeat(22)] }],
    ['201 ids', { artistIds: Array.from({ length: 201 }, (_, i) => `${'a'.repeat(21)}${String.fromCharCode(97 + (i % 26))}` + '') }],
  ])('returns 400 for %s', async (_n, body) => {
    const req = request(createApp()).post('/api/public/releases');
    const res = await (body === undefined ? req : req.send(body));
    expect(res.status).toBe(400);
    expect(spotifyCalls()).toHaveLength(0);
  });

  it('accepts exactly 200 ids', async () => {
    handler.get = async () => ok({ items: [] });
    const ids = Array.from({ length: 200 }, (_, i) => `${String(i).padStart(22, 'x')}`);
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: ids });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ releases: [] });
  });

  it('filters to the last 3 months, sorts desc and handles partial dates', async () => {
    const d = new Date();
    const thisYear = String(d.getFullYear());
    const thisMonth = `${thisYear}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    handler.get = async (url) => {
      if (url.includes(ID1)) {
        return ok({
          items: [
            album({ id: 'old', release_date: isoDaysAgo(200) }),
            album({ id: 'recent', release_date: isoDaysAgo(10) }),
            album({ id: 'oldyear', release_date: '2019' }),
            album({ id: 'oldmonth', release_date: '2020-05' }),
          ],
        });
      }
      return ok({
        items: [
          album({ id: 'newer', release_date: isoDaysAgo(1), artists: [{ id: ID2, name: 'B' }] }),
          album({ id: 'month', release_date: thisMonth, artists: [{ id: ID2, name: 'B' }] }),
        ],
      });
    };
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: [ID1, ID2] });
    expect(res.status).toBe(200);
    const ids = res.body.releases.map((r) => r.albumId);
    expect(ids).not.toContain('old');
    expect(ids).not.toContain('oldyear');
    expect(ids).not.toContain('oldmonth');
    expect(ids).toContain('recent');
    expect(ids).toContain('month');
    const dates = res.body.releases.map((r) => r.date);
    const pad = (s) => (s.length === 4 ? `${s}-01-01` : s.length === 7 ? `${s}-01` : s);
    const sorted = [...dates].sort((a, b) => pad(b).localeCompare(pad(a)));
    expect(dates).toEqual(sorted);
  });

  it('maps releases to the ReleaseDTO shape', async () => {
    handler.get = async () => ok({ items: [album({ id: 'z' })] });
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: [ID1] });
    expect(res.body.releases[0]).toEqual({
      albumId: 'z',
      artistId: ID1,
      artiste: 'Artist A',
      titre: 'Album',
      type: 'album',
      groupe: 'album',
      date: expect.any(String),
      image: 'http://img/1',
      lienSpotify: 'http://sp/alb1',
    });
  });

  it('skips failing artists but returns the others', async () => {
    handler.get = async (url) => (url.includes(ID1) ? st(500) : ok({ items: [album({ id: 'ok', artists: [{ id: ID2, name: 'B' }] })] }));
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: [ID1, ID2] });
    expect(res.status).toBe(200);
    expect(res.body.releases.map((r) => r.albumId)).toEqual(['ok']);
  });

  it('caches per artist (second call does not hit Spotify)', async () => {
    handler.get = async () => ok({ items: [album()] });
    const app = createApp();
    await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('dedupes repeated ids in a request', async () => {
    handler.get = async () => ok({ items: [album()] });
    const res = await request(createApp()).post('/api/public/releases').send({ artistIds: [ID1, ID1] });
    expect(spotifyCalls()).toHaveLength(1);
    expect(res.body.releases).toHaveLength(1);
  });

  it('negatively caches a 404 artist', async () => {
    handler.get = async () => st(404);
    const app = createApp();
    const r1 = await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    expect(r1.status).toBe(200);
    expect(r1.body.releases).toEqual([]);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('does not negatively cache a 500', async () => {
    handler.get = async () => st(500);
    const app = createApp();
    await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    await request(app).post('/api/public/releases').send({ artistIds: [ID1] });
    expect(spotifyCalls()).toHaveLength(2);
  });
});

describe('GET /api/public/artists/:id/albums', () => {
  it('returns 400 for an invalid id', async () => {
    const res = await request(createApp()).get('/api/public/artists/short/albums');
    expect(res.status).toBe(400);
    expect(spotifyCalls()).toHaveLength(0);
  });

  it('returns the releases for one page', async () => {
    handler.get = async () => ok({ items: [album({ release_date: '2024-05' })], next: null });
    const res = await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(res.status).toBe(200);
    expect(res.body.releases).toHaveLength(1);
    expect(spotifyCalls()[0].params.offset).toBe(0);
  });

  it('paginates by offset while next exists and items are recent', async () => {
    handler.get = async (_u, p) =>
      ok({ items: [album({ id: `a${p.offset}`, release_date: isoDaysAgo(30) })], next: p.offset < 100 ? 'more' : null });
    const res = await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls().map((c) => c.params.offset)).toEqual([0, 50, 100]);
    expect(res.body.releases).toHaveLength(3);
  });

  it('stops when the last item is older than 5 years', async () => {
    handler.get = async () => ok({ items: [album({ release_date: '2010-01-01' })], next: 'more' });
    await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('stops when a partial-date last item is older than 5 years', async () => {
    handler.get = async () => ok({ items: [album({ release_date: '2010' })], next: 'more' });
    await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('stops after 10 pages', async () => {
    handler.get = async () => ok({ items: [album({ release_date: isoDaysAgo(1) })], next: 'more' });
    const res = await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls()).toHaveLength(10);
    expect(res.body.releases).toHaveLength(10);
  });

  it('stops on an empty page even with next set', async () => {
    handler.get = async () => ok({ items: [], next: 'more' });
    const res = await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls()).toHaveLength(1);
    expect(res.body.releases).toEqual([]);
  });

  it('caches successful discographies', async () => {
    handler.get = async () => ok({ items: [album()], next: null });
    const app = createApp();
    await request(app).get(`/api/public/artists/${ID1}/albums`);
    await request(app).get(`/api/public/artists/${ID1}/albums`);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('returns 404 on Spotify 404 and caches it', async () => {
    handler.get = async () => st(404);
    const app = createApp();
    const r1 = await request(app).get(`/api/public/artists/${ID1}/albums`);
    const r2 = await request(app).get(`/api/public/artists/${ID1}/albums`);
    expect(r1.status).toBe(404);
    expect(r2.status).toBe(404);
    expect(spotifyCalls()).toHaveLength(1);
  });

  it('returns 502 when upstream fails mid-pagination', async () => {
    handler.get = async (_u, p) => (p.offset === 0 ? ok({ items: [album()], next: 'more' }) : st(500));
    const res = await request(createApp()).get(`/api/public/artists/${ID1}/albums`);
    expect(res.status).toBe(502);
  });
});

describe('GET /api/public/import/playlist', () => {
  const PL = 'P'.repeat(22);
  const track = (ids) => ({ track: { artists: ids.map((i) => ({ id: i, name: i })) } });
  const artistsHandler = (url, p) => {
    if (url.endsWith('/artists')) {
      return ok({ artists: p.ids.split(',').map((i) => ({ id: i, name: `N-${i.slice(0, 3)}` })) });
    }
    return null;
  };

  it.each([
    ['https URL', `https://open.spotify.com/playlist/${PL}`],
    ['URL with si query', `https://open.spotify.com/playlist/${PL}?si=abc123`],
    ['URL with intl segment', `https://open.spotify.com/intl-fr/playlist/${PL}`],
    ['URL with trailing slash and fragment', `https://open.spotify.com/playlist/${PL}/#x`],
    ['URI', `spotify:playlist:${PL}`],
    ['bare id', PL],
    ['padded input', `  ${PL}  `],
  ])('accepts %s', async (_n, url) => {
    handler.get = async (u, p) => artistsHandler(u, p) || ok({ items: [track([ID1])], next: null });
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ artists: [expect.objectContaining({ id: ID1 })], total: 1 });
    expect(spotifyCalls()[0].url).toContain(`playlists/${PL}/tracks`);
  });

  it.each([
    ['missing url', undefined],
    ['other host', `https://evil.com/playlist/${PL}`],
    ['host suffix trick', `https://open.spotify.com.evil.com/playlist/${PL}`],
    ['userinfo trick', `https://open.spotify.com@evil.com/playlist/${PL}`],
    ['http scheme', `http://open.spotify.com/playlist/${PL}`],
    ['javascript scheme', 'javascript:alert(1)'],
    ['album URL', `https://open.spotify.com/album/${PL}`],
    ['track URL', `https://open.spotify.com/track/${PL}`],
    ['album URI', `spotify:album:${PL}`],
    ['short id', 'abc'],
    ['23-char id', `${PL}x`],
    ['21-char id', PL.slice(1)],
    ['URL with wrong-length id', `https://open.spotify.com/playlist/${PL}x`],
  ])('rejects %s with 400', async (_n, url) => {
    const r = request(createApp()).get('/api/public/import/playlist');
    const res = await (url === undefined ? r : r.query({ url }));
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Lien de playlist invalide');
    expect(calls).toHaveLength(0);
  });

  it('skips null and local tracks and dedupes artists in first-seen order', async () => {
    const [a, b, c] = ['C', 'D', 'E'].map((x) => x.repeat(22));
    handler.get = async (u, p) =>
      artistsHandler(u, p) ||
      ok({
        items: [
          track([b, a]),
          { track: null },
          { track: { is_local: true, artists: [{ id: c, name: 'local' }] } },
          null,
          track([a, b]),
          { track: { artists: [{ id: null, name: 'noid' }, {}] } },
        ],
        next: null,
      });
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url: PL });
    expect(res.status).toBe(200);
    expect(res.body.artists.map((x) => x.id)).toEqual([b, a]);
    expect(res.body.total).toBe(2);
  });

  it('caps at 200 artists and fetches details in batches of 50', async () => {
    const all = Array.from({ length: 230 }, (_, i) => `${String(i).padStart(22, 'z')}`);
    handler.get = async (u, p) => {
      const a = artistsHandler(u, p);
      if (a) return a;
      const page = all.slice(p.offset, p.offset + 100);
      return ok({ items: page.map((i) => track([i])), next: p.offset + 100 < all.length ? 'n' : null });
    };
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url: PL });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(200);
    expect(res.body.artists.map((x) => x.id)).toEqual(all.slice(0, 200));
    const batches = spotifyCalls().filter((c) => c.url.endsWith('/artists'));
    expect(batches).toHaveLength(4);
    batches.forEach((b) => expect(b.params.ids.split(',')).toHaveLength(50));
  });

  it('caches the playlist result', async () => {
    handler.get = async (u, p) => artistsHandler(u, p) || ok({ items: [track([ID1])], next: null });
    const app = createApp();
    await request(app).get('/api/public/import/playlist').query({ url: PL });
    const n = spotifyCalls().length;
    await request(app).get('/api/public/import/playlist').query({ url: PL });
    expect(spotifyCalls()).toHaveLength(n);
  });

  it.each([404, 403])('maps Spotify %i to 404 "Playlist introuvable ou privée"', async (status) => {
    handler.get = async () => st(status);
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url: PL });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Playlist introuvable ou privée');
  });

  it('returns 502 on Spotify 500', async () => {
    handler.get = async () => st(500);
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url: PL });
    expect(res.status).toBe(502);
  });

  it('returns an empty list for an empty playlist', async () => {
    handler.get = async () => ok({ items: [], next: null });
    const res = await request(createApp()).get('/api/public/import/playlist').query({ url: PL });
    expect(res.body).toEqual({ artists: [], total: 0 });
  });
});

describe('GET /api/public/import/lastfm', () => {
  const KEY = 'SECRET-LASTFM-KEY-123';
  const lastfm = (names) => ok({ topartists: { artist: names.map((name) => ({ name })) } });
  const isLastfm = (url) => url.includes('audioscrobbler');

  function spotifyMatcher(map) {
    return (url, p) => {
      if (isLastfm(url)) return null;
      const items = (map[p.q] || []).map(([i, n]) => ({ id: i, name: n }));
      return ok({ artists: { items } });
    };
  }

  beforeEach(() => {
    process.env.LASTFM_API_KEY = KEY;
  });

  it('returns 503 when LASTFM_API_KEY is not set', async () => {
    delete process.env.LASTFM_API_KEY;
    const res = await request(createApp()).get('/api/public/import/lastfm?user=rj');
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['missing', undefined],
    ['too short', 'a'],
    ['too long', 'a'.repeat(16)],
    ['starts with digit', '1abc'],
    ['illegal chars', 'ab cd'],
    ['injection', 'a&method=x'],
  ])('returns 400 for %s username', async (_n, user) => {
    const r = request(createApp()).get('/api/public/import/lastfm');
    const res = await (user === undefined ? r : r.query({ user }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('accepts boundary usernames (2 and 15 chars, with - and _)', async () => {
    handler.get = async (u) => (isLastfm(u) ? lastfm([]) : ok({ artists: { items: [] } }));
    for (const user of ['ab', 'a-b_c1234567890'.slice(0, 15)]) {
      const res = await request(createApp()).get('/api/public/import/lastfm').query({ user });
      expect(res.status).toBe(200);
    }
  });

  it('returns 404 when Last.fm reports error 6', async () => {
    handler.get = async () => ok({ error: 6, message: 'User not found' });
    const res = await request(createApp()).get('/api/public/import/lastfm?user=ghost');
    expect(res.status).toBe(404);
  });

  it('returns 502 on other Last.fm errors without leaking the key', async () => {
    handler.get = async () => ok({ error: 10, message: `Invalid API key ${KEY}` });
    const res = await request(createApp()).get('/api/public/import/lastfm?user=ghost');
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });

  it('returns 502 on Last.fm network failure without leaking the key', async () => {
    handler.get = async () => Object.assign(new Error(`fail ${KEY}`), { code: 'ECONNRESET' });
    const res = await request(createApp()).get('/api/public/import/lastfm?user=ghost');
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });

  it('matches names ignoring case/diacritics/spacing and lists the rest as unmatched', async () => {
    handler.get = async (u, p) =>
      isLastfm(u)
        ? lastfm(['Rosalia', 'Nobody Known', '  Bjork  '])
        : spotifyMatcher({
            Rosalia: [[ID1, 'Rosalía']],
            'Nobody Known': [[ID2, 'Somebody Else']],
            '  Bjork  ': [['C'.repeat(22), 'BJÖRK']],
          })(u, p);
    const res = await request(createApp()).get('/api/public/import/lastfm?user=someone');
    expect(res.status).toBe(200);
    expect(res.body.artists.map((a) => a.name)).toEqual(['Rosalía', 'BJÖRK']);
    expect(res.body.unmatched).toEqual(['Nobody Known']);
  });

  it('dedupes artists matched by several Last.fm names', async () => {
    handler.get = async (u, p) =>
      isLastfm(u)
        ? lastfm(['Rosalia', 'ROSALÍA'])
        : spotifyMatcher({ Rosalia: [[ID1, 'Rosalía']], 'ROSALÍA': [[ID1, 'Rosalía']] })(u, p);
    const res = await request(createApp()).get('/api/public/import/lastfm?user=someone');
    expect(res.body.artists).toHaveLength(1);
    expect(res.body.unmatched).toEqual([]);
  });

  it('treats a failed Spotify match as unmatched instead of failing the import', async () => {
    handler.get = async (u) => (isLastfm(u) ? lastfm(['Foo']) : st(500));
    const res = await request(createApp()).get('/api/public/import/lastfm?user=someone');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ artists: [], unmatched: ['Foo'] });
  });

  it('handles a single artist object and an empty list from Last.fm', async () => {
    handler.get = async (u, p) =>
      isLastfm(u) ? ok({ topartists: { artist: { name: 'Solo' } } }) : spotifyMatcher({ Solo: [[ID1, 'Solo']] })(u, p);
    const res = await request(createApp()).get('/api/public/import/lastfm?user=someone');
    expect(res.body.artists).toHaveLength(1);
    catalog.__resetCaches();
    handler.get = async () => ok({ topartists: {} });
    const res2 = await request(createApp()).get('/api/public/import/lastfm?user=someone');
    expect(res2.body).toEqual({ artists: [], unmatched: [] });
  });

  it('never exposes the API key in the response body and caches per user', async () => {
    handler.get = async (u, p) => (isLastfm(u) ? lastfm(['Solo']) : spotifyMatcher({ Solo: [[ID1, 'Solo']] })(u, p));
    const app = createApp();
    const r1 = await request(app).get('/api/public/import/lastfm?user=Someone');
    const n = calls.length;
    const r2 = await request(app).get('/api/public/import/lastfm?user=someone');
    expect(JSON.stringify(r1.body)).not.toContain(KEY);
    expect(JSON.stringify(r2.body)).not.toContain(KEY);
    expect(calls).toHaveLength(n);
  });
});

describe('catalogService helpers', () => {
  it('normalizeName strips diacritics, case and extra whitespace', () => {
    expect(catalog.normalizeName('  Rosalía   DE  la ')).toBe('rosalia de la');
    expect(catalog.normalizeName(null)).toBe('');
  });

  it('isValidId only accepts 22 alphanumeric chars', () => {
    expect(catalog.isValidId(ID1)).toBe(true);
    expect(catalog.isValidId('a'.repeat(21))).toBe(false);
    expect(catalog.isValidId('a'.repeat(21) + '-')).toBe(false);
    expect(catalog.isValidId(undefined)).toBe(false);
    expect(catalog.isValidId(['a'.repeat(22)])).toBe(false);
  });

  it('parsePlaylistId returns null for non-strings', () => {
    expect(catalog.parsePlaylistId(undefined)).toBeNull();
    expect(catalog.parsePlaylistId({})).toBeNull();
  });
});
