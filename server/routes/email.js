const express = require('express');
const axios = require('../utils/spotifyHttp');
const db = require('../db');
const { sendMissedReleasesEmail, generateUnsubscribeToken, getUserIdFromToken } = require('../services/emailService');
const { encrypt } = require('../utils/tokenCrypto');
const { setRefreshCookie } = require('./auth');
const { refreshSpotifyToken, computeMissedReleases } = require('../services/spotifyService');
const { apiPublicUrl } = require('../utils/publicUrl');
const { formPageHeaders } = require('../utils/formPageHeaders');

const router = express.Router();

async function getSpotifyUserId(token) {
  const { data } = await axios.get('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 10000,
  });
  if (!data.id) throw new Error('Missing Spotify user ID');
  return data.id;
}


router.use('/unsubscribe', formPageHeaders);

router.get('/email-preferences', async (req, res) => {
  const accessToken = req.cookies.access_token;
  if (!accessToken) {
    return res.status(401).json({ error: "Aucun token d'accès" });
  }

  try {
    const userId = await getSpotifyUserId(accessToken);
    const user = db.prepare('SELECT email_notifications FROM users WHERE user_id = ?').get(userId);
    res.json({ enabled: user ? Boolean(user.email_notifications) : false });
  } catch (error) {
    console.error('Erreur email-preferences GET :', error.response?.status || 500);
    res.status(error.status === 503 ? 503 : 500).json({ error: 'Erreur lors de la récupération des préférences' });
  }
});

router.post('/email-preferences', async (req, res) => {
  const accessToken = req.cookies.access_token;
  if (!accessToken) {
    return res.status(401).json({ error: "Aucun token d'accès" });
  }

  const { enabled } = req.body;
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: "Le champ 'enabled' doit être un booléen" });
  }

  try {
    const userId = await getSpotifyUserId(accessToken);
    const user = db.prepare('SELECT consent_revision FROM users WHERE user_id = ?').get(userId);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
    let stored = '';
    if (enabled) {
      const current = req.cookies.refresh_token;
      if (typeof current !== 'string' || !current) {
        return res.status(401).json({ error: 'Refresh token required' });
      }
      const refreshed = await refreshSpotifyToken(current);
      if (await getSpotifyUserId(refreshed.access_token) !== userId) {
        return res.status(403).json({ error: 'Spotify account mismatch' });
      }
      if (refreshed.refresh_token) setRefreshCookie(res, refreshed.refresh_token);
      stored = encrypt(refreshed.refresh_token || current);
    }
    // A concurrent unsubscribe must win while Spotify verifies the refresh cookie.
    const result = db.prepare(`
      UPDATE users SET email_notifications = ?, refresh_token = ?, consent_revision = consent_revision + 1
      WHERE user_id = ? AND consent_revision = ?
    `).run(enabled ? 1 : 0, stored, userId, user.consent_revision);
    if (!result.changes) return res.status(409).json({ error: 'Préférences modifiées, réessaie' });
    res.json({ enabled });
  } catch (error) {
    console.error('Erreur email-preferences POST :', error.response?.status || 500);
    res.status(error.status === 503 ? 503 : 500).json({ error: 'Erreur lors de la mise à jour des préférences' });
  }
});

router.post('/test-email', async (req, res) => {
  const accessToken = req.cookies.access_token;
  if (!accessToken) {
    return res.status(401).json({ error: "Aucun token d'accès" });
  }

  try {
    const userId = await getSpotifyUserId(accessToken);
    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ error: 'Utilisateur non trouvé en base' });
    }

    const releases = await computeMissedReleases(accessToken);
    if (releases.length === 0) {
      return res.json({ message: 'Aucune sortie manquée, email non envoyé' });
    }

    const token = generateUnsubscribeToken(user.user_id);
    const unsubscribeUrl = `${apiPublicUrl()}/api/unsubscribe/${token}`;
    await sendMissedReleasesEmail(user.email, releases, unsubscribeUrl);
    res.json({ message: `Email de test envoyé à ${user.email} avec ${releases.length} sorties` });
  } catch (error) {
    console.error('Erreur test-email :', error.response?.status || 500);
    res.status(error.status === 503 ? 503 : 500).json({ error: 'Erreur lors de l’envoi de l’email de test' });
  }
});

function invalidLinkPage(res) {
  return res.status(400).send(`
    <!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Lien invalide</title></head>
    <body style="margin:0;background:#0c0b0a;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;color:#fff;">
        <h1 style="font-size:22px;margin:16px 0 8px">Lien invalide</h1>
        <p style="color:#c9bfa9;font-size:14px">Ce lien de désinscription est incorrect ou a expiré.</p>
      </div>
    </body></html>
  `);
}

router.get('/unsubscribe/:token', (req, res) => {
  const userId = getUserIdFromToken(req.params.token);

  if (!userId) {
    return invalidLinkPage(res);
  }

  res.send(`
    <!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Se désabonner</title></head>
    <body style="margin:0;background:#0c0b0a;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;color:#fff;">
        <h1 style="font-size:22px;margin:16px 0 8px">Se désabonner ?</h1>
        <p style="color:#c9bfa9;font-size:14px">Tu ne recevras plus les emails hebdomadaires de Sillon.</p>
        <form method="POST" action="/api/unsubscribe/${encodeURIComponent(req.params.token)}" style="margin-top:24px;">
          <button type="submit" style="background:#f0c294;color:#0c0b0a;border:none;font-size:14px;font-weight:700;padding:10px 28px;border-radius:24px;cursor:pointer;">
            Confirmer la désinscription
          </button>
        </form>
      </div>
    </body></html>
  `);
});

router.post('/unsubscribe/:token', (req, res) => {
  const userId = getUserIdFromToken(req.params.token);

  if (!userId) {
    return invalidLinkPage(res);
  }

  if (userId.startsWith('g:')) {
    db.prepare('DELETE FROM guest_subscriptions WHERE id = ?').run(userId.slice(2));
  } else {
    db.prepare("UPDATE users SET consent_revision = consent_revision + 1, email_notifications = 0, refresh_token = '' WHERE user_id = ?").run(userId);
  }

  res.send(`
    <!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Désinscription confirmée</title></head>
    <body style="margin:0;background:#0c0b0a;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
      <div style="text-align:center;color:#fff;">
        <h1 style="font-size:22px;margin:16px 0 8px">Tu es désinscrit</h1>
        <p style="color:#c9bfa9;font-size:14px">Tu ne recevras plus les emails hebdomadaires de Sillon.</p>
        <p style="color:#535353;font-size:12px;margin-top:24px">Tu peux te réabonner à tout moment depuis l'application.</p>
      </div>
    </body></html>
  `);
});

module.exports = router;
