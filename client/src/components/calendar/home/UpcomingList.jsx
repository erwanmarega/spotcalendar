import PropTypes from "prop-types";
import { Cover } from "../primitives";
import { groupUpcoming, getDaysLabel, typeLabel } from "../helpers";
import { INK, INK_M, INK_S, SURF2, SURF3, HAIR2, ACCENT } from "../theme";

const UpcomingList = ({ releases, today, isMobile, onListen }) => {
  const groups = groupUpcoming(releases, today);
  return (
    <section aria-labelledby="home-upcoming-title">
      <style>{`
        .home-row { display: flex; align-items: center; gap: 14px; padding: 10px 12px; border-radius: 12px; text-decoration: none; color: inherit; transition: background .15s; }
        .home-row:hover { background: ${SURF2}; }
        .home-row:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
      `}</style>
      <h2 id="home-upcoming-title" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 22, margin: "0 0 14px", color: INK, letterSpacing: "-0.01em" }}>À venir</h2>
      {groups.length === 0 ? (
        <p style={{ fontSize: 13.5, color: INK_M, margin: 0 }}>Aucune sortie annoncée pour l&apos;instant — on te prévient dès qu&apos;il y a du nouveau.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {groups.map((g) => (
            <div key={g.key} style={{ display: isMobile ? "block" : "grid", gridTemplateColumns: "140px 1fr", gap: 8, padding: "14px 0", borderTop: `1px solid ${HAIR2}` }}>
              <h3 style={{ fontFamily: '"Fraunces",serif', fontStyle: "italic", fontWeight: 400, fontSize: 15, color: INK_M, margin: isMobile ? "0 0 6px 12px" : "10px 0 0" }}>{g.label}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                {g.items.map((r) => {
                  const soon = r.date.startOf("day").diff(today.startOf("day"), "day") <= 1;
                  return (
                    <a key={r.albumId} className="home-row" href={r.lienSpotify} target="_blank" rel="noopener noreferrer" onClick={() => onListen?.(r.titre)}>
                      <Cover name={r.artiste} image={r.image} size={48} radius={8} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div title={r.titre} style={{ fontSize: 14.5, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</div>
                        <div title={r.artiste} style={{ fontSize: 12.5, color: INK_S, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.artiste}</div>
                      </div>
                      {!isMobile && (
                        <span style={{ fontSize: 11, color: INK_S, background: SURF3, padding: "3px 9px", borderRadius: 999, flexShrink: 0 }}>{typeLabel(r.type)}</span>
                      )}
                      <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11.5, padding: "4px 9px", borderRadius: 8, flexShrink: 0, background: soon ? "rgba(244,237,224,.14)" : SURF3, color: soon ? ACCENT : INK_S }}>{getDaysLabel(r.date, today)}</span>
                      <img src="/brand/spotify-icon-white.svg" width={21} height={20} alt="" aria-hidden="true" style={{ display: "block", flexShrink: 0 }} />
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

UpcomingList.propTypes = {
  releases: PropTypes.array.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

export default UpcomingList;
