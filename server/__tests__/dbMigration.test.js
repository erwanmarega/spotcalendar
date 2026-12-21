import { it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

it('removes disabled tokens and backfills recent attempts only once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-db-'));
  const load = () => execFileSync(process.execPath, ['-e', "require('./services/guestSubscriptionService')"], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, DATA_DIR: dir },
  });
  load();
  const db = new Database(path.join(dir, 'spotcalendar.db'));
  try {
    db.exec(`INSERT INTO users (user_id, email, refresh_token, email_notifications)
      VALUES ('a','a@b.co','old',0), ('b','b@b.co','keep',1)`);
    db.prepare(`INSERT INTO guest_subscriptions (id, email, secret_hash, created_at)
      VALUES ('one','a@b.co','hash',?)`).run(new Date().toISOString());
    load();
    load();
    expect(db.prepare('SELECT refresh_token FROM users ORDER BY user_id').pluck().all()).toEqual(['', 'keep']);
    expect(db.prepare('SELECT COUNT(*) FROM guest_confirmation_attempts').pluck().get()).toBe(1);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true });
  }
});
