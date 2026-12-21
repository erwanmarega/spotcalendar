const cron = require('node-cron');
const db = require('../db');
const catalog = require('../services/catalogService');
const { sendGuestDigestEmail, generateUnsubscribeToken, describeError } = require('../services/emailService');
const { purgeStalePending } = require('../services/guestSubscriptionService');
const { apiPublicUrl } = require('../utils/publicUrl');
const { CRON_OPTIONS } = require('../utils/cronOptions');

const DAY_MS = 24 * 60 * 60 * 1000;

// Pad partial dates ("2024", "2024-05") so string comparison is meaningful
function padDate(date) {
  const s = String(date || '');
  if (s.length === 4) return `${s}-01-01`;
  if (s.length === 7) return `${s}-01`;
  return s;
}

// Mutable so tests can run without real waits
const timing = { throttleMs: 600, rateLimitWaitMs: 2000 };
const MAX_FAILED_RATIO = 0.2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let running = false;
let lastSendAt = 0;

async function throttledSend(email, releases, unsubscribeUrl) {
  const wait = lastSendAt + timing.throttleMs - Date.now();
  if (wait > 0) await sleep(wait);
  try {
    await sendGuestDigestEmail(email, releases, unsubscribeUrl);
  } catch (e) {
    if (e.statusCode !== 429) throw e;
    await sleep(timing.rateLimitWaitMs);
    await sendGuestDigestEmail(email, releases, unsubscribeUrl);
  } finally {
    lastSendAt = Date.now();
  }
}

async function runGuestDigest() {
  if (running) {
    console.warn('[CRON] Récap abonnés sans compte déjà en cours, exécution ignorée');
    return;
  }
  running = true;
  try {
    await processRows();
  } finally {
    running = false;
  }
}

async function processRows() {
  console.log('[CRON] Démarrage récap hebdomadaire des abonnés sans compte...');

  const now = Date.now();
  const resendCutoff = new Date(now - 6 * DAY_MS).toISOString();
  const releaseCutoff = new Date(now - 7 * DAY_MS).toISOString().slice(0, 10);

  const rows = db.prepare(`
    SELECT * FROM guest_subscriptions
    WHERE status = 'active' AND (last_email_sent IS NULL OR last_email_sent < ?)
  `).all(resendCutoff);
  console.log(`[CRON] ${rows.length} abonné(s) sans compte à traiter`);

  const claim = db.prepare(`
    UPDATE guest_subscriptions SET last_email_sent = ?
    WHERE id = ? AND (last_email_sent IS NULL OR last_email_sent < ?)
  `);
  const restore = db.prepare('UPDATE guest_subscriptions SET last_email_sent = ? WHERE id = ?');

  for (const row of rows) {
    let artistIds = [];
    try {
      artistIds = JSON.parse(row.artist_ids);
    } catch {
      artistIds = [];
    }
    if (!Array.isArray(artistIds) || artistIds.length === 0) continue;

    // Claim the row so a concurrent run cannot send the same recap twice
    if (claim.run(new Date().toISOString(), row.id, resendCutoff).changes !== 1) continue;

    try {
      const { releases: all, failed, total } = await catalog.getRecentReleasesDetailed(artistIds);
      if (total > 0 && failed / total > MAX_FAILED_RATIO) {
        console.warn(`[CRON] Données incomplètes pour l'abonné ${row.id} (${failed}/${total} échecs), report`);
        restore.run(row.last_email_sent, row.id);
        continue;
      }

      const releases = all.filter((r) => padDate(r.date) >= releaseCutoff);
      if (releases.length > 0) {
        const token = generateUnsubscribeToken(`g:${row.id}`);
        const unsubscribeUrl = `${apiPublicUrl()}/api/unsubscribe/${token}`;
        await throttledSend(row.email, releases, unsubscribeUrl);
        console.log(`[CRON] Récap envoyé à l'abonné ${row.id} (${releases.length} sorties)`);
      } else {
        console.log(`[CRON] Aucune sortie pour l'abonné ${row.id}`);
      }
    } catch (e) {
      restore.run(row.last_email_sent, row.id);
      if (e.status === 503) {
        console.warn('[CRON] Spotify en cooldown, arrêt du récap (prochain passage de rattrapage)');
        break;
      }
      console.error(`[CRON] Erreur pour l'abonné ${row.id}:`, describeError(e));
    }
  }

  console.log('[CRON] Récap hebdomadaire des abonnés sans compte terminé');
}

// 09:15 Paris time plus catch-up runs: rows already sent are skipped by the 6-day check
cron.schedule('15 9,12,18 * * 1', runGuestDigest, CRON_OPTIONS);

cron.schedule('0 3 * * *', () => {
  const removed = purgeStalePending();
  console.log(`[CRON] ${removed} abonnement(s) en attente purgé(s)`);
}, CRON_OPTIONS);

module.exports = { runGuestDigest, timing };
