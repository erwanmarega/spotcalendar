import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const crypto = require('crypto');

process.env.ENCRYPTION_SECRET = 'a'.repeat(64);
const { encrypt, decrypt } = require('../../utils/tokenCrypto.js');

describe('tokenCrypto', () => {
  it('round-trips a value', () => {
    const stored = encrypt('refresh-token-123');
    expect(stored.startsWith('enc:')).toBe(true);
    expect(decrypt(stored)).toBe('refresh-token-123');
  });

  it('returns legacy plaintext values untouched', () => {
    expect(decrypt('plain-legacy-token')).toBe('plain-legacy-token');
  });

  it('decrypts rows written with the legacy format (default 16-byte tag)', () => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from('a'.repeat(64), 'hex'), iv);
    const data = Buffer.concat([cipher.update('old-row', 'utf8'), cipher.final()]);
    const stored = `enc:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${data.toString('hex')}`;
    expect(decrypt(stored)).toBe('old-row');
  });

  it('rejects a tampered auth tag', () => {
    const [prefix, iv, tag, data] = encrypt('secret').split(':');
    const bad = (tag[0] === '0' ? '1' : '0') + tag.slice(1);
    expect(() => decrypt([prefix, iv, bad, data].join(':'))).toThrow();
  });

  it('rejects a truncated auth tag', () => {
    const [prefix, iv, tag, data] = encrypt('secret').split(':');
    expect(() => decrypt([prefix, iv, tag.slice(0, 8), data].join(':'))).toThrow();
  });

  it('rejects tampered ciphertext', () => {
    const [prefix, iv, tag, data] = encrypt('secret').split(':');
    const bad = (data[0] === '0' ? '1' : '0') + data.slice(1);
    expect(() => decrypt([prefix, iv, tag, bad].join(':'))).toThrow();
  });

  it('rejects a non-hex key', () => {
    const prev = process.env.ENCRYPTION_SECRET;
    process.env.ENCRYPTION_SECRET = 'z'.repeat(64);
    try {
      expect(() => encrypt('x')).toThrow(/64-char hex/);
    } finally {
      process.env.ENCRYPTION_SECRET = prev;
    }
  });
});
