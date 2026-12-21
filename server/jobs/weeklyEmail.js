const cron = require('node-cron');
const db = require('../db');
const { refreshSpotifyToken, computeMissedReleases } = require('../services/spotifyService');
const { sendMissedReleasesEmail, generateUnsubscribeToken } = require('../services/emailService');
const { decrypt } = require('../utils/tokenCrypto');
const { apiPublicUrl } = require('../utils/publicUrl');
const { CRON_OPTIONS } = require('../utils/cronOptions');

cron.schedule('0 9 * * 1', async () => {
  console.log('[CRON] Démarrage envoi emails hebdomadaires...');

  const users = db.prepare('SELECT * FROM users WHERE email_notifications = 1').all();
  console.log(`[CRON] ${users.length} utilisateur(s) avec notifications activées`);

  for (const user of users) {
    try {
      const accessToken = await refreshSpotifyToken(decrypt(user.refresh_token));
      const releases = await computeMissedReleases(accessToken);

      if (releases.length > 0) {
        const token = generateUnsubscribeToken(user.user_id);
        const unsubscribeUrl = `${apiPublicUrl()}/api/unsubscribe/${token}`;
        await sendMissedReleasesEmail(user.email, releases, unsubscribeUrl);
        console.log(`[CRON] Email envoyé à l'utilisateur ${user.user_id} (${releases.length} sorties)`);
      } else {
        console.log(`[CRON] Aucune sortie pour l'utilisateur ${user.user_id}`);
      }

      db.prepare('UPDATE users SET last_email_sent = ? WHERE user_id = ?')
        .run(new Date().toISOString(), user.user_id);
    } catch (e) {
      if (e.response?.status === 400 && e.response?.data?.error === 'invalid_grant') {
        db.prepare('UPDATE users SET email_notifications = 0 WHERE user_id = ?').run(user.user_id);
        console.warn(`[CRON] Refresh token révoqué pour l'utilisateur ${user.user_id}, notifications désactivées`);
        continue;
      }
      console.error(`[CRON] Erreur pour l'utilisateur ${user.user_id}:`, e.message);
    }
  }

  console.log('[CRON] Emails hebdomadaires terminés');
}, CRON_OPTIONS);
