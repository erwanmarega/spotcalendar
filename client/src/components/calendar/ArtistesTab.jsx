import { useState } from "react";
import PropTypes from "prop-types";
import { Avatar } from "./primitives";
import { typeLabel, getReleaseTag } from "./helpers";
import { SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, GREEN, BG, getGrad } from "./theme";

const SELECTS = [
  { key:"type",    opts:[["tous","Tous"],["album","Albums"],["single","Singles"],["compilation","Compilations"],["appears_on","Feats"]] },
  { key:"periode", opts:[[1,"1 mois"],[3,"3 mois"],[6,"6 mois"],[12,"12 mois"]] },
  { key:"tri",     opts:[["date-desc","Récent d'abord"],["date-asc","Ancien d'abord"],["title-asc","A→Z"],["title-desc","Z→A"]] },
];

const SEL_LABELS = { type:"Type de sortie", periode:"Période", tri:"Tri" };
const MAX_GENRES = 8;

const ArtistesTab = ({
  artistes, artisteChoisi, chargement, sortiesFiltreesEtTriees,
  filtreType, setFiltreType, filtrePeriode, setFiltrePeriode, triHistorique, setTriHistorique,
  onBack, onSelectArtiste, handleSpotifyLinkClick, donneesGenres, artistReleaseTagMap,
}) => {
  const [genre, setGenre] = useState("tous");
  const selValues = { type:filtreType, periode:filtrePeriode, tri:triHistorique };
  const selSetters = {
    type:setFiltreType,
    periode:v=>setFiltrePeriode(Number(v)),
    tri:setTriHistorique,
  };
  const topGenres = (donneesGenres?.labels || []).slice(0, MAX_GENRES);
  const genreActif = topGenres.includes(genre) ? genre : "tous";
  const visibles = genreActif === "tous" ? artistes : artistes.filter(a => a.genres?.includes(genreActif));

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:24 }}>
        {artisteChoisi && (
          <button type="button" onClick={onBack} aria-label="Retour aux artistes"
            style={{ width:34, height:34, display:"grid", placeItems:"center", borderRadius:"50%", background:SURF2, border:`1px solid ${HAIR}`, color:INK_S, cursor:"pointer", fontSize:16, flexShrink:0 }}>←</button>
        )}
        <div style={{ flex:1, minWidth:0 }}>
          <h2 style={{ fontFamily:'"Fraunces",serif', fontWeight:400, fontSize:26, margin:"0 0 2px", letterSpacing:"-0.02em", color:INK }}>
            {artisteChoisi ? artisteChoisi.name : "Tes artistes"}
          </h2>
          {!artisteChoisi && <p style={{ color:INK_M, fontSize:13.5, margin:0 }}>{artistes.length} artiste{artistes.length>1?"s":""} suivi{artistes.length>1?"s":""}</p>}
        </div>
        {artisteChoisi && <Avatar name={artisteChoisi.name} image={artisteChoisi.images?.[0]?.url} size={40} style={{ flexShrink:0 }}/>}
      </div>

      {artisteChoisi ? (
        <div>
          <div style={{ display:"flex", gap:8, marginBottom:20, flexWrap:"wrap" }}>
            {SELECTS.map(sel => (
              <select key={sel.key} aria-label={SEL_LABELS[sel.key]} value={selValues[sel.key]} onChange={e=>selSetters[sel.key](e.target.value)}
                style={{ padding:"7px 14px", background:SURF2, border:`1px solid ${HAIR}`, borderRadius:999, fontSize:12.5, color:INK_S, cursor:"pointer", outline:"none", fontWeight:500 }}>
                {sel.opts.map(([v,l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ))}
          </div>

          {chargement ? (
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))", gap:14 }}>
              {[...Array(8)].map((_,i) => (
                <div key={i} style={{ background:SURF2, borderRadius:14, padding:14 }}>
                  <div style={{ aspectRatio:"1/1", background:SURF3, borderRadius:10, marginBottom:12 }}/>
                  <div style={{ height:10, background:SURF3, borderRadius:4, width:"70%", marginBottom:7 }}/>
                  <div style={{ height:8,  background:SURF3, borderRadius:4, width:"50%" }}/>
                </div>
              ))}
            </div>
          ) : sortiesFiltreesEtTriees.length ? (
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))", gap:14 }}>
              {sortiesFiltreesEtTriees.map((s,i) => (
                <a key={i} href={s.lienSpotify} target="_blank" rel="noopener noreferrer" onClick={()=>handleSpotifyLinkClick(s.titre)}
                  style={{ display:"block", background:SURF2, border:`1px solid ${HAIR2}`, borderRadius:14, padding:14, textDecoration:"none", transition:"background .15s,border-color .15s" }}
                  onMouseEnter={e=>{ e.currentTarget.style.background=SURF3; e.currentTarget.style.borderColor=HAIR; }}
                  onMouseLeave={e=>{ e.currentTarget.style.background=SURF2; e.currentTarget.style.borderColor=HAIR2; }}
                >
                  <div style={{ aspectRatio:"1/1", background:getGrad(s.titre), borderRadius:10, marginBottom:12, overflow:"hidden", position:"relative" }}>
                    {s.image && <img src={s.image} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} loading="lazy"/>}
                  </div>
                  <p style={{ fontSize:13, fontWeight:500, color:INK, margin:"0 0 4px", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{s.titre}</p>
                  <p style={{ fontSize:11, color:INK_M, margin:0 }}>{s.date.format("DD/MM/YY")} · {typeLabel(s.type)}</p>
                </a>
              ))}
            </div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"60px 0", gap:8, textAlign:"center" }}>
              <p style={{ fontFamily:'"Fraunces",serif', fontWeight:400, fontSize:20, color:INK_S, fontStyle:"italic", margin:0 }}>Rien ici…</p>
              <p style={{ color:INK_M, fontSize:13, margin:0 }}>Aucune sortie pour ces filtres.</p>
            </div>
          )}
        </div>
      ) : (
        <div>
          {topGenres.length > 0 && (
            <>
              <p style={{ color:INK_M, fontSize:13.5, margin:"0 0 12px" }}>Ton genre n°1 : <b style={{ color:INK, fontWeight:600, textTransform:"capitalize" }}>{topGenres[0]}</b></p>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:20 }}>
                {["tous", ...topGenres].map(g => {
                  const actif = genreActif === g;
                  return (
                    <button key={g} type="button" onClick={() => setGenre(g)} aria-pressed={actif}
                      style={{
                        padding:"6px 12px", borderRadius:999, fontSize:12, whiteSpace:"nowrap", cursor:"pointer", transition:"all .15s", textTransform:g==="tous"?"none":"capitalize",
                        fontFamily:"inherit",
                        background: actif ? INK : SURF2, color: actif ? BG : INK_S,
                        border:`1px solid ${actif ? INK : HAIR}`, fontWeight: actif ? 500 : 400,
                      }}>{g === "tous" ? "Tous" : g}</button>
                  );
                })}
              </div>
            </>
          )}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))", gap:12 }}>
            {visibles.map(a => {
              const tagStr = getReleaseTag(artistReleaseTagMap?.[a.name]);
              return (
                <button key={a.id} type="button" onClick={() => onSelectArtiste(a)}
                  style={{ position:"relative", display:"flex", flexDirection:"column", alignItems:"center", gap:10, padding:"18px 14px 14px", background:SURF2, border:`1px solid ${HAIR2}`, borderRadius:16, cursor:"pointer", fontFamily:"inherit", color:INK, transition:"background .15s,border-color .15s" }}
                  onMouseEnter={e=>{ e.currentTarget.style.background=SURF3; e.currentTarget.style.borderColor=HAIR; }}
                  onMouseLeave={e=>{ e.currentTarget.style.background=SURF2; e.currentTarget.style.borderColor=HAIR2; }}
                >
                  <Avatar name={a.name} image={a.images?.[0]?.url} size={64}/>
                  <div style={{ textAlign:"center", width:"100%" }}>
                    <p style={{ fontSize:13, fontWeight:500, color:INK, margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{a.name}</p>
                    {a.genres?.[0] && <p style={{ fontSize:10.5, color:INK_M, margin:"3px 0 0", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", textTransform:"capitalize" }}>{a.genres[0]}</p>}
                  </div>
                  {tagStr && (
                    <span style={{ fontFamily:'"JetBrains Mono",monospace', fontSize:10, color:GREEN, padding:"3px 8px", background:"rgba(29,185,84,.14)", borderRadius:999 }}>{tagStr}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

ArtistesTab.propTypes = {
  artistes: PropTypes.array.isRequired,
  artisteChoisi: PropTypes.object,
  chargement: PropTypes.bool.isRequired,
  sortiesFiltreesEtTriees: PropTypes.array.isRequired,
  filtreType: PropTypes.string.isRequired,
  setFiltreType: PropTypes.func.isRequired,
  filtrePeriode: PropTypes.number.isRequired,
  setFiltrePeriode: PropTypes.func.isRequired,
  triHistorique: PropTypes.string.isRequired,
  setTriHistorique: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onSelectArtiste: PropTypes.func.isRequired,
  handleSpotifyLinkClick: PropTypes.func.isRequired,
  donneesGenres: PropTypes.object,
  artistReleaseTagMap: PropTypes.object,
};

export default ArtistesTab;
