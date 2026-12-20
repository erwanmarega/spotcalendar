import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  GUEST_ARTISTS_MAX, isGuestMode, enterGuestMode, exitGuestMode,
  loadGuestArtists, saveGuestArtists, sanitizeArtist, mergeArtists, removeArtist,
} from '../components/calendar/guestArtists';

const id = (n) => String(n).padStart(22, '0');
const art = (n, over = {}) => ({ id: id(n), name: `Artist ${n}`, ...over });

beforeEach(() => {
  const store = {};
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('guest mode flag', () => {
  it('is off by default, on after enterGuestMode, off after exitGuestMode', () => {
    expect(isGuestMode()).toBe(false);
    enterGuestMode();
    expect(isGuestMode()).toBe(true);
    exitGuestMode();
    expect(isGuestMode()).toBe(false);
  });

  it('exitGuestMode keeps the stored artist list', () => {
    enterGuestMode();
    saveGuestArtists([sanitizeArtist(art(1))]);
    exitGuestMode();
    expect(loadGuestArtists().map((a) => a.id)).toEqual([id(1)]);
  });

  it('does not throw when localStorage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); },
    });
    expect(isGuestMode()).toBe(false);
    expect(() => enterGuestMode()).not.toThrow();
    expect(() => exitGuestMode()).not.toThrow();
    expect(() => saveGuestArtists([])).not.toThrow();
    expect(loadGuestArtists()).toEqual([]);
  });
});

describe('sanitizeArtist', () => {
  it('accepts a minimal valid artist and fills defaults', () => {
    expect(sanitizeArtist(art(1))).toEqual({
      id: id(1), name: 'Artist 1', images: [], genres: [],
      external_urls: { spotify: `https://open.spotify.com/artist/${id(1)}` },
    });
  });

  it.each([
    ['null', null],
    ['string', 'x'],
    ['missing id', { name: 'A' }],
    ['numeric id', { id: 123, name: 'A' }],
    ['id too short', { id: 'abc', name: 'A' }],
    ['id too long', { id: 'a'.repeat(23), name: 'A' }],
    ['id with symbols', { id: 'a'.repeat(21) + '/', name: 'A' }],
    ['id with path traversal', { id: '../../etc/passwd/xxxxx', name: 'A' }],
    ['missing name', { id: id(1) }],
    ['blank name', { id: id(1), name: '   ' }],
    ['non-string name', { id: id(1), name: 42 }],
  ])('rejects %s', (_l, raw) => {
    expect(sanitizeArtist(raw)).toBeNull();
  });

  it('truncates long names to 200 chars', () => {
    expect(sanitizeArtist(art(1, { name: 'x'.repeat(500) })).name).toHaveLength(200);
  });

  it('keeps only the first https image', () => {
    const a = sanitizeArtist(art(1, { images: [{ url: 'https://i.scdn.co/1.jpg' }, { url: 'https://i.scdn.co/2.jpg' }] }));
    expect(a.images).toEqual([{ url: 'https://i.scdn.co/1.jpg' }]);
  });

  it('drops http, javascript, data, malformed and non-string image urls', () => {
    const a = sanitizeArtist(art(1, {
      images: [{ url: 'http://x.com/a.jpg' }, { url: 'javascript:alert(1)' }, { url: 'data:image/png;base64,AAA' }, { url: 'not a url' }, { url: 42 }, null, {}],
    }));
    expect(a.images).toEqual([]);
  });

  it('skips bad images and picks the next https one', () => {
    const a = sanitizeArtist(art(1, { images: [{ url: 'http://x.com/a.jpg' }, { url: 'https://ok.com/a.jpg' }] }));
    expect(a.images).toEqual([{ url: 'https://ok.com/a.jpg' }]);
  });

  it('ignores a non-array images field', () => {
    expect(sanitizeArtist(art(1, { images: 'https://x.com/a.jpg' })).images).toEqual([]);
  });

  it('keeps string genres only, max 10, each truncated to 60 chars', () => {
    const genres = [1, null, {}, ...Array.from({ length: 15 }, (_, i) => `g${i}`)];
    const a = sanitizeArtist(art(1, { genres }));
    expect(a.genres.every((g) => typeof g === 'string')).toBe(true);
    expect(a.genres.length).toBeLessThanOrEqual(10);
    expect(sanitizeArtist(art(1, { genres: ['y'.repeat(100)] })).genres[0]).toHaveLength(60);
  });

  it('ignores non-array genres', () => {
    expect(sanitizeArtist(art(1, { genres: 'rock' })).genres).toEqual([]);
  });

  it('keeps a safe spotify url', () => {
    const url = `https://open.spotify.com/artist/${id(1)}`;
    expect(sanitizeArtist(art(1, { external_urls: { spotify: url } })).external_urls.spotify).toBe(url);
  });

  it.each([
    ['javascript url', 'javascript:alert(1)'],
    ['http url', 'http://open.spotify.com/artist/x'],
    ['foreign host', 'https://evil.com/artist/x'],
    ['lookalike host', 'https://open.spotify.com.evil.com/x'],
    ['garbage', 'zzz'],
  ])('rebuilds the spotify url for %s', (_l, url) => {
    expect(sanitizeArtist(art(1, { external_urls: { spotify: url } })).external_urls.spotify)
      .toBe(`https://open.spotify.com/artist/${id(1)}`);
  });

  it('does not copy unknown fields', () => {
    const a = sanitizeArtist(art(1, { evil: '<script>', popularity: 99 }));
    expect(Object.keys(a).sort()).toEqual(['external_urls', 'genres', 'id', 'images', 'name']);
  });
});

