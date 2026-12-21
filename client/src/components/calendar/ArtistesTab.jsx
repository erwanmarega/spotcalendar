import { useState } from "react";
import PropTypes from "prop-types";
import { Avatar } from "./primitives";
import { getReleaseTag } from "./helpers";
import ArtistProfile from "./ArtistProfile";
import { SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, BG, PEACH } from "./theme";

const MAX_GENRES = 8;
const SORTS = [["next", "Prochaines sorties d'abord"], ["az", "A→Z"]];

const STYLES = `
  .art-focus:focus-visible { outline: 2px solid ${PEACH}; outline-offset: 2px; }
`;

const ArtistesTab = ({
  artistes, artisteChoisi, chargement, artistReleases, donneesGenres, artistReleaseTagMap,
  today, isMobile, onSelectArtiste, onBack, onListen,
}) => {
  const [genre, setGenre] = useState("tous");
  const [tri, setTri] = useState("next");

  if (artisteChoisi) {
    return (
      <ArtistProfile artist={artisteChoisi} releases={artistReleases} loading={chargement} today={today}
        isMobile={isMobile} onBack={onBack} onListen={onListen} />
    );
  }

  const topGenres = (donneesGenres?.labels || []).slice(0, MAX_GENRES);
  const genreActif = topGenres.includes(genre) ? genre : "tous";
  const filtres = genreActif === "tous" ? artistes : artistes.filter(a => a.genres?.includes(genreActif));
  const byName = (a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
  const visibles = [...filtres].sort((a, b) => {
    if (tri === "next") {
      const ta = artistReleaseTagMap?.[a.name] ? 0 : 1;
      const tb = artistReleaseTagMap?.[b.name] ? 0 : 1;
      if (ta !== tb) return ta - tb;
    }
    return byName(a, b);
  });

  return (
    <div>
      <style>{STYLES}</style>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontWeight:400, fontSize:26, margin:"0 0 2px", letterSpacing:"-0.02em", color:INK }}>Tes artistes</h1>
        <p style={{ color:INK_M, fontSize:13.5, margin:0 }}>{artistes.length} artiste{artistes.length>1?"s":""} suivi{artistes.length>1?"s":""}</p>
      </div>
      <div>
          {topGenres.length > 0 && (
            <>
              <p style={{ color:INK_M, fontSize:13.5, margin:"0 0 12px" }}>Ton genre n°1 : <b style={{ color:INK, fontWeight:600, textTransform:"capitalize" }}>{topGenres[0]}</b></p>
              <div style={{ display:"flex", gap:6, flexWrap:isMobile ? "nowrap" : "wrap", overflowX:isMobile ? "auto" : undefined, padding:isMobile ? 4 : 0, marginBottom:20 }}>
                {["tous", ...topGenres].map(g => {
                  const actif = genreActif === g;
                  return (
                    <button key={g} type="button" className="art-focus" onClick={() => setGenre(g)} aria-pressed={actif}
                      style={{
                        padding:"6px 12px", borderRadius:999, minHeight:isMobile ? 44 : undefined, fontSize:isMobile ? 14 : 12, flexShrink:0, maxWidth:"100%", overflowWrap:"anywhere", cursor:"pointer", transition:"all .15s", textTransform:g==="tous"?"none":"capitalize",
                        fontFamily:"inherit",
                        background: actif ? INK : SURF2, color: actif ? BG : INK_S,
                        border:`1px solid ${actif ? INK : HAIR}`, fontWeight: actif ? 500 : 400,
                      }}>{g === "tous" ? "Tous" : g}</button>
                  );
                })}
              </div>
            </>
          )}
          <div role="group" aria-label="Trier les artistes" style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
            {SORTS.map(([k, l]) => {
              const on = tri === k;
              return (
                <button key={k} type="button" className="art-focus" aria-pressed={on} onClick={() => setTri(k)}
                  style={{ padding:"6px 12px", borderRadius:999, minHeight:isMobile ? 44 : undefined, fontSize:isMobile ? 14 : 12, cursor:"pointer", fontFamily:"inherit", background:on?SURF3:"transparent", color:on?INK:INK_M, border:`1px solid ${on?HAIR:HAIR2}`, fontWeight:on?500:400 }}>{l}</button>
              );
            })}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))", gap:12 }}>
            {visibles.map(a => {
              const tagStr = getReleaseTag(artistReleaseTagMap?.[a.name]);
              return (
                <button key={a.id} type="button" className="art-focus" onClick={() => onSelectArtiste(a)}
                  style={{ position:"relative", display:"flex", flexDirection:"column", alignItems:"center", gap:10, padding:"18px 14px 14px", background:SURF2, border:`1px solid ${HAIR2}`, borderRadius:16, cursor:"pointer", fontFamily:"inherit", color:INK, transition:"background .15s,border-color .15s" }}
                  onMouseEnter={e=>{ e.currentTarget.style.background=SURF3; e.currentTarget.style.borderColor=HAIR; }}
                  onMouseLeave={e=>{ e.currentTarget.style.background=SURF2; e.currentTarget.style.borderColor=HAIR2; }}
                >
                  <Avatar name={a.name} image={a.images?.[0]?.url} size={64}/>
                  <div style={{ textAlign:"center", width:"100%" }}>
                    <p title={a.name} style={{ fontSize:isMobile ? 15 : 13, fontWeight:500, color:INK, margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{a.name}</p>
                    {a.genres?.[0] && <p style={{ fontSize:isMobile ? 12 : 10.5, color:INK_M, margin:"3px 0 0", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", textTransform:"capitalize" }}>{a.genres[0]}</p>}
                  </div>
                  {tagStr && (
                    <span style={{ fontSize:isMobile ? 12 : 10, color:ACCENT, padding:"3px 8px", background:"rgba(244,237,224,.14)", borderRadius:999 }}>{tagStr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
    </div>
  );
};

ArtistesTab.propTypes = {
  artistes: PropTypes.array.isRequired,
  artisteChoisi: PropTypes.object,
  chargement: PropTypes.bool,
  artistReleases: PropTypes.array,
  donneesGenres: PropTypes.object,
  artistReleaseTagMap: PropTypes.object,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onSelectArtiste: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onListen: PropTypes.func,
};

export default ArtistesTab;
