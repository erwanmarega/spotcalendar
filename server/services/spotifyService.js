const crypto = require('crypto');
const axios = require('../utils/spotifyHttp');

const clientId = process.env.SPOTIFY_CLIENT_ID;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

const REQUEST_TIMEOUT = 10000;
const MAX_FOLLOWED_ARTISTS = 500;
const ARTIST_CONCURRENCY = 5;
const COOLDOWN_MESSAGE = 'Spotify est très sollicité, réessaie dans un instant';

async function refreshSpotifyToken(refreshToken) {
  const exchange = (credentials) => axios({
    method: 'post',
    url: 'https://accounts.spotify.com/api/token',
    data: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      ...credentials,
    }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: REQUEST_TIMEOUT,
  });
  let response;
  try {
    response = await exchange({});
  } catch (error) {
    // Older confidential grants require client authentication.
    if (error.response?.data?.error !== 'invalid_client' || !clientSecret) throw error;
    response = await exchange({ client_secret: clientSecret });
  }
  if (!response.data.access_token) throw new Error('Missing Spotify access token');
  return response.data;
}

async function fetchAllFollowedArtists(accessToken) {
  const artists = [];
  let url = 'https://api.spotify.com/v1/me/following?type=artist&limit=50';
  while (url && artists.length < MAX_FOLLOWED_ARTISTS) {
    const { data } = await axios.get(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: REQUEST_TIMEOUT,
    });
    artists.push(...data.artists.items);
    url = data.artists.next || null;
  }
  return artists.slice(0, MAX_FOLLOWED_ARTISTS);
}

async function fetchRecentArtistIds(accessToken) {
  const { data } = await axios.get(
    'https://api.spotify.com/v1/me/player/recently-played?limit=50',
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: REQUEST_TIMEOUT }
  );
  return new Set(
    data.items.flatMap((item) => item.track.artists.map((a) => a.id))
  );
}

async function fetchRecentReleasesForArtist(accessToken, artistId, since) {
  const { data } = await axios.get(
    `https://api.spotify.com/v1/artists/${artistId}/albums?include_groups=album,single&limit=10&market=FR`,
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: REQUEST_TIMEOUT }
  );
  return data.items.filter((item) => item.release_date >= since);
}

async function fetchTopArtists(accessToken, timeRange) {
  const { data } = await axios.get(
    `https://api.spotify.com/v1/me/top/artists?limit=50&time_range=${timeRange}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: REQUEST_TIMEOUT }
  );
  return data.items;
}

async function fetchNewReleases(accessToken) {
  let releases = [];
  const pages = [0, 50];
  for (const offset of pages) {
    const { data } = await axios.get(
      `https://api.spotify.com/v1/browse/new-releases?limit=50&offset=${offset}`,
      { headers: { Authorization: `Bearer ${accessToken}` }, timeout: REQUEST_TIMEOUT }
    );
    releases.push(...data.albums.items);
  }
  return releases;
}

async function computeSmartReleases(accessToken) {
  const [followedArtists, topShort, topMedium, newReleases] = await Promise.all([
    fetchAllFollowedArtists(accessToken),
    fetchTopArtists(accessToken, 'short_term'),
    fetchTopArtists(accessToken, 'medium_term'),
    fetchNewReleases(accessToken),
  ]);

  const followedIds = new Set(followedArtists.map((a) => a.id));
  const topIds = new Set([...topShort, ...topMedium].map((a) => a.id));

  const allRelevantIds = new Set([...followedIds, ...topIds]);

  const results = [];
  for (const release of newReleases) {
    const matchedArtist = release.artists.find((a) => allRelevantIds.has(a.id));
    if (!matchedArtist) continue;

    const isFollowed = followedIds.has(matchedArtist.id);
    const isTop = topIds.has(matchedArtist.id);

    results.push({
      albumId: release.id,
      artiste: matchedArtist.name,
      titre: release.name,
      type: release.album_type,
      date: release.release_date,
      image: release.images?.[0]?.url || '',
      lienSpotify: release.external_urls.spotify,
      source: isFollowed && isTop ? 'both' : isFollowed ? 'followed' : 'top',
    });
  }

  results.sort((a, b) => b.date.localeCompare(a.date));
  return results;
}

