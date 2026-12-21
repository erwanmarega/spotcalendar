import dayjs from "dayjs";

export const dayKey = (d) => d.format("YYYY-MM-DD");

export const getGreeting = () => {
  const h = dayjs().hour();
  if (h < 6)  return "Bonne nuit,";
  if (h < 12) return "Bonjour,";
  if (h < 18) return "Bon après-midi,";
  return "Bonsoir,";
};

export const getReleaseTag = (tag) => {
  if (!tag) return null;
  if (tag.diff === -1) return "Hier";
  if (tag.diff === 0)  return "Aujourd'hui";
  if (tag.diff === 1)  return "Demain";
  if (tag.diff <= 7)   return `J-${tag.diff}`;
  return tag.date.format("D MMM");
};

export const typeLabel = (type) =>
  type === "album" ? "Album" : type === "single" ? "Single" : "EP";

// ── Home tab helpers (pure: `today` is always injected) ──────────────────────
const dayDiff = (date, today) => date.startOf("day").diff(today.startOf("day"), "day");

const isTopArtist = (release, topArtists) =>
  topArtists.some((t) => (t?.name || "").toLowerCase() === (release.artiste || "").toLowerCase());

const pickBest = (candidates, topArtists) =>
  candidates.find((r) => isTopArtist(r, topArtists)) || candidates[0];

export const getFocusRelease = (releases, today, topArtists = []) => {
  const list = releases || [];
  const withDiff = list.map((r) => ({ r, d: dayDiff(r.date, today) }));

  const todays = withDiff.filter((x) => x.d === 0).map((x) => x.r);
  if (todays.length) return { release: pickBest(todays, topArtists), status: "today" };

  const upcoming = withDiff.filter((x) => x.d > 0 && x.d <= 30);
  if (upcoming.length) {
    const min = Math.min(...upcoming.map((x) => x.d));
    const best = upcoming.filter((x) => x.d === min).map((x) => x.r);
    return { release: pickBest(best, topArtists), status: "upcoming" };
  }

  const recent = withDiff.filter((x) => x.d < 0 && x.d >= -14);
  if (recent.length) {
    const max = Math.max(...recent.map((x) => x.d));
    const best = recent.filter((x) => x.d === max).map((x) => x.r);
    return { release: pickBest(best, topArtists), status: "recent" };
  }
  return null;
};

export const getJustReleased = (releases, today, { days = 30, limit = 12 } = {}) =>
  (releases || [])
    .filter((r) => {
      const d = dayDiff(r.date, today);
      return d <= 0 && d >= -days;
    })
    .sort((a, b) => b.date.valueOf() - a.date.valueOf())
    .slice(0, limit);

export const groupUpcoming = (releases, today) => {
  const upcoming = (releases || [])
    .filter((r) => dayDiff(r.date, today) > 0)
    .sort((a, b) => a.date.valueOf() - b.date.valueOf());
  const groups = [
    { key: "tomorrow", label: "Demain", items: upcoming.filter((r) => dayDiff(r.date, today) === 1) },
    { key: "week", label: "Cette semaine", items: upcoming.filter((r) => { const d = dayDiff(r.date, today); return d >= 2 && d <= 7; }) },
    { key: "later", label: "Plus tard", items: upcoming.filter((r) => dayDiff(r.date, today) > 7) },
  ];
  return groups.filter((g) => g.items.length > 0);
};

export const countThisWeek = (releases, today) => {
  const start = today.startOf("week");
  const end = today.endOf("week");
  return (releases || []).filter((r) => !r.date.isBefore(start) && !r.date.isAfter(end)).length;
};

export const isNewSince = (release, lastVisit, today) => {
  if (!lastVisit) return false;
  return release.date.isAfter(lastVisit) && dayDiff(release.date, today) <= 0;
};

export const getDaysLabel = (date, today) => {
  const d = dayDiff(date, today);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return "Demain";
  if (d > 1) return `J-${d}`;
  if (d === -1) return "Hier";
  return `Il y a ${-d} j`;
};

// Only allow https links to Spotify domains; anything else becomes an inert "#".
export const safeSpotifyUrl = (url) => {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (u.protocol === "https:" && (host === "spotify.com" || host.endsWith(".spotify.com") || host === "spotify.link")) return u.href;
  } catch { /* invalid URL */ }
  return "#";
};
