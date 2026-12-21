import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import os from 'os';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { randomBytes } from 'crypto';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const svc = require('../services/backupService.js');
const restore = require('../scripts/restoreBackup.js');

const KEY = randomBytes(32).toString('hex');
const CONFIG = { endpoint: 'https://r2.test', bucket: 'b', accessKeyId: 'a', secretAccessKey: 's', encryptionKey: KEY };

function fakeClient({ existing = [], failPut = false } = {}) {
  const calls = [];
  return {
    calls,
    async send(cmd) {
      const name = cmd.constructor.name;
      calls.push({ name, input: cmd.input });
      if (name === 'PutObjectCommand' && failPut) throw Object.assign(new Error('boom'), { name: 'Boom' });
      if (name === 'ListObjectsV2Command') {
        const prefix = cmd.input.Prefix;
        const all = existing.filter((k) => k.startsWith(prefix));
        // paginate in pages of 2
        const start = Number(cmd.input.ContinuationToken || 0);
        const page = all.slice(start, start + 2);
        const more = start + 2 < all.length;
        return { Contents: page.map((Key) => ({ Key, Size: 1 })), IsTruncated: more, NextContinuationToken: String(start + 2) };
      }
      return {};
    },
  };
}

describe('encryption', () => {
  it('round trips', () => {
    const data = randomBytes(1000);
    expect(svc.decryptBackup(svc.encryptBackup(data, KEY, 'daily/a'), KEY, 'daily/a').equals(data)).toBe(true);
  });
  it('rejects wrong key, tampering and wrong magic', () => {
    const enc = svc.encryptBackup(Buffer.from('hello'), KEY, 'daily/a');
    expect(() => svc.decryptBackup(enc, randomBytes(32).toString('hex'), 'daily/a')).toThrow();
    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 1;
    expect(() => svc.decryptBackup(tampered, KEY, 'daily/a')).toThrow();
    const badMagic = Buffer.from(enc);
    badMagic[0] ^= 1;
    expect(() => svc.decryptBackup(badMagic, KEY, 'daily/a')).toThrow(/magic/);
  });
  it('rejects decryption under a different object key', () => {
    const enc = svc.encryptBackup(Buffer.from('hello'), KEY, 'daily/2026-01-12.sqlite.gz.enc');
    expect(() => svc.decryptBackup(enc, KEY, 'weekly/2026-01-12.sqlite.gz.enc')).toThrow();
    expect(() => svc.decryptBackup(enc, KEY)).toThrow();
  });
});

describe('selectExpired', () => {
  it('keeps 7 daily and 4 weekly, ignores other prefixes', () => {
    const daily = Array.from({ length: 10 }, (_, i) => `daily/2026-01-${String(i + 1).padStart(2, '0')}.sqlite.gz.enc`);
    const weekly = Array.from({ length: 6 }, (_, i) => `weekly/2026-01-${String(i + 1).padStart(2, '0')}.sqlite.gz.enc`);
    const expired = svc.selectExpired([...daily, ...weekly, 'other/2020-01-01.sqlite.gz.enc', 'daily/notes.txt']);
    expect(expired.sort()).toEqual([...daily.slice(0, 3), ...weekly.slice(0, 2)].sort());
  });
});

describe('getBackupConfig', () => {
  it('is null when any variable is missing', () => {
    const env = {
      BACKUP_S3_ENDPOINT: 'e', BACKUP_S3_BUCKET: 'b', BACKUP_S3_ACCESS_KEY_ID: 'a',
      BACKUP_S3_SECRET_ACCESS_KEY: 's', BACKUP_ENCRYPTION_KEY: KEY,
    };
    expect(svc.getBackupConfig(env)).not.toBeNull();
    for (const k of Object.keys(env)) expect(svc.getBackupConfig({ ...env, [k]: '' })).toBeNull();
  });
});

