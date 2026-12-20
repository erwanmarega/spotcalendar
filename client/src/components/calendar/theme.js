export const BG      = "#0c0b0a";
export const SURF    = "#161412";
export const SURF2   = "#1d1a17";
export const SURF3   = "#26221d";
export const HAIR    = "#2a2622";
export const HAIR2   = "#1f1c19";
export const INK     = "#f4ede0";
export const INK_S   = "#c9bfa9";
export const INK_M   = "#7c7468";
export const INK_F   = "#4a443c";
export const PEACH   = INK; // legacy name: the app is monochrome, no warm accent
// Monochrome identity: the accent is the ink color itself; covers bring the color.
export const ACCENT     = INK;
export const ACCENT_INK = BG;
// Official Spotify Green: reserved for Spotify-branded actions only (open/login/attribution), never for app chrome.
export const SPOTIFY_GREEN = "#1ED760";
export const GREEN = SPOTIFY_GREEN; // deprecated alias, kept for compatibility

const COVER_GRADS = [
  "linear-gradient(135deg,#3a3631,#161412)",
  "linear-gradient(135deg,#4a4540,#1d1a17)",
  "linear-gradient(135deg,#2f2b27,#0c0b0a)",
  "linear-gradient(135deg,#55504a,#26221d)",
  "linear-gradient(135deg,#26221d,#4a4540)",
  "linear-gradient(135deg,#423d37,#161412)",
  "linear-gradient(135deg,#1d1a17,#3a3631)",
  "linear-gradient(135deg,#5e5851,#2a2622)",
];

export const getGrad = (seed) => {
  const code = typeof seed === "string" ? (seed.charCodeAt(0) || 0) : (seed || 0);
  return COVER_GRADS[Math.abs(code) % COVER_GRADS.length];
};
