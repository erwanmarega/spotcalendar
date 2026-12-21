import PropTypes from "prop-types";
import { Cover } from "../calendar/primitives";
import { getDaysLabel } from "../calendar/helpers";
import { INK, INK_M, INK_S, PEACH } from "../calendar/theme";
import SpotifyListenButton from "../SpotifyListenButton";
import { SectionHeader, Skel } from "./shared";

const typeText = (type) =>
  type === "album" ? "Album" : type === "single" ? "Single" : type === "compilation" ? "Compilation" : "EP";

const mono = { fontSize: 10.5, fontWeight: 600, padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" };

const LoopList = ({ releases, loading, today, onListen }) => {
  if (!loading && releases.length === 0) return null;
  return (
    <section aria-labelledby="disc-loop-title">
      <SectionHeader id="disc-loop-title" title="De tes artistes en boucle" sub="Tu les écoutes souvent mais tu ne les suis pas encore" />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {loading
          ? [0, 1].map((i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", padding: 10, background: "#1d1a17", borderRadius: 14 }}>
              <Skel style={{ width: 56, height: 56, borderRadius: 8 }} />
              <div style={{ flex: 1 }}><Skel style={{ height: 12, width: "40%" }} /><Skel style={{ height: 10, width: "25%", marginTop: 8 }} /></div>
            </div>
          ))
          : releases.map((r) => {
            const future = r.parsed.startOf("day").isAfter(today.startOf("day"));
            return (
              <div key={r.albumId} className="disc-link" style={{ flexWrap: "wrap" }}>
                <Cover name={r.artiste} image={r.image} size={56} radius={8} />
                <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                  <div title={`${r.titre} · ${typeText(r.type)}`} style={{ fontSize: 14, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.titre} <span style={{ color: INK_M, fontWeight: 400 }}>· {typeText(r.type)}</span>
                  </div>
                  <div title={r.artiste} style={{ fontSize: 12.5, color: INK_S, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.artiste}</div>
                </div>
                <span style={{ ...mono, color: PEACH, background: "rgba(244,237,224,.15)", border: "1px solid rgba(244,237,224,.28)" }}>Top écouté</span>
                {future
                  ? <span style={{ ...mono, color: INK_S, background: "#26221d", border: "1px solid #2a2622" }}>{getDaysLabel(r.parsed, today)}</span>
                  : <SpotifyListenButton href={r.lienSpotify} title={r.titre} onClick={() => onListen?.(r.titre)} />}
              </div>
            );
          })}
      </div>
    </section>
  );
};

LoopList.propTypes = {
  releases: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  today: PropTypes.object.isRequired,
  onListen: PropTypes.func,
};

export default LoopList;
