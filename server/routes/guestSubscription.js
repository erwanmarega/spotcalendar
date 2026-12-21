const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { sendGuestConfirmationEmail, describeError } = require('../services/emailService');
const { quotaHash, purgeStalePending, normalizeForCap } = require('../services/guestSubscriptionService');
const { apiPublicUrl } = require('../utils/publicUrl');
const { formPageHeaders } = require('../utils/formPageHeaders');

const router = express.Router();

router.use('/guest-subscription/confirm', formPageHeaders);

const LOCAL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const ARTIST_ID_RE = /^[A-Za-z0-9]{22}$/;
const MAX_ARTISTS = 200;
const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CONFIRM_MAILS_PER_DAY = 3;
const MAX_PENDING_ROWS = 50000;
const globalDailyMax = () => Number.parseInt(process.env.GUEST_CONFIRM_DAILY_MAX, 10) || 300;
const BEARER_RE = /^Bearer ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{20,100})$/;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

function parseEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length === 0 || email.length > 254) return null;
  const at = email.indexOf('@');
  if (at < 1 || at !== email.lastIndexOf('@')) return null;
  const local = email.slice(0, at);
  if (local.length > 64 || !LOCAL_RE.test(local) || !DOMAIN_RE.test(email.slice(at + 1))) return null;
  return email;
}

function parseArtistIds(value) {
  if (!Array.isArray(value) || value.length > MAX_ARTISTS) return null;
  if (!value.every((id) => typeof id === 'string' && ARTIST_ID_RE.test(id))) return null;
  return [...new Set(value)];
}

function page(res, status, title, message, form = '') {
  return res.status(status).send(`
    <!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>${title}</title></head>
    <body style="margin:0;background:#0c0b0a;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;color:#fff;">
        <h1 style="font-size:22px;margin:16px 0 8px">${title}</h1>
        <p style="color:#c9bfa9;font-size:14px">${message}</p>
        ${form}
      </div>
    </body></html>
  `);
}

const invalidPage = (res) => page(res, 400, 'Lien invalide ou expiré',
  'Ce lien de confirmation est incorrect ou a expiré. Tu peux refaire une demande depuis l’application.');

function findPendingByToken(token) {
  if (typeof token !== 'string' || token.length > 200) return null;
  const row = db.prepare("SELECT * FROM guest_subscriptions WHERE confirm_token_hash = ? AND status = 'pending'")
    .get(sha256(token));
  if (!row || !row.confirm_expires_at || new Date(row.confirm_expires_at).getTime() < Date.now()) return null;
  return row;
}

// Bearer <id>.<secret>: 401 if malformed/wrong secret, 404 if the id is unknown
function requireSubscription(req, res, next) {
  const match = BEARER_RE.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ error: 'Abonnement introuvable' });

  const row = db.prepare('SELECT * FROM guest_subscriptions WHERE id = ?').get(match[1]);
  if (!row) return res.status(404).json({ error: 'Abonnement introuvable' });

  const expected = Buffer.from(row.secret_hash, 'hex');
  const given = Buffer.from(sha256(match[2]), 'hex');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return res.status(401).json({ error: 'Abonnement introuvable' });
  }

  req.subscription = row;
  next();
}

