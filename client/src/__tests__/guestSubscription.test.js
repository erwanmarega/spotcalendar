import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadGuestSub, saveGuestSub, clearGuestSub } from '../components/calendar/guestSubscription';

let store;
beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('guest subscription storage', () => {
  it('round-trips a valid subscription', () => {
    saveGuestSub({ id: '3f2b8c1e-1111-4222-8333-444455556666', secret: 'abc' });
    expect(loadGuestSub()).toEqual({ id: '3f2b8c1e-1111-4222-8333-444455556666', secret: 'abc' });
    clearGuestSub();
    expect(loadGuestSub()).toBeNull();
  });

  it('returns null when nothing is stored or JSON is corrupted', () => {
    expect(loadGuestSub()).toBeNull();
    store['spotcal:guestSub'] = '{broken';
    expect(loadGuestSub()).toBeNull();
  });

  it.each([
    [{ id: 'x'.repeat(65), secret: 's' }],
    [{ id: 'bad id!', secret: 's' }],
    [{ id: 'ok', secret: 'x'.repeat(129) }],
    [{ id: 'ok', secret: '' }],
    [{ id: 5, secret: 's' }],
    [{ id: 'ok' }],
    ['str'],
  ])('rejects invalid shape %j', (val) => {
    store['spotcal:guestSub'] = JSON.stringify(val);
    expect(loadGuestSub()).toBeNull();
  });

  it('never throws when storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } });
    expect(loadGuestSub()).toBeNull();
    expect(() => saveGuestSub({ id: 'a', secret: 'b' })).not.toThrow();
    expect(() => clearGuestSub()).not.toThrow();
  });
});
