// Shared landing primitives. Section components import from here instead of re-creating them.
import PropTypes from "prop-types";

export const LogoMark = ({ size = 26 }) => (
  <span
    aria-hidden="true"
    className="relative grid place-items-center flex-shrink-0"
    style={{ width: size, height: size, background: "var(--green)", borderRadius: size * 0.27 }}
  >
    <span
      className="absolute"
      style={{ top: -3, left: size * 0.23, right: size * 0.23, height: 5, borderLeft: "2px solid var(--green)", borderRight: "2px solid var(--green)" }}
    />
    <span className="rounded-full" style={{ width: size * 0.23, height: size * 0.23, background: "var(--bg)" }} />
  </span>
);

export const Wordmark = ({ size = 26 }) => (
  <span className="inline-flex items-center gap-2.5 font-bold tracking-tight" style={{ fontSize: size * 0.66 }}>
    <LogoMark size={size} />
    <span>
      Spot<span style={{ color: "var(--ink-m)", fontWeight: 500 }}>Calendar</span>
    </span>
  </span>
);

/** Inline heading token, Gemini-style. variant: "plus" (dashed outline) | "at" (filled). */
export const Chip = ({ variant = "at", children }) => (
  <span className={`sc-chip sc-chip--${variant}`}>{children}</span>
);

const SpotifyGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <circle cx="9" cy="9" r="9" fill="var(--bg)" />
    <path d="M4 7.2c2.8-.9 7-.6 9.5.8" stroke="var(--green)" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M4.6 10c2.3-.7 5.8-.5 7.8.7" stroke="var(--green)" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M5.3 12.5c1.8-.5 4.5-.4 6.1.6" stroke="var(--green)" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const DeezerGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2.5" y="9" width="2.4" height="4.5" rx="1.2" fill="currentColor" />
    <rect x="6.8" y="5.5" width="2.4" height="8" rx="1.2" fill="currentColor" />
    <rect x="11.1" y="2.5" width="2.4" height="11" rx="1.2" fill="currentColor" />
  </svg>
);

/**
 * Primary call-to-action group used by the hero and the final CTA.
 * Behavior is owned by pages/Landing.jsx and passed down through props.
 */
export const AuthCtas = ({ isLoggedIn, onSpotify, onDeezer, onDemo, align = "center" }) => (
  <div className={`flex flex-col gap-4 ${align === "center" ? "items-center" : "items-start"}`}>
    <div className={`flex flex-wrap gap-3 ${align === "center" ? "justify-center" : ""} max-[520px]:flex-col max-[520px]:w-full`}>
      <button
        type="button"
        onClick={onSpotify}
        className="inline-flex items-center justify-center gap-3 px-6 py-[14px] rounded-full text-[15px] font-semibold transition-[transform,background-color] duration-200 hover:-translate-y-px bg-[var(--green)] hover:bg-[var(--green-d)] text-[var(--bg)]"
        style={{ boxShadow: "0 12px 30px -12px rgba(29,185,84,.55)" }}
      >
        <SpotifyGlyph />
        {isLoggedIn ? "Ouvrir mon calendrier" : "Continuer avec Spotify"}
      </button>
      <button
        type="button"
        onClick={onDeezer}
        className="inline-flex items-center justify-center gap-3 px-6 py-[14px] rounded-full text-[15px] font-semibold border transition-[transform,background-color] duration-200 hover:-translate-y-px text-[#c99bff] border-[#3a2a52] bg-[#1a1422] hover:bg-[#221a2d]"
      >
        <DeezerGlyph />
        Continuer avec Deezer
        <span className="text-[10px] font-semibold tracking-[0.06em] uppercase bg-[#2c1f40] text-[#d9b8ff] px-2 py-[3px] rounded-full">
          Bientôt
        </span>
      </button>
    </div>
    {!isLoggedIn && (
      <button
        type="button"
        onClick={onDemo}
        className="text-[13.5px] text-[var(--ink-m)] hover:text-[var(--ink)] transition-colors underline underline-offset-4 decoration-[var(--hair)]"
      >
        Voir la démo sans compte →
      </button>
    )}
  </div>
);

LogoMark.propTypes = { size: PropTypes.number };
Wordmark.propTypes = { size: PropTypes.number };
Chip.propTypes = { variant: PropTypes.oneOf(["plus", "at"]), children: PropTypes.node };
AuthCtas.propTypes = {
  isLoggedIn: PropTypes.bool,
  onSpotify: PropTypes.func.isRequired,
  onDeezer: PropTypes.func.isRequired,
  onDemo: PropTypes.func.isRequired,
  align: PropTypes.oneOf(["center", "start"]),
};
