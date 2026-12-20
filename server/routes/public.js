const express = require('express');
const catalog = require('../services/catalogService');

const router = express.Router();

function handleError(res, err) {
  if (err instanceof catalog.CatalogError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('Erreur catalogue public:', err.message);
  return res.status(502).json({ error: 'Service indisponible, réessaie plus tard' });
}

router.get('/public/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 1 || q.length > 100) {
    return res.status(400).json({ error: 'Recherche invalide' });
  }
  try {
    res.json({ artists: await catalog.searchArtists(q) });
  } catch (err) {
    handleError(res, err);
  }
});

router.post('/public/releases', async (req, res) => {
  const ids = req.body?.artistIds;
  if (
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > 200 ||
    !ids.every(catalog.isValidId)
  ) {
    return res.status(400).json({ error: 'Liste d’artistes invalide' });
  }
  try {
    res.json({ releases: await catalog.getRecentReleases([...new Set(ids)]) });
  } catch (err) {
    handleError(res, err);
  }
});

router.get('/public/artists/:id/albums', async (req, res) => {
  if (!catalog.isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Identifiant d’artiste invalide' });
  }
  try {
    res.json({ releases: await catalog.getArtistDiscography(req.params.id) });
  } catch (err) {
    if (err instanceof catalog.CatalogError && err.upstreamStatus === 404) {
      return res.status(404).json({ error: 'Artiste introuvable' });
    }
    handleError(res, err);
  }
});

router.get('/public/import/playlist', async (req, res) => {
  const id = catalog.parsePlaylistId(req.query.url);
  if (!id) return res.status(400).json({ error: 'Lien de playlist invalide' });
  try {
    res.json(await catalog.importPlaylist(id));
  } catch (err) {
    handleError(res, err);
  }
});

router.get('/public/import/lastfm', async (req, res) => {
  if (!process.env.LASTFM_API_KEY) {
    return res.status(503).json({ error: 'Import Last.fm indisponible' });
  }
  const user = typeof req.query.user === 'string' ? req.query.user.trim() : '';
  if (!catalog.LASTFM_USER_RE.test(user)) {
    return res.status(400).json({ error: 'Nom d’utilisateur Last.fm invalide' });
  }
  try {
    res.json(await catalog.importLastfm(user));
  } catch (err) {
    handleError(res, err);
  }
});

module.exports = router;
