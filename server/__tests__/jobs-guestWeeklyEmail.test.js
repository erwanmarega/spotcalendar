import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import os from 'os';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-guestcron-'));
process.env.UNSUBSCRIBE_SECRET = 'u'.repeat(40);
process.env.SERVER_URL = 'https://sillon.test';

const sent = [];
let sendError = null;
const resendPath = require.resolve('resend');
require.cache[resendPath] = {
  id: resendPath,
  filename: resendPath,
  loaded: true,
  exports: {
    Resend: class {
      constructor() {
        this.emails = { send: async (msg) => { if (sendError) { const e = sendError(); if (e) return { data: null, error: e }; } sent.push(msg); return { data: { id: 'x' }, error: null }; } };
      }
    },
  },
};

const db = require('../db.js');
const catalog = require('../services/catalogService.js');
const { getUserIdFromToken } = require('../services/emailService.js');
const { runGuestDigest, timing } = require('../jobs/guestWeeklyEmail.js');

const A1 = 'A'.repeat(22);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const release = (n) => ({
  albumId: `alb${n}`, artistId: A1, artiste: 'Artist', titre: 'Title', type: 'album',
  date: daysAgo(n).slice(0, 10), image: 'https://i.scdn.co/x.jpg', lienSpotify: 'https://open.spotify.com/album/x',
});

function insert(id, { email = `${id}@b.co`, ids = [A1], status = 'active', last = null } = {}) {
  db.prepare(`INSERT INTO guest_subscriptions (id, email, artist_ids, secret_hash, status, created_at, last_email_sent)
    VALUES (?, ?, ?, 'x', ?, ?, ?)`).run(id, email, JSON.stringify(ids), status, daysAgo(30), last);
}
const lastSent = (id) => db.prepare('SELECT last_email_sent FROM guest_subscriptions WHERE id = ?').get(id).last_email_sent;

const original = catalog.getRecentReleases;
const originalDetailed = catalog.getRecentReleasesDetailed;
let logs;
let spies;

beforeEach(() => {
  // Tests stub getRecentReleases; adapt it to the detailed shape the job uses
  catalog.getRecentReleasesDetailed = async (ids) => ({ releases: await catalog.getRecentReleases(ids), failed: 0, total: ids.length });
  timing.throttleMs = 0;
  timing.rateLimitWaitMs = 0;
  sendError = null;
  db.prepare('DELETE FROM guest_subscriptions').run();
  sent.length = 0;
  logs = [];
  const push = (...a) => logs.push(a.join(' '));
  spies = [
    vi.spyOn(console, 'log').mockImplementation(push),
    vi.spyOn(console, 'warn').mockImplementation(push),
    vi.spyOn(console, 'error').mockImplementation(push),
  ];
});

afterEach(() => {
  catalog.getRecentReleases = original;
  catalog.getRecentReleasesDetailed = originalDetailed;
  spies.forEach((s) => s.mockRestore());
});

