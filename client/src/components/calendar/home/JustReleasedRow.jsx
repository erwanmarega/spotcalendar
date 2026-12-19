import PropTypes from "prop-types";
import { Cover } from "../primitives";
import { isNewSince } from "../helpers";
import { INK, INK_M, INK_S, GREEN, BG } from "../theme";

const JustReleasedRow = ({ releases, today, lastVisit, isMobile, onListen }) => {
  if (!releases || releases.length === 0) return null;
  const size = isMobile ? 140 : 180;
  return (
    <section aria-labelledby="home-just-released-title">
      <style>{`
        .home-jr-scroll { scrollbar-width: none; }
        .home-jr-scroll::-webkit-scrollbar { display: none; }
        .home-jr-scroll:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 4px; border-radius: 12px; }
        .home-card { display: block; flex: 0 0 auto; scroll-snap-align: start; text-decoration: none; color: inherit; border-radius: 12px; }
        .home-card:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 3px; }
        .home-card-play { position: absolute; right: 10px; bottom: 10px; width: 38px; height: 38px; border-radius: 50%; background: ${GREEN}; color: ${BG}; display: grid; place-items: center; opacity: 0; transform: translateY(6px); transition: opacity .15s, transform .15s; box-shadow: 0 6px 16px rgba(0,0,0,.5); }
        .home-card:hover .home-card-play, .home-card:focus-visible .home-card-play { opacity: 1; transform: none; }
        @media (prefers-reduced-motion: reduce) { .home-card-play { transition: none; } }
      `}</style>
      <h2 id="home-just-released-title" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 22, margin: "0 0 14px", color: INK, letterSpacing: "-0.01em" }}>Vient de sortir</h2>
      <div className="home-jr-scroll" tabIndex={0} role="group" aria-labelledby="home-just-released-title"
        style={{ display: "flex", gap: 14, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 6 }}>
        {releases.map((r) => (
          <a key={r.albumId} className="home-card" href={r.lienSpotify} target="_blank" rel="noopener noreferrer"
            style={{ width: size }} onClick={() => onListen?.(r.titre)}>
            <div style={{ position: "relative", width: size, height: size }}>
              <Cover name={r.artiste} image={r.image} size={size} radius={12} />
              {isNewSince(r, lastVisit, today) && (
                <span style={{ position: "absolute", top: 8, left: 8, background: GREEN, color: BG, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.08em", padding: "3px 7px", borderRadius: 999 }}>NOUVEAU</span>
              )}
              <span className="home-card-play" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 12 12"><polygon points="3,1.5 10.5,6 3,10.5" fill="currentColor" /></svg>
              </span>
            </div>
            <div style={{ marginTop: 10, fontSize: 14, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</div>
            <div style={{ fontSize: 12.5, color: INK_M, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <span style={{ color: INK_S }}>{r.artiste}</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
};

JustReleasedRow.propTypes = {
  releases: PropTypes.array.isRequired,
  today: PropTypes.object.isRequired,
  lastVisit: PropTypes.object,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

export default JustReleasedRow;