describe('runBackup', () => {
  let dir;
  let db;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-backuptest-'));
    db = new Database(path.join(dir, 'live.db'));
    db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('seeded');");
  });
  afterEach(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const tmpDirs = () => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('sillon-backup-'));
  const puts = (c) => c.calls.filter((x) => x.name === 'PutObjectCommand').map((x) => x.input.Key);

  it('uploads a daily object only on a non-Monday and body restores to the seeded DB', async () => {
    const client = fakeClient();
    const res = await svc.runBackup({ client, db, config: CONFIG, now: new Date('2026-01-14T10:00:00Z') });
    expect(res.key).toBe('daily/2026-01-14.sqlite.gz.enc');
    expect(puts(client)).toEqual([res.key]);
    const body = client.calls.find((c) => c.name === 'PutObjectCommand').input.Body;
    const out = path.join(dir, 'restored.db');
    fs.writeFileSync(out, zlib.gunzipSync(svc.decryptBackup(body, KEY, res.key)));
    const r = new Database(out, { readonly: true });
    expect(r.prepare('SELECT v FROM t').get().v).toBe('seeded');
    expect(r.pragma('integrity_check', { simple: true })).toBe('ok');
    r.close();
    expect(tmpDirs().length).toBe(0);
  });

  it('adds a weekly object on Mondays (Paris date)', async () => {
    const client = fakeClient();
    await svc.runBackup({ client, db, config: CONFIG, now: new Date('2026-01-12T10:00:00Z') });
    expect(puts(client)).toEqual(['daily/2026-01-12.sqlite.gz.enc', 'weekly/2026-01-12.sqlite.gz.enc']);
    const [daily, weekly] = client.calls.filter((c) => c.name === 'PutObjectCommand').map((c) => c.input);
    expect(() => svc.decryptBackup(daily.Body, KEY, weekly.Key)).toThrow();
    expect(svc.decryptBackup(weekly.Body, KEY, weekly.Key).length).toBeGreaterThan(0);
  });

  it('uses the Paris date across the UTC boundary', async () => {
    // Sunday 23:30 UTC is already Monday 00:30 in Paris
    const monday = fakeClient();
    await svc.runBackup({ client: monday, db, config: CONFIG, now: new Date('2026-01-11T23:30:00Z') });
    expect(puts(monday)).toEqual(['daily/2026-01-12.sqlite.gz.enc', 'weekly/2026-01-12.sqlite.gz.enc']);
    // Monday 23:30 UTC is already Tuesday in Paris: no weekly
    const tuesday = fakeClient();
    await svc.runBackup({ client: tuesday, db, config: CONFIG, now: new Date('2026-01-12T23:30:00Z') });
    expect(puts(tuesday)).toEqual(['daily/2026-01-13.sqlite.gz.enc']);
  });

  it('deletes expired objects across paginated listings', async () => {
    const existing = Array.from({ length: 9 }, (_, i) => `daily/2026-01-${String(i + 1).padStart(2, '0')}.sqlite.gz.enc`);
    const client = fakeClient({ existing });
    const res = await svc.runBackup({ client, db, config: CONFIG, now: new Date('2026-01-14T10:00:00Z') });
    const del = client.calls.find((c) => c.name === 'DeleteObjectsCommand');
    expect(del.input.Delete.Objects.map((o) => o.Key).sort()).toEqual(existing.slice(0, 3));
    expect(res.deleted).toBe(3);
  });

  it('reports failed retention deletions and counts only successes', async () => {
    const existing = Array.from({ length: 9 }, (_, i) => `daily/2026-01-${String(i + 1).padStart(2, '0')}.sqlite.gz.enc`);
    const client = fakeClient({ existing });
    const send = client.send.bind(client);
    client.send = async (cmd) => {
      const res = await send(cmd);
      if (cmd.constructor.name === 'DeleteObjectsCommand') return { Errors: [{ Key: existing[0], Code: 'AccessDenied' }] };
      return res;
    };
    const res = await svc.runBackup({ client, db, config: CONFIG, now: new Date('2026-01-14T10:00:00Z') });
    expect(res).toMatchObject({ deleted: 2, failed: 1 });
    expect(client.calls.find((c) => c.name === 'DeleteObjectsCommand').input.Delete.Quiet).toBe(false);
  });

  describe('shrink and production guards', () => {
    const now = new Date('2026-01-14T10:00:00Z');
    afterEach(() => { vi.unstubAllEnvs(); });

    it('refuses to upload a backup under 50% of the latest daily one', async () => {
      const client = fakeClient({ existing: ['daily/2026-01-13.sqlite.gz.enc'] });
      const send = client.send.bind(client);
      client.send = async (cmd) => {
        const res = await send(cmd);
        if (cmd.constructor.name === 'ListObjectsV2Command') return { ...res, Contents: (res.Contents || []).map((o) => ({ ...o, Size: 10 ** 9 })) };
        return res;
      };
      await expect(svc.runBackup({ client, db, config: CONFIG, now })).rejects.toThrow(/under 50%/);
      expect(puts(client)).toEqual([]);
      vi.stubEnv('BACKUP_ALLOW_SHRINK', '1');
      await svc.runBackup({ client, db, config: CONFIG, now });
      expect(puts(client)).toEqual(['daily/2026-01-14.sqlite.gz.enc']);
    });

    it('refuses in production when DATA_DIR is unset', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('DATA_DIR', '');
      await expect(svc.runBackup({ client: fakeClient(), db, config: CONFIG, now })).rejects.toThrow(/DATA_DIR/);
    });
  });

  it('removes its temp dir when the upload fails', async () => {
    await expect(svc.runBackup({ client: fakeClient({ failPut: true }), db, config: CONFIG })).rejects.toThrow();
    expect(tmpDirs().length).toBe(0);
  });
});

