import { beforeEach, afterEach, afterAll, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const axios = require('axios');
const original = axios.defaults.adapter;
const dir = mkdtempSync(join(tmpdir(), 'guest-catalog-'));
vi.stubEnv('DATA_DIR', dir);
const catalog = require('../services/catalogService');
const id = n => String(n).padStart(22, '0');
let get;

beforeEach(() => {
  catalog.__resetCaches();
  get = vi.fn();
  axios.defaults.adapter = async config => config.url.includes('accounts.spotify.com')
    ? { status: 200, data: { access_token: 'mock' } }
    : get(config.url);
});

afterEach(() => {
  axios.defaults.adapter = original;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it.each([100, 200])('serves a cold burst of %i calendars with five unique artists each', async count => {
  let active = 0;
  let peak = 0;
  get.mockImplementation(async url => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, Number(process.env.MOCK_SPOTIFY_MS) || 5));
    active--;
    const artist = url.split('/').at(-2);
    return { status: 200, data: { items: [{
      id: artist, name: artist, release_date: new Date().toISOString().slice(0, 10),
    }] } };
  });
  const groups = Array.from({ length: count }, (_, i) =>
    Array.from({ length: 5 }, (_, j) => id(count * 100 + i * 5 + j)));
  const results = await Promise.all(groups.map(ids => catalog.getRecentReleasesDetailed(ids)));
  expect(peak).toBeLessThanOrEqual(12);
  expect(get).toHaveBeenCalledTimes(count * 5);
  results.forEach(({ releases, failed }, i) => {
    expect(failed).toBe(0);
    expect(releases.map(r => r.albumId).sort()).toEqual(groups[i]);
  });
}, 35000);

it('honors a Spotify cooldown longer than a minute across different artists', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  get.mockResolvedValueOnce({ status: 429, headers: { 'retry-after': '120' } })
    .mockResolvedValue({ status: 200, data: { items: [] } });
  await expect(catalog.getRecentReleases([id(1)])).rejects.toMatchObject({ status: 503 });
  vi.setSystemTime(Date.now() + 90000);
  await expect(catalog.getRecentReleases([id(2)])).rejects.toMatchObject({ status: 503 });
  expect(get).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 31000);
  await expect(catalog.getRecentReleases([id(2)])).resolves.toEqual([]);
});

it('serves a stale snapshot immediately while sharing one background refresh', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const cache = require('../services/releaseCache');
  cache('set', id(4), [{ albumId: 'old', date: new Date().toISOString().slice(0, 10) }]);
  vi.setSystemTime(Date.now() + 7 * 3600000);
  let finish;
  get.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const guest = () => catalog.getRecentReleasesDetailed([id(4)], { allowStale: true });
  const snapshots = await Promise.all([guest(), guest()]);
  expect(snapshots.map(s => s.releases[0].albumId)).toEqual(['old', 'old']);
  const fresh = catalog.getRecentReleases([id(4)]);
  finish({ status: 200, data: { items: [] } });
  await expect(fresh).resolves.toEqual([]);
  expect(get).toHaveBeenCalledTimes(1);
  expect(cache('get', id(4)).releases).toEqual([]);
});

it('retains snapshots across SQLite restarts but expires them after a day', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const { createReleaseCache } = require('../services/releaseCache');
  const filename = join(dir, 'reopen.db');
  const writer = createReleaseCache(filename);
  writer.set(id(8), [{ albumId: 'offline' }]);
  writer.close();
  const reader = createReleaseCache(filename);
  try {
    expect(reader.get(id(8)).releases).toEqual([{ albumId: 'offline' }]);
    vi.setSystemTime(Date.now() + 24 * 3600000);
    expect(reader.get(id(8))).toBeUndefined();
  } finally {
    reader.close();
  }
});
