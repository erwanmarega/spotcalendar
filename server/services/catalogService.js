const axios = require('axios');

const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const LASTFM_API = 'https://ws.audioscrobbler.com/2.0/';

const ID_RE = /^[A-Za-z0-9]{22}$/;
const LASTFM_USER_RE = /^[A-Za-z][A-Za-z0-9_-]{1,14}$/;

const HOUR = 60 * 60 * 1000;
const TTL = {
  search: HOUR,
  releases: 6 * HOUR,
  discography: 6 * HOUR,
  playlist: 10 * 60 * 1000,
  lastfm: HOUR,
};

class CatalogError extends Error {
  constructor(status, message, upstreamStatus) {
    super(message);
    this.status = status;
    this.upstreamStatus = upstreamStatus;
  }
}

// ---- TTL cache ----

const DEFAULT_MAX_ENTRIES = 2000;

function createCache(ttlMs, maxEntries = DEFAULT_MAX_ENTRIES) {
  const map = new Map();
  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= Date.now()) {
        map.delete(key);
        return undefined;
      }
      // Refresh recency (LRU) while keeping the original expiry
      map.delete(key);
      map.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      if (map.has(key)) map.delete(key);
      else if (map.size >= maxEntries) map.delete(map.keys().next().value);
      map.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    clear() {
      map.clear();
    },
  };
}

const caches = {
  search: createCache(TTL.search),
  releases: createCache(TTL.releases),
  discography: createCache(TTL.discography, 300),
  playlist: createCache(TTL.playlist, 300),
  lastfm: createCache(TTL.lastfm),
  match: createCache(TTL.lastfm),
};

// Concurrent identical cache misses share one promise
const inflight = new Map();
function dedupe(name, key, fn) {
  const k = `${name}:${key}`;
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => fn())().finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

const REQUEST_TIMEOUT = 8000;
const COOLDOWN_MESSAGE = 'Spotify est très sollicité, réessaie dans un instant';
let spotifyCooldownUntil = 0;
const inCooldown = () => Date.now() < spotifyCooldownUntil;

let tokenState = { token: null, expiresAt: 0 };
let tokenPromise = null;

function __resetCaches() {
  Object.values(caches).forEach((c) => c.clear());
  tokenState = { token: null, expiresAt: 0 };
  tokenPromise = null;
  spotifyCooldownUntil = 0;
  inflight.clear();
}

// ---- Spotify client-credentials token ----

async function fetchToken() {
  const { data } = await axios({
    method: 'post',
    url: SPOTIFY_TOKEN_URL,
    data: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.SPOTIFY_CLIENT_ID,
      client_secret: process.env.SPOTIFY_CLIENT_SECRET,
    }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: REQUEST_TIMEOUT,
  });
  tokenState = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(0, (data.expires_in || 3600) - 60) * 1000,
  };
  return tokenState.token;
}

function getToken(forceRefresh = false) {
  if (!forceRefresh && tokenState.token && tokenState.expiresAt > Date.now()) {
    return Promise.resolve(tokenState.token);
  }
  if (!tokenPromise) {
    tokenPromise = fetchToken().finally(() => {
      tokenPromise = null;
    });
  }
  return tokenPromise;
}

// path is server-built, params are passed separately
async function spotifyGet(path, params) {
  let refreshed = false;
  for (;;) {
    if (inCooldown()) throw new CatalogError(503, COOLDOWN_MESSAGE);
    let token;
    try {
      token = await getToken(false);
    } catch (err) {
      console.error('Erreur token client credentials:', err.response?.status || err.code || err.message);
      throw new CatalogError(502, 'Service Spotify indisponible');
    }
    let res;
    try {
      res = await axios.get(`${SPOTIFY_API}/${path}`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
        validateStatus: () => true,
        timeout: REQUEST_TIMEOUT,
      });
    } catch (err) {
      console.error('Erreur réseau Spotify:', err.code || err.message);
      throw new CatalogError(502, 'Service Spotify indisponible');
    }
    if (res.status >= 200 && res.status < 300) return res.data;
    if (res.status === 401 && !refreshed) {
      refreshed = true;
      tokenState = { token: null, expiresAt: 0 };
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(Math.max(Number(res.headers?.['retry-after']) || 5, 1), 60);
      spotifyCooldownUntil = Date.now() + wait * 1000;
      console.error('Spotify 429, cooldown', wait, 's');
      throw new CatalogError(503, COOLDOWN_MESSAGE, 429);
    }
    console.error(`Erreur Spotify ${path.split('/')[0]}:`, res.status);
    if (res.status === 404 || res.status === 403) {
      throw new CatalogError(res.status, 'Ressource Spotify introuvable', res.status);
    }
    throw new CatalogError(502, 'Service Spotify indisponible', res.status);
  }
}

