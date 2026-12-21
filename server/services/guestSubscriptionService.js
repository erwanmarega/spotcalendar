const crypto = require('crypto');
const db = require('../db');

const DAY_MS = 24 * 60 * 60 * 1000;
const quotaHash = (key) => crypto.createHash('sha256').update(key).digest('hex');

// Preserve the last day of attempts across upgrades without retaining deleted addresses.
db.transaction(() => {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const recent = db.prepare('SELECT id, email, created_at FROM guest_subscriptions WHERE created_at > ?').all(since);
  const insert = db.prepare('INSERT OR IGNORE INTO guest_confirmation_attempts (id, key_hash, created_at) VALUES (?, ?, ?)');
  for (const row of recent) insert.run(row.id, quotaHash(normalizeForCap(row.email)), row.created_at);
}).immediate();

const PENDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;

// Remove pending subscriptions that were never confirmed
function purgeStalePending() {
  db.prepare('DELETE FROM guest_confirmation_attempts WHERE created_at <= ?')
    .run(new Date(Date.now() - DAY_MS).toISOString());
  const cutoff = new Date(Date.now() - PENDING_MAX_AGE_MS).toISOString();
  return db.prepare("DELETE FROM guest_subscriptions WHERE status = 'pending' AND created_at < ?")
    .run(cutoff).changes;
}

// Strip +tag; for Gmail also drop dots and map googlemail.com to gmail.com
function normalizeForCap(email) {
  const at = email.lastIndexOf('@');
  let local = email.slice(0, at);
  let domain = email.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus > 0) local = local.slice(0, plus);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}

module.exports = { quotaHash, purgeStalePending, normalizeForCap };