// Serialize quota checks and both inserts across SQLite connections.
const reserveConfirmation = db.transaction((id, secret, email, artistIds) => {
  purgeStalePending();

  const now = Date.now();

  const emailKey = normalizeForCap(email);
  const keyHash = quotaHash(emailKey);

  const perEmail = db.prepare('SELECT COUNT(*) AS n FROM guest_confirmation_attempts WHERE key_hash = ?')
    .get(keyHash).n;
  const global = db.prepare('SELECT COUNT(*) AS n FROM guest_confirmation_attempts').get().n;
  const pending = db.prepare("SELECT COUNT(*) AS n FROM guest_subscriptions WHERE status = 'pending'").get().n;

  // Over a cap: no row, no mail, same 202 shape (the client forgets the unknown id on its next 404)
  const blocked = perEmail >= MAX_CONFIRM_MAILS_PER_DAY ? 'per-email'
    : global >= globalDailyMax() ? 'global-daily'
      : pending >= MAX_PENDING_ROWS ? 'pending-cap' : null;
  if (blocked) {
    console.warn(`[guest] confirmation skipped (${blocked}): last24h=${global} pending=${pending}`);
    return null;
  }

  const confirmToken = randomToken();
  db.prepare('INSERT INTO guest_confirmation_attempts (id, key_hash, created_at) VALUES (?, ?, ?)')
    .run(id, keyHash, new Date(now).toISOString());
  db.prepare(`
    INSERT INTO guest_subscriptions
      (id, email, email_key, artist_ids, secret_hash, status, confirm_token_hash, confirm_expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).run(
    id,
    email,
    emailKey,
    JSON.stringify(artistIds),
    sha256(secret),
    sha256(confirmToken),
    new Date(now + CONFIRM_TTL_MS).toISOString(),
    new Date(now).toISOString(),
  );
  return confirmToken;
});

router.post('/guest-subscription', async (req, res) => {
  const email = parseEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: 'Adresse email invalide' });
  const artistIds = parseArtistIds(req.body?.artistIds);
  if (!artistIds) return res.status(400).json({ error: 'Liste d’artistes invalide' });

  try {
    const id = crypto.randomUUID();
    const secret = randomToken();
    const confirmToken = reserveConfirmation.immediate(id, secret, email, artistIds);
    if (!confirmToken) return res.status(202).json({ id, secret, status: 'pending' });

    // Not awaited: response time must not reveal whether a mail was sent
    const confirmUrl = `${apiPublicUrl()}/api/guest-subscription/confirm/${confirmToken}`;
    sendGuestConfirmationEmail(email, confirmUrl).catch((e) => {
      console.error('Erreur envoi email de confirmation :', describeError(e));
    });

    res.status(202).json({ id, secret, status: 'pending' });
  } catch (error) {
    console.error('Erreur guest-subscription POST :', describeError(error));
    res.status(500).json({ error: 'Erreur lors de la création de l’abonnement' });
  }
});

router.get('/guest-subscription/confirm/:token', (req, res) => {
  if (!findPendingByToken(req.params.token)) return invalidPage(res);

  const action = `/api/guest-subscription/confirm/${encodeURIComponent(req.params.token)}`;
  page(res, 200, 'Confirmer ton abonnement ?',
    'Tu recevras chaque lundi les sorties de la semaine des artistes que tu suis sur Sillon.',
    `<form method="POST" action="${action}" style="margin-top:24px;">
      <button type="submit" style="background:#f0c294;color:#0c0b0a;border:none;font-size:14px;font-weight:700;padding:10px 28px;border-radius:24px;cursor:pointer;">
        Confirmer mon abonnement
      </button>
    </form>`);
});

router.post('/guest-subscription/confirm/:token', (req, res) => {
  const confirm = db.transaction(() => {
    const row = findPendingByToken(req.params.token);
    if (!row) return false;
    db.prepare(`
      UPDATE guest_subscriptions
      SET status = 'active', confirmed_at = ?, confirm_token_hash = NULL, confirm_expires_at = NULL
      WHERE id = ?
    `).run(new Date().toISOString(), row.id);
    // A shared quota key does not prove ownership of another mailbox.
    db.prepare('DELETE FROM guest_subscriptions WHERE email = ? AND id != ?').run(row.email, row.id);
    return true;
  });
  if (!confirm.immediate()) return invalidPage(res);

  page(res, 200, 'Abonnement confirmé', 'Tu recevras tes sorties chaque lundi.');
});

router.get('/guest-subscription', requireSubscription, (req, res) => {
  res.json({ status: req.subscription.status });
});

router.put('/guest-subscription/artists', requireSubscription, (req, res) => {
  const artistIds = parseArtistIds(req.body?.artistIds);
  if (!artistIds) return res.status(400).json({ error: 'Liste d’artistes invalide' });

  db.prepare('UPDATE guest_subscriptions SET artist_ids = ? WHERE id = ?')
    .run(JSON.stringify(artistIds), req.subscription.id);
  res.status(204).end();
});

router.delete('/guest-subscription', requireSubscription, (req, res) => {
  db.prepare('DELETE FROM guest_subscriptions WHERE id = ?').run(req.subscription.id);
  res.status(204).end();
});

module.exports = router;