// ---- Helpers ----

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

const CONCURRENCY = 5;

function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function parsePlaylistId(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (ID_RE.test(value)) return value;
  let m = value.match(/^spotify:playlist:([A-Za-z0-9]{22})$/);
  if (m) return m[1];
  m = value.match(
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2,3}(?:-[A-Za-z]{2,4})?\/)?playlist\/([A-Za-z0-9]{22})\/?(?:[?#].*)?$/
  );
  return m ? m[1] : null;
}

function toArtistDTO(a) {
  return {
    id: a.id,
    name: a.name,
    images: a.images?.[0]?.url ? [{ url: a.images[0].url }] : [],
    genres: Array.isArray(a.genres) ? a.genres : [],
    external_urls: { spotify: a.external_urls?.spotify || '' },
  };
}

function toReleaseDTO(album, artistId) {
  const match = (album.artists || []).find((a) => a.id === artistId);
  return {
    albumId: album.id,
    artistId,
    artiste: match ? match.name : album.artists?.[0]?.name || '',
    titre: album.name,
    type: album.album_type,
    groupe: album.album_group,
    date: album.release_date,
    image: album.images?.[0]?.url || '',
    lienSpotify: album.external_urls?.spotify || '',
  };
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

// Pad partial dates ("2024", "2024-05") so string comparison is meaningful
function padDate(date) {
  const s = String(date || '');
  if (s.length === 4) return `${s}-01-01`;
  if (s.length === 7) return `${s}-01`;
  return s;
}

function monthsAgo(n) {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return isoDate(d);
}

function yearsAgo(n) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return isoDate(d);
}

// ---- Operations ----

async function searchArtists(q) {
  const key = q.toLowerCase();
  const cached = caches.search.get(key);
  if (cached) return cached;
  return dedupe('search', key, async () => {
    const data = await spotifyGet('search', { type: 'artist', limit: 10, q });
    const artists = (data.artists?.items || []).filter((a) => a && a.id).map(toArtistDTO);
    caches.search.set(key, artists);
    return artists;
  });
}

function fetchArtistRecent(artistId) {
  const cached = caches.releases.get(artistId);
  if (cached) return Promise.resolve(cached);
  return dedupe('releases', artistId, () => fetchArtistRecentUncached(artistId));
}

async function fetchArtistRecentUncached(artistId) {
  let data;
  try {
    data = await spotifyGet(`artists/${artistId}/albums`, {
      include_groups: 'album,single',
      limit: 10,
      market: 'FR',
    });
  } catch (err) {
    // Negative cache for non-existent artists only
    if (err.upstreamStatus === 404 || err.upstreamStatus === 400) caches.releases.set(artistId, []);
    throw err;
  }
  const releases = (data.items || []).map((album) => toReleaseDTO(album, artistId));
  caches.releases.set(artistId, releases);
  return releases;
}

async function getRecentReleases(artistIds) {
  const ids = [...new Set(artistIds)];
  const cutoff = monthsAgo(3);
  let successes = 0;
  let cooldownFailures = 0;
  const lists = await mapPool(ids, CONCURRENCY, async (id) => {
    try {
      const r = await fetchArtistRecent(id);
      successes++;
      return r;
    } catch (err) {
      if (err.status === 503) cooldownFailures++;
      return [];
    }
  });
  if (successes === 0 && cooldownFailures > 0) throw new CatalogError(503, COOLDOWN_MESSAGE);
  return lists
    .flat()
    .filter((r) => padDate(r.date) >= cutoff)
    .sort((a, b) => padDate(b.date).localeCompare(padDate(a.date)));
}

function getArtistDiscography(artistId) {
  const cached = caches.discography.get(artistId);
  if (cached === null) return Promise.reject(new CatalogError(404, 'Ressource Spotify introuvable', 404));
  if (cached) return Promise.resolve(cached);
  return dedupe('discography', artistId, () => fetchDiscographyUncached(artistId));
}

async function fetchDiscographyUncached(artistId) {
  const cutoff = yearsAgo(5);
  const releases = [];
  for (let page = 0; page < 10; page++) {
    let data;
    try {
      data = await spotifyGet(`artists/${artistId}/albums`, {
        include_groups: 'album,single,compilation,appears_on',
        limit: 50,
        offset: page * 50,
        market: 'FR',
      });
    } catch (err) {
      if (page === 0 && (err.upstreamStatus === 404 || err.upstreamStatus === 400)) {
        caches.discography.set(artistId, null);
        throw new CatalogError(404, 'Ressource Spotify introuvable', 404);
      }
      throw err;
    }
    const items = data.items || [];
    items.forEach((album) => releases.push(toReleaseDTO(album, artistId)));
    const last = items[items.length - 1];
    if (!data.next || !last || padDate(last.release_date) < cutoff) break;
  }
  caches.discography.set(artistId, releases);
  return releases;
}

