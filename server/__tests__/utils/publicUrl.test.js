import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { apiPublicUrl } = require('../../utils/publicUrl');

const saved = { api: process.env.API_PUBLIC_URL, server: process.env.SERVER_URL };

afterEach(() => {
  process.env.API_PUBLIC_URL = saved.api;
  process.env.SERVER_URL = saved.server;
  if (saved.api === undefined) delete process.env.API_PUBLIC_URL;
  if (saved.server === undefined) delete process.env.SERVER_URL;
});

describe('apiPublicUrl', () => {
  it('prefers API_PUBLIC_URL over SERVER_URL', () => {
    process.env.API_PUBLIC_URL = 'https://api.example.com';
    process.env.SERVER_URL = 'https://www.example.com';
    expect(apiPublicUrl()).toBe('https://api.example.com');
  });

  it('falls back to SERVER_URL and strips trailing slashes', () => {
    delete process.env.API_PUBLIC_URL;
    process.env.SERVER_URL = 'https://www.example.com//';
    expect(apiPublicUrl()).toBe('https://www.example.com');
  });

  it('returns an empty string when nothing is configured', () => {
    delete process.env.API_PUBLIC_URL;
    delete process.env.SERVER_URL;
    expect(apiPublicUrl()).toBe('');
  });
});
