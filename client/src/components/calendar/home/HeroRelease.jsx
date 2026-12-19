import PropTypes from "prop-types";
import { Cover } from "../primitives";
import { typeLabel, getDaysLabel } from "../helpers";
import { BG, INK, GREEN, PEACH, getGrad } from "../theme";

const PlayIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><polygon points="3,1.5 10.5,6 3,10.5" fill="currentColor" /></svg>
);

const HeroRelease = ({ release, status, today, isMobile, onListen }) => {
  if (!release) return null;
  const dayDiff = release.date.startOf("day").diff(today.startOf("day"), "day");
  const dateStr = release.date.format("dddd D MMMM");

  let label;
  if (status === "today") label = "Sort aujourd'hui";
  else if (status === "upcoming") label = `Prochaine sortie · ${getDaysLabel(release.date, today)} · ${dateStr}`;
  else label = `Vient de sortir · ${dateStr}`;

  const countdown = dayDiff === 1 ? "demain" : `dans ${dayDiff} jours`;

  return (
    <section aria-labelledby="home-hero-title" style={{ position: "relative", borderRadius: 20, overflow: "hidden", background: getGrad(release.artiste), isolation: "isolate" }}>
      <style>{`
        @keyframes homePulse { 0%,100% { box-shadow: 0 0 0 0 rgba(29,185,84,.45); } 50% { box-shadow: 0 0 0 6px rgba(29,185,84,0); } }
        @media (prefers-reduced-motion: no-preference) { .home-pulse { animation: homePulse 2.4s ease-in-out infinite; } }
      `}</style>
      {release.image && (
        <img src={release.image} alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(40px) saturate(1.2)", transform: "scale(1.2)", opacity: 0.55, zIndex: -2 }} />
      )}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg,rgba(12,11,10,.55) 0%,rgba(12,11,10,.25) 55%,rgba(12,11,10,.75) 100%)", zIndex: -1 }} />
      <div style={{ padding: isMobile ? 18 : 28, display: "flex", flexDirection: "column", gap: isMobile ? 16 : 22 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", color: "rgba(244,237,224,.88)", fontWeight: 600, flexWrap: "wrap" }}>
          <span className={status === "today" ? "home-pulse" : undefined} aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: status === "recent" ? PEACH : GREEN, flexShrink: 0 }} />
          {label}
        </span>
        <div style={{ display: "flex", gap: isMobile ? 14 : 22, alignItems: "flex-end" }}>
          <Cover name={release.artiste} image={release.image} size={isMobile ? 88 : 120} radius={12} style={{ boxShadow: "0 16px 40px -12px rgba(0,0,0,.7)" }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 id="home-hero-title" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: isMobile ? 24 : 34, lineHeight: 1.1, margin: "0 0 6px", letterSpacing: "-0.02em", color: INK, overflowWrap: "anywhere" }}>{release.titre}</h2>
            <div style={{ fontSize: 14, color: "rgba(244,237,224,.8)" }}>{release.artiste} · {typeLabel(release.type)}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <a href={release.lienSpotify} target="_blank" rel="noopener noreferrer" onClick={() => onListen?.(release.titre)}
            style={{ padding: "11px 20px", background: "rgba(255,255,255,.95)", color: BG, borderRadius: 999, fontSize: 13.5, fontWeight: 600, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, textDecoration: "none", width: isMobile ? "100%" : "auto" }}>
            <PlayIcon />
            Écouter sur Spotify
          </a>
          {status === "upcoming" && (
            <span style={{ fontSize: 13, color: "rgba(244,237,224,.8)", fontStyle: "italic", fontFamily: '"Fraunces",serif' }}>{countdown}</span>
          )}
        </div>
      </div>
    </section>
  );
};

HeroRelease.propTypes = {
  release: PropTypes.object,
  status: PropTypes.oneOf(["today", "upcoming", "recent"]),
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

export default HeroRelease;