async function fetchArtistsByIds(ids) {
  const batches = [];
  for (let i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
  const results = await mapPool(batches, CONCURRENCY, async (batch) => {
    const data = await spotifyGet('artists', { ids: batch.join(',') });
    return (data.artists || []).filter((a) => a && a.id).map(toArtistDTO);
  });
  const byId = new Map(results.flat().map((a) => [a.id, a]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

function importPlaylist(playlistId) {
  const cached = caches.playlist.get(playlistId);
  if (cached) return Promise.resolve(cached);
  return dedupe('playlist', playlistId, () => importPlaylistUncached(playlistId));
}

async function importPlaylistUncached(playlistId) {

  const ids = [];
  const seen = new Set();
  try {
    for (let offset = 0; offset < 500; offset += 100) {
      const data = await spotifyGet(`playlists/${playlistId}/tracks`, {
        limit: 100,
        offset,
        fields: 'items(track(artists(id,name))),next',
      });
      for (const item of data.items || []) {
        const track = item?.track;
        if (!track || track.is_local) continue;
        for (const a of track.artists || []) {
          if (isValidId(a?.id) && !seen.has(a.id)) {
            seen.add(a.id);
            ids.push(a.id);
          }
        }
      }
      if (!data.next) break;
    }
  } catch (err) {
    if (err.upstreamStatus === 404 || err.upstreamStatus === 403) {
      throw new CatalogError(404, 'Playlist introuvable ou privée');
    }
    throw err;
  }

  const artists = await fetchArtistsByIds(ids.slice(0, 200));
  const result = { artists, total: artists.length };
  caches.playlist.set(playlistId, result);
  return result;
}

async function fetchLastfmNames(user) {
  let res;
  try {
    res = await axios.get(LASTFM_API, {
      params: {
        method: 'user.gettopartists',
        user,
        api_key: process.env.LASTFM_API_KEY,
        format: 'json',
        limit: 50,
        period: '12month',
      },
      validateStatus: () => true,
      timeout: REQUEST_TIMEOUT,
    });
  } catch (err) {
    console.error('Erreur Last.fm:', err.code || err.message);
    throw new CatalogError(502, 'Service Last.fm indisponible');
  }
  const data = res.data;
  if (data && data.error === 6) throw new CatalogError(404, 'Utilisateur Last.fm introuvable');
  if (res.status < 200 || res.status >= 300 || !data || data.error) {
    console.error('Erreur Last.fm:', res.status, data?.error);
    throw new CatalogError(502, 'Service Last.fm indisponible');
  }
  const list = data.topartists?.artist;
  const arr = Array.isArray(list) ? list : list ? [list] : [];
  return arr.map((a) => a.name).filter((n) => typeof n === 'string' && n.trim());
}

async function matchArtistName(name) {
  const key = normalizeName(name);
  const cached = caches.match.get(key);
  if (cached !== undefined) return cached;
  return dedupe('match', key, async () => {
    const data = await spotifyGet('search', { type: 'artist', limit: 5, q: name });
    const found = (data.artists?.items || []).find((a) => a && a.id && normalizeName(a.name) === key);
    const dto = found ? toArtistDTO(found) : null;
    caches.match.set(key, dto);
    return dto;
  });
}

function importLastfm(user) {
  const cacheKey = user.toLowerCase();
  const cached = caches.lastfm.get(cacheKey);
  if (cached) return Promise.resolve(cached);
  return dedupe('lastfm', cacheKey, () => importLastfmUncached(user, cacheKey));
}

async function importLastfmUncached(user, cacheKey) {
  const names = await fetchLastfmNames(user);
  let cooldownHit = false;
  const matches = await mapPool(names, CONCURRENCY, async (name) => {
    if (cooldownHit) return null;
    try {
      return await matchArtistName(name);
    } catch (err) {
      if (err.status === 503) cooldownHit = true;
      return null;
    }
  });

  if (cooldownHit) throw new CatalogError(503, COOLDOWN_MESSAGE);

  const artists = [];
  const unmatched = [];
  const seen = new Set();
  matches.forEach((dto, i) => {
    if (!dto) unmatched.push(names[i]);
    else if (!seen.has(dto.id)) {
      seen.add(dto.id);
      artists.push(dto);
    }
  });

  const result = { artists, unmatched };
  caches.lastfm.set(cacheKey, result);
  return result;
}

module.exports = {
  CatalogError,
  ID_RE,
  LASTFM_USER_RE,
  isValidId,
  normalizeName,
  parsePlaylistId,
  toArtistDTO,
  toReleaseDTO,
  searchArtists,
  getRecentReleases,
  getArtistDiscography,
  importPlaylist,
  importLastfm,
  __resetCaches,
};
