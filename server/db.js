const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(process.env.DATA_DIR || __dirname, 'spotcalendar.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    email_notifications INTEGER DEFAULT 0,
    last_email_sent TEXT
  );

  UPDATE users SET refresh_token = '' WHERE email_notifications IS NOT 1 AND refresh_token != '';

  CREATE TABLE IF NOT EXISTS guest_confirmation_attempts (
    id TEXT PRIMARY KEY,
    key_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_guest_attempts_created ON guest_confirmation_attempts (created_at);

  CREATE TABLE IF NOT EXISTS guest_subscriptions (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    artist_ids TEXT NOT NULL DEFAULT '[]',
    secret_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    confirm_token_hash TEXT,
    confirm_expires_at TEXT,
    created_at TEXT NOT NULL,
    confirmed_at TEXT,
    last_email_sent TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_guest_subscriptions_email ON guest_subscriptions (email);
  CREATE INDEX IF NOT EXISTS idx_guest_subscriptions_confirm ON guest_subscriptions (confirm_token_hash);
`);

if (!db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === 'consent_revision')) {
  db.exec('ALTER TABLE users ADD COLUMN consent_revision INTEGER NOT NULL DEFAULT 0');
}

// Migration: email_key = email normalized for abuse caps (no +tag, gmail dots)
if (!db.prepare('PRAGMA table_info(guest_subscriptions)').all().some((c) => c.name === 'email_key')) {
  db.exec('ALTER TABLE guest_subscriptions ADD COLUMN email_key TEXT');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_guest_subscriptions_email_key ON guest_subscriptions (email_key)');

module.exports = db;
