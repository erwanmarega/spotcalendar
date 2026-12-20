const at = (today, n) => today.add(n, "day").format("YYYY-MM-DD");

export const buildDemoReleases = (today) => [
  { albumId: "sd1", artiste: "Drake", titre: "Certified Lover Boy II", type: "album", date: at(today, -10), source: "followed", image: null, lienSpotify: "#" },
  { albumId: "sd2", artiste: "Taylor Swift", titre: "The Tortured Poets Vol. 2", type: "album", date: at(today, -3), source: "both", image: null, lienSpotify: "#" },
  { albumId: "sd3", artiste: "Nova Lune", titre: "Après minuit", type: "single", date: at(today, 0), source: "top", image: null, lienSpotify: "#" },
  { albumId: "sd4", artiste: "Daft Punk", titre: "Random Access Memories II", type: "album", date: at(today, 1), source: "both", image: null, lienSpotify: "#" },
  { albumId: "sd5", artiste: "Rosalía", titre: "MOTOMAMI 2", type: "album", date: at(today, 4), source: "followed", image: null, lienSpotify: "#" },
  { albumId: "sd6", artiste: "Les Marées", titre: "Grand Large", type: "album", date: at(today, 12), source: "top", image: null, lienSpotify: "#" },
  { albumId: "sd7", artiste: "Kendrick Lamar", titre: "GNX Deluxe", type: "album", date: at(today, 22), source: "followed", image: null, lienSpotify: "#" },
];

export const buildDemoMissed = (today) => [
  { artiste: "Stromae", titre: "Multitude (Deluxe)", type: "album", date: at(today, -2), image: null, lienSpotify: "#" },
  { artiste: "Rosalía", titre: "Lux (Live Sessions)", type: "album", date: at(today, -6), image: null, lienSpotify: "#" },
  { artiste: "Kendrick Lamar", titre: "Luther", type: "single", date: at(today, -12), image: null, lienSpotify: "#" },
  { artiste: "Billie Eilish", titre: "Wildflower (Remix)", type: "single", date: at(today, -20), image: null, lienSpotify: "#" },
];
