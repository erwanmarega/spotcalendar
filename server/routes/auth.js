const crypto = require('node:crypto');
const express = require('express');
const axios = require('../utils/spotifyHttp');
const { refreshSpotifyToken } = require('../services/spotifyService');
const db = require('../db');
const { encrypt } = require('../utils/tokenCrypto');

const router = express.Router();

const clientId = process.env.SPOTIFY_CLIENT_ID;
const redirectUri = process.env.REDIRECT_URI;

function cookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
  };
}

function setRefreshCookie(res, token) {
  res.cookie('refresh_token', token, { ...cookieOptions(), maxAge: 30 * 24 * 60 * 60 * 1000 });
}

function setCookies(res, data) {
  const cookieOpts = cookieOptions();
  res.cookie('access_token', data.access_token, { ...cookieOpts, maxAge: data.expires_in * 1000 });
  res.cookie('expires_at', (Date.now() + data.expires_in * 1000).toString(), { ...cookieOpts, maxAge: data.expires_in * 1000 });
  res.cookie('token_type', data.token_type || 'Bearer', { ...cookieOpts, maxAge: data.expires_in * 1000 });
}

const pending = new Map();
const ttl = 10 * 60 * 1000;
const oauthCookie = 'oauth_session';
const random = () => crypto.randomBytes(32).toString('base64url');

router.post('/oauth/start', (req, res) => {
  const now = Date.now();
  for (const [key, entry] of pending) {
    if (entry.expiresAt > now) break;
    pending.delete(key);
  }
  pending.delete(req.cookies[oauthCookie]);
  if (pending.size >= 5000) return res.sendStatus(503);

  const session = random();
  const state = random();
  const verifier = random();
  pending.set(session, { state, verifier, expiresAt: now + ttl });
  res.cookie(oauthCookie, session, { ...cookieOptions(), maxAge: ttl });
  res.set('Cache-Control', 'no-store').json({
    state,
    challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
  });
});

router.post('/token', async (req, res) => {
  const { code, state } = req.body || {};

  if (typeof code !== 'string' || !code || code.length > 4096) {
    return res.status(400).json({ error: 'Aucun code fourni dans la requête' });
  }

  const session = req.cookies[oauthCookie];
  const entry = pending.get(session);
  if (!entry || entry.expiresAt <= Date.now() || state !== entry.state) {
    return res.status(400).json({ error: 'Session OAuth invalide ou expirée' });
  }
  pending.delete(session);
  res.clearCookie(oauthCookie, cookieOptions());

  try {
    const response = await axios({
      timeout: 10000,
      method: 'post',
      url: 'https://accounts.spotify.com/api/token',
      data: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        code_verifier: entry.verifier,
        redirect_uri: redirectUri,
        client_id: clientId,
      }),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    setCookies(res, response.data);

    setRefreshCookie(res, response.data.refresh_token);

    try {
      const meResponse = await axios.get('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${response.data.access_token}` },
        timeout: 10000,
      });
      const { id, email } = meResponse.data;
      if (id && email) {
        db.prepare(`
          INSERT INTO users (user_id, email, refresh_token)
          VALUES (?, ?, '')
          ON CONFLICT(user_id) DO UPDATE SET
            email = excluded.email,
            refresh_token = CASE WHEN users.email_notifications = 1 THEN ? ELSE '' END
        `).run(id, email, encrypt(response.data.refresh_token));
      }
    } catch (dbErr) {
      console.error("Erreur lors de la persistance de l'utilisateur :", dbErr.response?.status);
    }

    res.json({ message: 'Tokens stockés dans les cookies' });
  } catch (error) {
    if (error.status === 503) return res.status(503).json({ error: 'Service indisponible' });
    console.error("Erreur lors de l'échange du code :", error.response?.status);
    res.status(500).json({ error: "Échec de l'échange du code contre le jeton" });
  }
});

router.post('/refresh-token', async (req, res) => {
  const refreshToken = req.cookies.refresh_token;

  if (!refreshToken) {
    return res.status(400).json({ error: 'Aucun refresh_token fourni' });
  }

  try {
    const data = await refreshSpotifyToken(refreshToken);
    setCookies(res, data);

    if (data.refresh_token) {
      setRefreshCookie(res, data.refresh_token);

      // Spotify rotated the refresh token: keep the stored copy in sync
      try {
        const meResponse = await axios.get('https://api.spotify.com/v1/me', {
          headers: { Authorization: `Bearer ${data.access_token}` },
          timeout: 10000,
        });
        if (meResponse.data?.id) {
          db.prepare('UPDATE users SET refresh_token = ? WHERE user_id = ? AND email_notifications = 1')
            .run(encrypt(data.refresh_token), meResponse.data.id);
        }
      } catch (dbErr) {
        console.error('Erreur lors de la mise à jour du refresh token :', dbErr.response?.status);
      }
    }

    res.json({ message: 'Tokens rafraîchis' });
  } catch (error) {
    if (error.status === 503) return res.status(503).json({ error: 'Service indisponible' });
    console.error('Erreur lors du rafraîchissement du jeton :', error.response?.status);
    res.status(500).json({ error: 'Échec du rafraîchissement du jeton' });
  }
});

router.get('/check-tokens', (req, res) => {
  res.json({
    access_token_exists: !!req.cookies.access_token,
    refresh_token_exists: !!req.cookies.refresh_token,
    expires_at: req.cookies.expires_at || null,
    token_type: req.cookies.token_type || null,
  });
});

router.post('/logout', (req, res) => {
  pending.delete(req.cookies[oauthCookie]);
  res.clearCookie(oauthCookie, cookieOptions());
  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
  res.clearCookie('expires_at');
  res.clearCookie('token_type');
  res.json({ message: 'Déconnexion réussie, cookies supprimés' });
});

module.exports = router;

module.exports.setCookies = setCookies;
module.exports.setRefreshCookie = setRefreshCookie;
