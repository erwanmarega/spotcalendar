import PropTypes from "prop-types";
import { INK, INK_M, PEACH, SURF3 } from "../calendar/theme";

export const DiscoverStyles = () => (
  <style>{`
    .disc-scroll { scrollbar-width: none; }
    .disc-scroll::-webkit-scrollbar { display: none; }
    .disc-scroll:focus-visible { outline: 2px solid ${PEACH}; outline-offset: 4px; border-radius: 12px; }
    .disc-card { display: block; flex: 0 0 auto; scroll-snap-align: start; text-decoration: none; color: inherit; border-radius: 12px; }
    .disc-card:focus-visible, .disc-link:focus-visible, .spotify-listen:focus-visible { outline: 2px solid ${PEACH}; outline-offset: 3px; }
    .disc-link { display: flex; gap: 12px; align-items: center; padding: 10px; border-radius: 14px; background: #1d1a17; border: 1px solid #1f1c19; text-decoration: none; color: inherit; transition: background .15s, border-color .15s; min-width: 0; }
    @media (max-width: 767px) { .disc-link { gap: 8px; } .disc-link .spotify-listen { width: 100%; } }
    .disc-link:hover { background: #26221d; border-color: #2a2622; }
    .spotify-listen:hover { background: #3be477 !important; }
    .disc-pulse { animation: disc-pulse 1.4s ease-in-out infinite; }
    @keyframes disc-pulse { 50% { opacity: .55; } }
    @media (prefers-reduced-motion: reduce) { .disc-pulse { animation: none; } }
  `}</style>
);

export const SectionHeader = ({ id, title, count, sub }) => (
  <div style={{ marginBottom: 14 }}>
    <h2 id={id} style={{ fontWeight: 400, fontSize: 22, margin: 0, color: INK, letterSpacing: "-0.01em" }}>
      {title}
      {count != null && <span style={{ color: PEACH, fontSize: 15, marginLeft: 8 }}>· {count} {count > 1 ? "sorties" : "sortie"}</span>}
    </h2>
    {sub && <p style={{ color: INK_M, fontSize: 13, margin: "4px 0 0" }}>{sub}</p>}
  </div>
);

SectionHeader.propTypes = {
  id: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  count: PropTypes.number,
  sub: PropTypes.string,
};

export const Skel = ({ style }) => (
  <div className="disc-pulse" style={{ background: SURF3, borderRadius: 6, ...style }} />
);
Skel.propTypes = { style: PropTypes.object };

export const InlineError = ({ children }) => (
  <p role="status" style={{ color: INK_M, fontSize: 13, margin: 0, padding: "10px 14px", border: "1px dashed #2a2622", borderRadius: 12 }}>{children}</p>
);
InlineError.propTypes = { children: PropTypes.node };

export const typeText = (type) =>
  type === "album" ? "Album" : type === "single" ? "Single" : type === "compilation" ? "Compilation" : "EP";