describe('loadGuestArtists / saveGuestArtists', () => {
  it('returns [] when nothing is stored', () => {
    expect(loadGuestArtists()).toEqual([]);
  });

  it('round-trips a list', () => {
    const list = mergeArtists([], [art(1), art(2)]).list;
    saveGuestArtists(list);
    expect(loadGuestArtists()).toEqual(list);
  });

  it('stores the versioned envelope under spotcal:guestArtists', () => {
    saveGuestArtists([]);
    expect(JSON.parse(localStorage.getItem('spotcal:guestArtists'))).toEqual({ v: 1, artists: [] });
  });

  it.each([
    ['corrupted JSON', '{not json'],
    ['wrong version', JSON.stringify({ v: 2, artists: [art(1)] })],
    ['missing version', JSON.stringify({ artists: [art(1)] })],
    ['non-array artists', JSON.stringify({ v: 1, artists: { a: 1 } })],
    ['null payload', 'null'],
    ['bare array', JSON.stringify([art(1)])],
  ])('returns [] for %s', (_l, raw) => {
    localStorage.setItem('spotcal:guestArtists', raw);
    expect(loadGuestArtists()).toEqual([]);
  });

  it('drops invalid and duplicate entries when loading', () => {
    localStorage.setItem('spotcal:guestArtists', JSON.stringify({
      v: 1, artists: [art(1), { id: 'bad', name: 'X' }, null, art(1), art(2)],
    }));
    expect(loadGuestArtists().map((a) => a.id)).toEqual([id(1), id(2)]);
  });

  it('re-sanitizes stored entries (tampered image url)', () => {
    localStorage.setItem('spotcal:guestArtists', JSON.stringify({
      v: 1, artists: [art(1, { images: [{ url: 'javascript:alert(1)' }] })],
    }));
    expect(loadGuestArtists()[0].images).toEqual([]);
  });

  it('caps the loaded list at 200', () => {
    const many = Array.from({ length: 250 }, (_, i) => art(i + 1));
    localStorage.setItem('spotcal:guestArtists', JSON.stringify({ v: 1, artists: many }));
    expect(loadGuestArtists()).toHaveLength(GUEST_ARTISTS_MAX);
  });
});

describe('mergeArtists', () => {
  it('adds new artists and counts them', () => {
    const r = mergeArtists([], [art(1), art(2)]);
    expect(r).toMatchObject({ added: 2, skipped: 0 });
    expect(r.list).toHaveLength(2);
  });

  it('dedupes against current and within incoming', () => {
    const current = mergeArtists([], [art(1)]).list;
    const r = mergeArtists(current, [art(1), art(2), art(2)]);
    expect(r.added).toBe(1);
    expect(r.skipped).toBe(2);
    expect(r.list.map((a) => a.id)).toEqual([id(1), id(2)]);
  });

  it('counts invalid entries as skipped', () => {
    const r = mergeArtists([], [art(1), { id: 'x', name: 'y' }, null]);
    expect(r).toMatchObject({ added: 1, skipped: 2 });
  });

  it('does not mutate the current list', () => {
    const current = mergeArtists([], [art(1)]).list;
    const copy = [...current];
    mergeArtists(current, [art(2)]);
    expect(current).toEqual(copy);
  });

  it('respects the maximum and skips the overflow', () => {
    const current = mergeArtists([], Array.from({ length: 199 }, (_, i) => art(i + 1))).list;
    const r = mergeArtists(current, [art(1000), art(1001), art(1002)]);
    expect(r.list).toHaveLength(GUEST_ARTISTS_MAX);
    expect(r).toMatchObject({ added: 1, skipped: 2 });
  });

  it('handles null current and incoming', () => {
    expect(mergeArtists(null, null)).toEqual({ list: [], added: 0, skipped: 0 });
  });
});

describe('removeArtist', () => {
  it('removes by id and leaves the others', () => {
    const list = mergeArtists([], [art(1), art(2)]).list;
    expect(removeArtist(list, id(1)).map((a) => a.id)).toEqual([id(2)]);
  });

  it('is a no-op for an unknown id and tolerates null', () => {
    const list = mergeArtists([], [art(1)]).list;
    expect(removeArtist(list, id(9))).toHaveLength(1);
    expect(removeArtist(null, id(1))).toEqual([]);
  });
});