describe('runGuestDigest', () => {
  it('sends only to active rows with releases from the last 7 days', async () => {
    const B1 = 'B'.repeat(22);
    insert('with-news');
    insert('no-news', { ids: [B1] });
    insert('pending-one', { status: 'pending' });
    insert('no-artists', { ids: [] });
    catalog.getRecentReleases = async (ids) => (ids.includes(A1) ? [release(2), release(20)] : [release(20)]);

    await runGuestDigest();

    expect(sent.map((m) => m.to)).toEqual(['with-news@b.co']);
    expect(sent[0].subject).toBe('1 nouvelle sortie cette semaine');
    expect(lastSent('no-news')).toBeTruthy();
    expect(sent.find((m) => m.to === 'with-news@b.co').html).not.toContain('alb20');
    expect(sent.some((m) => m.to === 'pending-one@b.co')).toBe(false);
    expect(sent.some((m) => m.to === 'no-artists@b.co')).toBe(false);
    expect(lastSent('with-news')).toBeTruthy();
    expect(lastSent('no-artists')).toBeNull();
  });

  it('builds a g: unsubscribe link and headers', async () => {
    insert('s1');
    catalog.getRecentReleases = async () => [release(1), release(3)];
    await runGuestDigest();
    expect(sent[0].subject).toBe('2 nouvelles sorties cette semaine');
    const url = /<(https:\/\/sillon\.test\/api\/unsubscribe\/[^>]+)>/.exec(sent[0].headers['List-Unsubscribe'])[1];
    expect(getUserIdFromToken(url.split('/').pop())).toBe('g:s1');
    expect(sent[0].headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('marks as sent when nothing to send, and skips recently-sent rows', async () => {
    insert('quiet');
    insert('recent', { last: daysAgo(2) });
    insert('stale', { last: daysAgo(7) });
    catalog.getRecentReleases = async () => [release(30)];
    const calls = [];
    const base = catalog.getRecentReleases;
    catalog.getRecentReleases = async (ids) => { calls.push(ids); return base(ids); };
    await runGuestDigest();
    expect(sent).toHaveLength(0);
    expect(calls).toHaveLength(2);
    expect(lastSent('quiet')).toBeTruthy();
    expect(lastSent('recent')).toBe(db.prepare('SELECT last_email_sent FROM guest_subscriptions WHERE id = ?').get('recent').last_email_sent);
  });

  it('skips and leaves the row unmarked when too many artist lookups failed', async () => {
    insert('flaky');
    catalog.getRecentReleasesDetailed = async () => ({ releases: [release(1)], failed: 3, total: 10 });
    await runGuestDigest();
    expect(sent).toHaveLength(0);
    expect(lastSent('flaky')).toBeNull();
    catalog.getRecentReleasesDetailed = async () => ({ releases: [release(1)], failed: 2, total: 10 });
    await runGuestDigest();
    expect(sent).toHaveLength(1);
    expect(lastSent('flaky')).toBeTruthy();
  });

  it('retries once on a Resend 429, otherwise restores the previous value', async () => {
    insert('rl', { last: daysAgo(10) });
    const prev = lastSent('rl');
    catalog.getRecentReleases = async () => [release(1)];
    let n = 0;
    sendError = () => (n++ === 0 ? { name: 'rate_limit_exceeded', statusCode: 429 } : null);
    await runGuestDigest();
    expect(sent).toHaveLength(1);
    expect(lastSent('rl')).not.toBe(prev);

    insert('bad', { last: daysAgo(10) });
    const prevBad = lastSent('bad');
    sent.length = 0;
    sendError = () => ({ name: 'validation_error', statusCode: 422 });
    await runGuestDigest();
    expect(sent).toHaveLength(0);
    expect(lastSent('bad')).toBe(prevBad);
  });

  it('does not run concurrently and does not resend claimed rows', async () => {
    insert('c1');
    let release2;
    const gate = new Promise((resolve) => { release2 = resolve; });
    catalog.getRecentReleasesDetailed = async () => { await gate; return { releases: [release(1)], failed: 0, total: 1 }; };
    const first = runGuestDigest();
    await runGuestDigest(); // ignored: a run is in progress
    release2();
    await first;
    expect(sent).toHaveLength(1);
    await runGuestDigest(); // already sent within 6 days
    expect(sent).toHaveLength(1);
  });

  it('stops the run on a 503 cooldown', async () => {
    insert('r1');
    insert('r2');
    let n = 0;
    catalog.getRecentReleases = async () => {
      n += 1;
      throw new catalog.CatalogError(503, 'cooldown');
    };
    await runGuestDigest();
    expect(n).toBe(1);
    expect(sent).toHaveLength(0);
    expect(lastSent('r1')).toBeNull();
    expect(lastSent('r2')).toBeNull();
  });

  it('never logs email addresses', async () => {
    insert('log1', { email: 'secret.person@example.com' });
    catalog.getRecentReleases = async () => [release(1)];
    await runGuestDigest();
    expect(sent).toHaveLength(1);
    expect(logs.join('\n')).not.toContain('secret.person');
    expect(logs.join('\n')).toContain('log1');
  });
});
