import PropTypes from "prop-types";
import { Cover } from "../calendar/primitives";
import { getDaysLabel } from "../calendar/helpers";
import { INK, INK_M, INK_S } from "../calendar/theme";
import { SectionHeader, Skel, InlineError } from "./shared";

const MissedRow = ({ releases, loading, error, today, isMobile, onListen }) => {
  const size = isMobile ? 150 : 200;
  if (!loading && !error && releases.length === 0) return null;
  return (
    <section aria-labelledby="disc-missed-title">
      <SectionHeader id="disc-missed-title" title="Tu as peut-être raté" count={loading || error ? undefined : releases.length} />
      {loading ? (
        <div style={{ display: "flex", gap: 14, overflow: "hidden" }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ flex: "0 0 auto", width: size }}>
              <Skel style={{ width: size, height: size, borderRadius: 12 }} />
              <Skel style={{ height: 12, width: "70%", marginTop: 10 }} />
              <Skel style={{ height: 10, width: "45%", marginTop: 6 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <InlineError>Impossible de charger les sorties manquées pour le moment.</InlineError>
      ) : (
        <div className="disc-scroll" tabIndex={0} role="group" aria-labelledby="disc-missed-title"
          style={{ display: "flex", gap: 14, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 6 }}>
          {releases.map((r) => (
            <a key={`${r.artiste}-${r.titre}-${r.date}`} className="disc-card" href={r.lienSpotify} target="_blank" rel="noopener noreferrer"
              style={{ width: size }} onClick={() => onListen?.(r.titre)}>
              <Cover name={r.artiste} image={r.image} size={size} radius={12} />
              <div title={r.titre} style={{ marginTop: 10, fontSize: 14, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</div>
              <div title={r.artiste} style={{ fontSize: 12.5, color: INK_S, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.artiste}</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2 }}>
                <span style={{ fontSize: 11.5, color: INK_M }}>sorti {getDaysLabel(r.parsed, today).toLowerCase()}</span>
                <img src="/brand/spotify-icon-white.svg" width={21} height={20} alt="" aria-hidden="true" style={{ display: "block", flexShrink: 0 }} />
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
};

MissedRow.propTypes = {
  releases: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  error: PropTypes.bool,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

export default MissedRow;