describe('restore script', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-restoretest-')); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('refuses existing output and the live DB path', () => {
    const live = path.join(dir, 'spotcalendar.db');
    const existing = path.join(dir, 'exists.db');
    fs.writeFileSync(existing, 'x');
    expect(() => restore.assertSafeOutput(existing, live)).toThrow(/exists/);
    expect(() => restore.assertSafeOutput(live, live)).toThrow(/live/);
    expect(() => restore.assertSafeOutput(`${live}-wal`, live)).toThrow(/live/);
    expect(() => restore.assertSafeOutput(path.join(dir, 'sub', '..', 'spotcalendar.db'), live)).toThrow(/live|named/);
    expect(() => restore.assertSafeOutput(path.join(dir, 'spotcalendar.db.bak'), live)).toThrow(/named/);
    // symlinked directory pointing at the live directory
    const link = path.join(os.tmpdir(), `sillon-link-${process.pid}`);
    fs.symlinkSync(dir, link);
    try {
      expect(() => restore.assertSafeOutput(path.join(link, 'spotcalendar.db'), live)).toThrow();
    } finally { fs.rmSync(link, { force: true }); }
    expect(() => restore.assertSafeOutput(path.join(dir, 'missing', 'x.db'), live)).toThrow(/directory/);
    expect(restore.assertSafeOutput(path.join(dir, 'new.db'), live)).toBe(path.join(dir, 'new.db'));
  });

  it('restores an encrypted backup and passes the integrity check', () => {
    const src = path.join(dir, 'src.db');
    const d = new Database(src);
    d.exec('CREATE TABLE t (v TEXT)');
    d.close();
    const enc = svc.encryptBackup(zlib.gzipSync(fs.readFileSync(src)), KEY, 'daily/x');
    const out = path.join(dir, 'out.db');
    restore.restoreToFile(enc, KEY, out, path.join(dir, 'live.db'), 'daily/x');
    expect(restore.integrityCheck(out)).toBe('ok');
  });

  it('deletes a restored file that fails the integrity check', () => {
    const bad = path.join(dir, 'bad.db');
    fs.writeFileSync(bad, randomBytes(4096));
    expect(restore.verifyOrRemove(bad)).not.toBe('ok');
    expect(fs.existsSync(bad)).toBe(false);
    const good = path.join(dir, 'good.db');
    new Database(good).close();
    expect(restore.verifyOrRemove(good)).toBe('ok');
    expect(fs.existsSync(good)).toBe(true);
  });

  it('refuses to restore under a different object key', () => {
    const enc = svc.encryptBackup(zlib.gzipSync(Buffer.from('x')), KEY, 'daily/a');
    expect(() => restore.restoreToFile(enc, KEY, path.join(dir, 'o.db'), path.join(dir, 'live.db'), 'daily/b')).toThrow();
    expect(fs.existsSync(path.join(dir, 'o.db'))).toBe(false);
  });
});
