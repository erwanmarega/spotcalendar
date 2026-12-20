const db = require('../db');

const PENDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;

// Remove pending subscriptions that were never confirmed
function purgeStalePending() {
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

module.exports = { purgeStalePending, normalizeForCap };
