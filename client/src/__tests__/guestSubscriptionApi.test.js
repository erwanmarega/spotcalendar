import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { subscribeGuestEmail, getGuestSubscription, updateGuestSubscriptionArtists, deleteGuestSubscription } from '../api';

const ok = (body, status = 200) => Promise.resolve({ ok: true, status, json: () => Promise.resolve(body) });
const noContent = () => Promise.resolve({ ok: true, status: 204, json: () => Promise.reject(new SyntaxError('empty')) });
const fail = (status, body) => Promise.resolve({
  ok: false, status,
  json: () => (body === undefined ? Promise.reject(new SyntaxError('bad json')) : Promise.resolve(body)),
});
const auth = { id: 'abc-123', secret: 's3cret' };

let fetchMock;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('guest subscription api', () => {
  it('subscribeGuestEmail POSTs email and ids without auth', async () => {
    fetchMock.mockReturnValue(ok({ id: 'i', secret: 's', status: 'pending' }, 202));
    await expect(subscribeGuestEmail('a@b.fr', ['x'])).resolves.toEqual({ id: 'i', secret: 's', status: 'pending' });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/guest-subscription');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBeUndefined();
    expect(JSON.parse(opts.body)).toEqual({ email: 'a@b.fr', artistIds: ['x'] });
  });

  it('getGuestSubscription sends the Bearer header', async () => {
    fetchMock.mockReturnValue(ok({ status: 'active' }));
    await expect(getGuestSubscription(auth)).resolves.toEqual({ status: 'active' });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/guest-subscription');
    expect(opts.method).toBe('GET');
    expect(opts.headers.Authorization).toBe('Bearer abc-123.s3cret');
  });

  it('updateGuestSubscriptionArtists PUTs ids and handles 204', async () => {
    fetchMock.mockReturnValue(noContent());
    await expect(updateGuestSubscriptionArtists(auth, ['a', 'b'])).resolves.toBeNull();
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/guest-subscription/artists');
    expect(opts.method).toBe('PUT');
    expect(opts.headers.Authorization).toBe('Bearer abc-123.s3cret');
    expect(JSON.parse(opts.body)).toEqual({ artistIds: ['a', 'b'] });
  });

  it('deleteGuestSubscription DELETEs with the Bearer header and handles 204', async () => {
    fetchMock.mockReturnValue(noContent());
    await expect(deleteGuestSubscription(auth)).resolves.toBeNull();
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/guest-subscription');
    expect(opts.method).toBe('DELETE');
    expect(opts.headers.Authorization).toBe('Bearer abc-123.s3cret');
  });

  it('exposes the HTTP status and server message on errors', async () => {
    fetchMock.mockReturnValue(fail(404, { error: 'gone' }));
    await expect(getGuestSubscription(auth)).rejects.toMatchObject({ status: 404, message: 'gone' });
  });

  it('falls back to a generic message on non-JSON errors', async () => {
    fetchMock.mockReturnValue(fail(429));
    await expect(subscribeGuestEmail('a@b.fr', [])).rejects.toMatchObject({ status: 429, message: 'Erreur HTTP : 429' });
  });
});
