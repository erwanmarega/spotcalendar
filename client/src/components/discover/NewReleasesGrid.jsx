import PropTypes from "prop-types";
import { Cover } from "../calendar/primitives";
import { getDaysLabel } from "../calendar/helpers";
import { INK, INK_M, INK_S, ACCENT } from "../calendar/theme";
import { SectionHeader, Skel } from "./shared";

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10 };

const Card = ({ r, today, onListen }) => (
  <a className="disc-link" href={r.lienSpotify} target="_blank" rel="noopener noreferrer" onClick={() => onListen?.(r.titre)}>
    <Cover name={r.artiste} image={r.image} size={64} radius={8} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <div title={r.titre} style={{ fontSize: 14, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</div>
      <div title={r.artiste} style={{ fontSize: 12.5, color: INK_S, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.artiste}</div>
      {r.source === "both" && (
        <span style={{ display: "inline-block", marginTop: 4, fontSize: 10, fontWeight: 600, color: ACCENT, background: "rgba(244,237,224,.15)", border: "1px solid rgba(244,237,224,.28)", padding: "1px 7px", borderRadius: 999 }}>Suivi · Top</span>
      )}
    </div>
    <span style={{ alignSelf: "flex-start", fontFamily: '"JetBrains Mono",monospace', fontSize: 10.5, color: INK_M, background: "#26221d", border: "1px solid #2a2622", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" }}>
      {getDaysLabel(r.parsed, today)}
    </span>
    <img src="/brand/spotify-icon-white.svg" width={21} height={20} alt="" aria-hidden="true" style={{ display: "block", flexShrink: 0, alignSelf: "flex-start" }} />
  </a>
);
Card.propTypes = { r: PropTypes.object.isRequired, today: PropTypes.object.isRequired, onListen: PropTypes.func };

const Group = ({ label, items, today, onListen }) =>
  items.length === 0 ? null : (
    <div style={{ marginBottom: 20 }}>
      <h3 style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: INK_M, margin: "0 0 10px" }}>{label}</h3>
      <div style={grid}>{items.map((r) => <Card key={r.albumId} r={r} today={today} onListen={onListen} />)}</div>
    </div>
  );
Group.propTypes = { label: PropTypes.string.isRequired, items: PropTypes.array.isRequired, today: PropTypes.object.isRequired, onListen: PropTypes.func };

const NewReleasesGrid = ({ upcoming, released, loading, today, onListen }) => {
  if (!loading && upcoming.length + released.length === 0) return null;
  return (
    <section aria-labelledby="disc-new-title">
      <SectionHeader id="disc-new-title" title="Nouveautés de tes artistes" />
      {loading ? (
        <div style={grid}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", gap: 12, padding: 10, background: "#1d1a17", borderRadius: 14 }}>
              <Skel style={{ width: 64, height: 64, borderRadius: 8 }} />
              <div style={{ flex: 1 }}><Skel style={{ height: 12, width: "60%" }} /><Skel style={{ height: 10, width: "40%", marginTop: 8 }} /></div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <Group label="À venir" items={upcoming} today={today} onListen={onListen} />
          <Group label="Déjà sorti" items={released} today={today} onListen={onListen} />
        </>
      )}
    </section>
  );
};

NewReleasesGrid.propTypes = {
  upcoming: PropTypes.array.isRequired,
  released: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  today: PropTypes.object.isRequired,
  onListen: PropTypes.func,
};

export default NewReleasesGrid;
