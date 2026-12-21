const cron = require('node-cron');
const db = require('../db');
const { refreshSpotifyToken, computeMissedReleases } = require('../services/spotifyService');
const { sendMissedReleasesEmail, generateUnsubscribeToken } = require('../services/emailService');
const { decrypt, encrypt } = require('../utils/tokenCrypto');
const { apiPublicUrl } = require('../utils/publicUrl');
const { CRON_OPTIONS } = require('../utils/cronOptions');

async function runWeeklyEmail() {
  const cutoff = new Date(Date.now() - 6 * 86400000).toISOString();
  const users = db.prepare(`
    SELECT * FROM users WHERE email_notifications = 1
      AND (last_email_sent IS NULL OR last_email_sent < ?)
  `).all(cutoff);
  const claim = db.prepare(`
    UPDATE users SET last_email_sent = ?
    WHERE user_id = ? AND email_notifications = 1 AND refresh_token = ?
      AND (last_email_sent IS NULL OR last_email_sent < ?)
  `);
  const restore = db.prepare('UPDATE users SET last_email_sent = ? WHERE user_id = ? AND last_email_sent = ?');

  for (const user of users) {
    const claimedAt = new Date().toISOString();
    if (!claim.run(claimedAt, user.user_id, user.refresh_token, cutoff).changes) continue;
    try {
      const { access_token: accessToken, refresh_token: refreshToken } = await refreshSpotifyToken(decrypt(user.refresh_token));
      if (refreshToken) {
        // Never overwrite a newer browser login or restore a token after opt-out.
        db.prepare(`
          UPDATE users SET refresh_token = ?
          WHERE user_id = ? AND email_notifications = 1 AND refresh_token = ?
        `).run(encrypt(refreshToken), user.user_id, user.refresh_token);
      }
      const releases = await computeMissedReleases(accessToken);
      if (!releases.length) continue;
      const active = db.prepare('SELECT email FROM users WHERE user_id = ? AND email_notifications = 1')
        .get(user.user_id);
      if (!active) continue;
      const token = generateUnsubscribeToken(user.user_id);
      await sendMissedReleasesEmail(active.email, releases, `${apiPublicUrl()}/api/unsubscribe/${token}`);
    } catch (e) {
      restore.run(user.last_email_sent, user.user_id, claimedAt);
      if (e.response?.status === 400 && e.response?.data?.error === 'invalid_grant') {
        db.prepare(`
          UPDATE users SET consent_revision = consent_revision + 1, email_notifications = 0, refresh_token = ''
          WHERE user_id = ? AND refresh_token = ?
        `).run(user.user_id, user.refresh_token);
        continue;
      }
      console.error('[CRON] Weekly email failed', e.response?.status || 500);
    }
  }
}

cron.schedule('0 9 * * 1', runWeeklyEmail, CRON_OPTIONS);
module.exports = { runWeeklyEmail };
