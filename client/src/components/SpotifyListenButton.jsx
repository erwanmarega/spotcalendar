import PropTypes from "prop-types";
import { SPOTIFY_GREEN } from "./calendar/theme";

/**
 * Button-like link that opens Spotify. Uses the official wording and icon; green is allowed here because the
 * action is a Spotify one. `compact` renders the icon only (aria-label carries the full text).
 */
const SpotifyListenButton = ({ href, title, label = "Écouter sur Spotify", compact = false, onClick, className = "", style }) => (
  <a
    className={`spotify-listen max-md:min-h-[44px] max-md:min-w-[44px] ${className}`.trim()}
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    onClick={onClick}
    aria-label={title ? `Écouter ${title} sur Spotify` : undefined}
    title={compact ? label : undefined}
    style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, flexShrink: 0,
      background: SPOTIFY_GREEN, color: "#000", fontSize: 12, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap",
      borderRadius: 999, padding: compact ? 0 : "4px 14px 4px 8px", width: compact ? 32 : undefined, height: compact ? 32 : undefined,
      ...style,
    }}
  >
    <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ display: "block", flexShrink: 0 }} />
    {!compact && <span>{label}</span>}
  </a>
);

SpotifyListenButton.propTypes = {
  href: PropTypes.string,
  title: PropTypes.string,
  label: PropTypes.string,
  compact: PropTypes.bool,
  onClick: PropTypes.func,
  className: PropTypes.string,
  style: PropTypes.object,
};

export default SpotifyListenButton;
