import { safeSpotifyUrl } from "./helpers";

const MODE_KEY = "spotcal:guestMode";
const ARTISTS_KEY = "spotcal:guestArtists";
const STORAGE_VERSION = 1;
const ID_RE = /^[A-Za-z0-9]{22}$/;

export const GUEST_ARTISTS_MAX = 200;

export const isGuestMode = () => {
  try { return localStorage.getItem(MODE_KEY) === "1"; } catch { return false; }
};

export const enterGuestMode = () => {
  try { localStorage.setItem(MODE_KEY, "1"); } catch { /* storage unavailable */ }
};

// Only removes the flag: the artist list is kept so the user can come back.
export const exitGuestMode = () => {
  try { localStorage.removeItem(MODE_KEY); } catch { /* storage unavailable */ }
};

export const sanitizeArtist = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const { id, name } = raw;
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  if (typeof name !== "string" || !name.trim()) return null;

  const images = [];
  if (Array.isArray(raw.images)) {
    for (const img of raw.images) {
      if (typeof img?.url !== "string") continue;
      try {
        if (new URL(img.url).protocol === "https:") { images.push({ url: img.url }); break; }
      } catch { /* invalid URL */ }
    }
  }

  const genres = Array.isArray(raw.genres)
    ? raw.genres.filter((g) => typeof g === "string").slice(0, 10).map((g) => g.slice(0, 60))
    : [];

  const safe = safeSpotifyUrl(raw.external_urls?.spotify);
  const spotify = safe !== "#" ? safe : `https://open.spotify.com/artist/${id}`;

  return { id, name: name.slice(0, 200), images, genres, external_urls: { spotify } };
};

export const loadGuestArtists = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(ARTISTS_KEY));
    if (!parsed || parsed.v !== STORAGE_VERSION || !Array.isArray(parsed.artists)) return [];
    return mergeArtists([], parsed.artists).list;
  } catch { return []; }
};

export const saveGuestArtists = (list) => {
  try {
    localStorage.setItem(ARTISTS_KEY, JSON.stringify({ v: STORAGE_VERSION, artists: list }));
  } catch { /* storage unavailable or full */ }
};

export const mergeArtists = (current, incoming) => {
  const list = [...(current || [])];
  const seen = new Set(list.map((a) => a.id));
  let added = 0;
  let skipped = 0;
  for (const raw of incoming || []) {
    const artist = sanitizeArtist(raw);
    if (!artist || seen.has(artist.id) || list.length >= GUEST_ARTISTS_MAX) { skipped++; continue; }
    seen.add(artist.id);
    list.push(artist);
    added++;
  }
  return { list, added, skipped };
};

export const removeArtist = (list, id) => (list || []).filter((a) => a.id !== id);