async function computeMissedReleases(accessToken) {
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceStr = since.toISOString().split('T')[0];

  const [followedArtists, recentArtistIds] = await Promise.all([
    fetchAllFollowedArtists(accessToken),
    fetchRecentArtistIds(accessToken),
  ]);

  const missedArtists = followedArtists.filter((a) => !recentArtistIds.has(a.id));

  const releases = [];
  let failures = 0;
  let rateLimited = false;
  let next = 0;

  // Small worker pool: at most ARTIST_CONCURRENCY in-flight Spotify calls
  const worker = async () => {
    while (!rateLimited && next < missedArtists.length) {
      const artist = missedArtists[next++];
      try {
        const artistReleases = await fetchRecentReleasesForArtist(accessToken, artist.id, sinceStr);
        for (const release of artistReleases) {
          releases.push({
            artiste: artist.name,
            titre: release.name,
            type: release.album_type,
            date: release.release_date,
            image: release.images?.[0]?.url || '',
            lienSpotify: release.external_urls.spotify,
          });
        }
      } catch (e) {
        if (e.status === 503 || e.response?.status === 429) rateLimited = true;
        else failures++;
      }
    }
  };
  await Promise.all(Array.from({ length: ARTIST_CONCURRENCY }, worker));

  if (rateLimited) {
    const err = new Error(COOLDOWN_MESSAGE);
    err.status = 503;
    throw err;
  }
  if (failures > 0) {
    console.warn(`computeMissedReleases : ${failures} artiste(s) en échec sur ${missedArtists.length}`);
  }

  releases.sort((a, b) => b.date.localeCompare(a.date));
  return releases;
}

// ---- Per-token cache (15 min) + in-flight dedupe, used by the HTTP routes ----

const RESULT_TTL = 15 * 60 * 1000;
const RESULT_MAX_ENTRIES = 500;
const resultCache = new Map();
const inflight = new Map();

function cacheKey(accessToken, name) {
  return `${name}:${crypto.createHash('sha256').update(accessToken).digest('hex')}`;
}

function cached(name, compute) {
  return (accessToken) => {
    const key = cacheKey(accessToken, name);
    const hit = resultCache.get(key);
    if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
    if (hit) resultCache.delete(key);
    if (inflight.has(key)) return inflight.get(key);

    const p = (async () => compute(accessToken))()
      .then((value) => {
        if (resultCache.size >= RESULT_MAX_ENTRIES) resultCache.delete(resultCache.keys().next().value);
        resultCache.set(key, { value, expiresAt: Date.now() + RESULT_TTL });
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}

const getMissedReleases = cached('missed', computeMissedReleases);
const getSmartReleases = cached('smart', computeSmartReleases);

function __resetResultCache() {
  resultCache.clear();
  inflight.clear();
}

async function getClientCredentialsToken() {
  const response = await axios({
    method: 'post',
    url: 'https://accounts.spotify.com/api/token',
    data: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: REQUEST_TIMEOUT,
  });
  return response.data.access_token;
}

async function fetchDemoArtistImages(names) {
  const token = await getClientCredentialsToken();
  const results = await Promise.all(
    names.map(async (name) => {
      const { data } = await axios.get(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(name)}&type=artist&limit=1`,
        { headers: { Authorization: `Bearer ${token}` }, timeout: REQUEST_TIMEOUT }
      );
      const artist = data.artists.items[0];
      return {
        name,
        image: artist?.images?.[0]?.url || null,
        genres: artist?.genres || [],
      };
    })
  );
  return results;
}

module.exports = {
  refreshSpotifyToken,
  fetchAllFollowedArtists,
  fetchRecentArtistIds,
  fetchRecentReleasesForArtist,
  computeMissedReleases,
  computeSmartReleases,
  getMissedReleases,
  getSmartReleases,
  __resetResultCache,
  fetchDemoArtistImages,
};
