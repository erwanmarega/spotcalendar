import PropTypes from "prop-types";

// Official Spotify attribution: full logo (never below 70px wide), clear space = half the icon height.
const ICON_RATIO = 225.25 / 823.46; // full-logo height / width
const SRC = {
  white: "/brand/spotify-full-logo-white.svg",
  black: "/brand/spotify-full-logo-black.svg",
  green: "/brand/spotify-full-logo-green.svg",
};

const SpotifyAttribution = ({ variant = "white", width = 84, label = true, color = "#c9bfa9", style }) => {
  const w = Math.max(70, width);
  const h = Math.round(w * ICON_RATIO);
  const pad = Math.ceil(h / 2);
  return (
    <a
      href="https://open.spotify.com"
      target="_blank"
      rel="noopener noreferrer"
      className="spotify-attribution"
      style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: pad, color, fontSize: 11.5, textDecoration: "none", ...style }}
    >
      {label && <span>Contenu fourni par</span>}
      <img src={SRC[variant] || SRC.white} width={w} height={h} alt="Spotify" style={{ display: "block", flexShrink: 0 }} />
    </a>
  );
};

SpotifyAttribution.propTypes = {
  variant: PropTypes.oneOf(["white", "black", "green"]),
  width: PropTypes.number,
  label: PropTypes.bool,
  color: PropTypes.string,
  style: PropTypes.object,
};

export default SpotifyAttribution;
