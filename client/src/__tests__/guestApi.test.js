import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchArtists, getPublicReleases, getPublicArtistAlbums, importLastfm, importPlaylist } from '../api';

const ok = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const fail = (status, body) => Promise.resolve({
  ok: false, status,
  json: () => (body === undefined ? Promise.reject(new SyntaxError('bad json')) : Promise.resolve(body)),
});

let fetchMock;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('public (account-free) api', () => {
  it('searchArtists encodes the query and returns the body', async () => {
    fetchMock.mockReturnValue(ok({ artists: [] }));
    await expect(searchArtists('AC/DC & Co?')).resolves.toEqual({ artists: [] });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/search?q=AC%2FDC%20%26%20Co%3F');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('getPublicReleases POSTs the ids as JSON', async () => {
    fetchMock.mockReturnValue(ok({ releases: [] }));
    await getPublicReleases(['a', 'b']);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/public/releases');
    expect(opts.method).toBe('POST');
    expect(opts.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(opts.body)).toEqual({ artistIds: ['a', 'b'] });
  });

  it('getPublicArtistAlbums encodes the id in the path', async () => {
    fetchMock.mockReturnValue(ok({ releases: [] }));
    await getPublicArtistAlbums('a/../b');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/artists/a%2F..%2Fb/albums');
  });

  it('importLastfm encodes the username', async () => {
    fetchMock.mockReturnValue(ok({ artists: [] }));
    await importLastfm('john doe&x=1');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/import/lastfm?user=john%20doe%26x%3D1');
  });

  it('importPlaylist encodes the url', async () => {
    fetchMock.mockReturnValue(ok({ artists: [] }));
    await importPlaylist('https://open.spotify.com/playlist/abc?si=1');
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/public/import/playlist?url=https%3A%2F%2Fopen.spotify.com%2Fplaylist%2Fabc%3Fsi%3D1',
    );
  });

  it.each([
    ['searchArtists', () => searchArtists('abc')],
    ['getPublicReleases', () => getPublicReleases(['a'])],
    ['getPublicArtistAlbums', () => getPublicArtistAlbums('a')],
    ['importLastfm', () => importLastfm('u')],
    ['importPlaylist', () => importPlaylist('u')],
  ])('%s throws the server error message', async (_n, call) => {
    fetchMock.mockReturnValue(fail(404, { error: 'Utilisateur introuvable' }));
    await expect(call()).rejects.toThrow('Utilisateur introuvable');
  });

  it('falls back to an HTTP status message for a non-JSON error body', async () => {
    fetchMock.mockReturnValue(fail(502, undefined));
    await expect(searchArtists('abc')).rejects.toThrow('Erreur HTTP : 502');
  });

  it('falls back to an HTTP status message when the body has no error field', async () => {
    fetchMock.mockReturnValue(fail(500, {}));
    await expect(searchArtists('abc')).rejects.toThrow('Erreur HTTP : 500');
  });

  it('falls back when the JSON error body is null', async () => {
    fetchMock.mockReturnValue(fail(500, null));
    await expect(searchArtists('abc')).rejects.toThrow('Erreur HTTP : 500');
  });

  it('propagates network failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(searchArtists('abc')).rejects.toThrow('Failed to fetch');
  });
});
