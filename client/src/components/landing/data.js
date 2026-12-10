// Fictional artists and releases for the landing page visuals.
// Covers are generated images in client/public/landing/ (640×640 WebP + 64×64 blur placeholder).

export const HERO_IMAGE = {
  src: "/landing/hero-1920.webp",
  srcSet: "/landing/hero-1080.webp 1080w, /landing/hero-1920.webp 1920w",
  width: 1920,
  height: 1072,
  alt: "Vinyle à moitié sorti de sa pochette, casque crème et carnet sur un bureau en noyer, lumière chaude de fin de soirée",
};

export const RELEASES = [
  { id: 1, artist: "Nocturne 75", title: "Toits de zinc", genre: "french rap", type: "Album", day: 11, when: "Aujourd'hui" },
  { id: 2, artist: "Ayo Lumen", title: "Terracotta", genre: "afrobeat", type: "Single", day: 11, when: "Aujourd'hui" },
  { id: 3, artist: "Velours", title: "Bordeaux", genre: "r&b", type: "EP", day: 12, when: "Demain" },
  { id: 4, artist: "Kilo Ondes", title: "Échangeur", genre: "electronic", type: "Single", day: 14, when: "Lundi" },
  { id: 5, artist: "Marin Auclair", title: "Cordes sensibles", genre: "score", type: "Album", day: 16, when: "Mercredi" },
  { id: 6, artist: "Les Prés", title: "Vélo d'été", genre: "indie pop", type: "Single", day: 18, when: "Vendredi" },
  { id: 7, artist: "Quartet Fumé", title: "Minuit au Sunset", genre: "jazz", type: "EP", day: 18, when: "Vendredi" },
  { id: 8, artist: "Disco Sœur", title: "Miroir", genre: "house", type: "Single", day: 22, when: "Mardi" },
].map((r) => ({
  ...r,
  cover: `/landing/cover-${r.id}.webp`,
  coverBlur: `/landing/cover-${r.id}-blur.webp`,
  alt: `Pochette de « ${r.title} » par ${r.artist}`,
}));

export const GENRES = ["french rap", "afrobeat", "r&b", "electronic", "score", "indie pop", "jazz", "house"];

// Showcase month = real December 2026 (starts on a Tuesday, index 1). "Today" is Friday 11 (release day),
// so the `when` labels above must stay consistent with these day numbers.
export const SHOWCASE_MONTH = { label: "Décembre", firstWeekday: 1, days: 31, today: 11 };
