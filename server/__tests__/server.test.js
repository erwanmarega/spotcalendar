import { afterAll, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const dir = mkdtempSync(join(tmpdir(), 'server-test-'));
const origin = 'https://app.example.org';
const env = {
  DATA_DIR: dir,
  SERVER_URL: origin,
  REDIRECT_URI: origin + '/callback',
  SPOTIFY_CLIENT_ID: 'test',
  SPOTIFY_CLIENT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_SECRET: randomBytes(32).toString('hex'),
  UNSUBSCRIBE_SECRET: randomBytes(32).toString('hex'),
};
for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
const app = require('../server.js');
afterAll(() => {
  require('../db').close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it('applies Helmet to the real API', async () => {
  await request(app).get('/api/check-tokens').expect(200)
    .expect('Content-Security-Policy', /frame-ancestors 'none'/)
    .expect('X-Content-Type-Options', 'nosniff');
});

it('allows credentialed requests from the configured frontend', async () => {
  await request(app).get('/api/check-tokens').set('Origin', origin).expect(200)
    .expect('Access-Control-Allow-Origin', origin)
    .expect('Access-Control-Allow-Credentials', 'true');
});

it('rejects unknown origins before issuing a session', async () => {
  const res = await request(app).post('/api/oauth/start').set('X-Forwarded-For', '192.0.2.1').set('Origin', 'https://other.example.org').expect(403);
  expect(res.headers['set-cookie']).toBeUndefined();
  expect(res.headers['access-control-allow-origin']).toBeUndefined();
});

it('shares the auth budget across authorization and refresh requests', async () => {
  for (let i = 0; i < 30; i++) {
    await request(app).post('/api/oauth/start').expect(200);
  }
  for (const endpoint of ['oauth/start', 'token', 'refresh-token']) {
    await request(app).post('/api/' + endpoint).expect(429);
  }
  await request(app).get('/api/check-tokens').expect(200);
});

it.each([undefined, 'x'.repeat(31), ' '.repeat(32)])('rejects invalid production unsubscribe secrets before opening SQLite (%#)', (secret) => {
  const cwd = mkdtempSync(join(dir, 'startup-'));
  const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1])', require.resolve('../server.js')], {
    cwd, encoding: 'utf8', env: { ...env, DATA_DIR: cwd, NODE_ENV: 'production', UNSUBSCRIBE_SECRET: secret },
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('UNSUBSCRIBE_SECRET');
  expect(readdirSync(cwd)).toEqual([]);
});

it.each([
  ['not-hex', 'BACKUP_ENCRYPTION_KEY must be a 64-char hex'],
  [env.ENCRYPTION_SECRET, 'must differ from ENCRYPTION_SECRET'],
])('rejects invalid BACKUP_ENCRYPTION_KEY at startup (%#)', (key, message) => {
  const cwd = mkdtempSync(join(dir, 'startup-'));
  const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1])', require.resolve('../server.js')], {
    cwd, encoding: 'utf8', env: { ...env, DATA_DIR: cwd, BACKUP_ENCRYPTION_KEY: key },
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(message);
  expect(readdirSync(cwd)).toEqual([]);
});
