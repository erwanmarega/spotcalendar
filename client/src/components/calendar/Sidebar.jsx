import { useRef } from "react";
import SpotifyAttribution from "../SpotifyAttribution";
import PropTypes from "prop-types";
import { Avatar } from "./primitives";
import { getReleaseTag } from "./helpers";
import { SideNav } from "./Tabs";
import { exitGuestMode } from "./guestArtists";
import { SURF, SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, SPOTIFY_GREEN } from "./theme";

const GUEST_EMAIL_SUBTITLE = {
  none: "Tes sorties par email",
  pending: "En attente de confirmation : vérifie ta boîte mail",
  active: "Chaque lundi par email",
};

const Sidebar = ({
  sidebarOuverte, setSidebarOuverte,
  navigate, deconnexion,
  rechercheArtiste, setRechercheArtiste,
  ongletActif, setOngletActif, onOpenArtist,
  chargement, artistesFiltres, artistesCount,
  artistReleaseTagMap, artisteChoisi,
  isDemo, isGuest = false, onManageArtists, emailEnabled, onToggleEmail, utilisateur, guestSubStatus = null,
}) => {
  const filterRef = useRef(null);
  const emailOn = isGuest ? guestSubStatus === "pending" || guestSubStatus === "active" : emailEnabled;
  const emailSubtitle = isGuest ? GUEST_EMAIL_SUBTITLE[guestSubStatus] || GUEST_EMAIL_SUBTITLE.none : GUEST_EMAIL_SUBTITLE.none;
  return (
  <>
    <button
      className="md:hidden fixed left-3 z-50 w-11 h-11 flex items-center justify-center rounded-full"
      aria-expanded={sidebarOuverte}
      style={{ top:"calc(8px + env(safe-area-inset-top))", background:SURF2, border:`1px solid ${HAIR}` }}
      onClick={() => setSidebarOuverte(s => !s)}
      aria-label="Menu"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke={INK_S} strokeWidth="1.6" strokeLinecap="round">
        {sidebarOuverte
          ? <><path d="M2 2l10 10M12 2L2 12"/></>
          : <><path d="M1 3.5h12M1 7h12M1 10.5h12"/></>}
      </svg>
    </button>

    {sidebarOuverte && (
      <div className="md:hidden fixed inset-0 bg-black/60 z-30" onClick={() => setSidebarOuverte(false)} />
    )}

    <aside
      className={`fixed md:relative top-0 left-0 h-full w-[280px] flex-shrink-0 flex flex-col z-40 transform transition-transform duration-300 ease-in-out ${sidebarOuverte ? "translate-x-0" : "-translate-x-full invisible"} md:visible md:translate-x-0`}
      style={{ background:SURF, borderRadius:16, border:`1px solid ${HAIR2}`, overflowY:"auto", paddingTop:"env(safe-area-inset-top)", paddingBottom:"env(safe-area-inset-bottom)" }}
    >
      <div className="pl-16 pr-4 py-2 md:px-5 md:py-1 shrink-0" style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <button className="min-h-11" onClick={() => navigate("/")} style={{ display:"inline-flex", alignItems:"center", gap:10, fontWeight:700, fontSize:16, letterSpacing:"-0.01em", color:INK }}>
          <span style={{ fontWeight:500, fontSize:"1.12em", letterSpacing:"-0.01em" }}>Sillon</span>
        </button>
      </div>

      <SideNav
        ongletActif={ongletActif}
        setOngletActif={(id) => { setOngletActif(id); setSidebarOuverte(false); }}
      />

      <div className="mx-4 shrink-0 border-t pt-1 pb-2" style={{ borderColor:HAIR }}>
        <div className="flex items-center gap-2 min-h-11">
          <h2 className="text-sm font-semibold">Artistes suivis</h2>
          <span aria-live="polite" className="text-xs tabular-nums" style={{ color:INK_S }}>
            {rechercheArtiste ? `${artistesFiltres.length} / ${artistesCount}` : artistesCount}
          </span>
          {isGuest && (
            <button type="button" aria-label="Gérer mes artistes" onClick={onManageArtists}
              className="ml-auto min-h-11 min-w-11 text-right text-[13px] font-semibold underline underline-offset-4 decoration-white/30 hover:decoration-current">
              Gérer
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 h-11 md:h-9 rounded-lg pl-3 focus-within:ring-1" style={{ background:SURF2, border:`1px solid ${HAIR}`, "--tw-ring-color":INK_S }}>
          <svg aria-hidden="true" className="shrink-0" width="15" height="15" viewBox="0 0 14 14" fill="none" stroke={INK_S} strokeWidth="1.6"><circle cx="6" cy="6" r="4.5"/><path d="m9.4 9.4 3 3"/></svg>
          <input
            ref={filterRef}
            type="text" className="text-base md:text-[13.5px] min-w-0 flex-1 bg-transparent outline-none"
            placeholder="Filtrer mes artistes"
            aria-label="Filtrer mes artistes"
            value={rechercheArtiste}
            onChange={e => setRechercheArtiste(e.target.value)}
            onKeyDown={e => { if (e.key === "Escape") setRechercheArtiste(""); }}
          />
          {rechercheArtiste && (
            <button type="button" aria-label="Effacer la recherche" className="h-11 w-11 md:h-9 md:w-9 grid place-items-center"
              onClick={() => { setRechercheArtiste(""); filterRef.current?.focus(); }}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          )}
        </div>
      </div>

      <div className="min-h-32" style={{ flex:1, overflowY:"auto", padding:"0 8px 8px", scrollbarWidth:"thin", scrollbarColor:`${HAIR} transparent` }}>
        {!chargement && !artistesFiltres.length && (
          <div className="px-3 py-4 text-sm">
            <p>{rechercheArtiste ? "Aucun résultat" : "Aucun artiste suivi"}</p>
            <p className="mt-1 text-[13px]" style={{ color:INK_S }}>
              {rechercheArtiste ? "Essaie un autre nom ou efface le filtre." : isGuest ? "Ouvre « Gérer » pour ajouter des artistes ou importer une playlist." : "Les artistes que tu suis sur Spotify apparaîtront ici."}
            </p>
          </div>
        )}
        {chargement
          ? [...Array(5)].map((_,i) => (
              <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"6px 12px" }}>
                <div style={{ width:32, height:32, borderRadius:"50%", background:SURF3, flexShrink:0 }}/>
                <div style={{ flex:1 }}>
                  <div style={{ height:10, background:SURF3, borderRadius:4, width:"60%", marginBottom:6 }}/>
                  <div style={{ height:8,  background:SURF3, borderRadius:4, width:"40%" }}/>
                </div>
              </div>
            ))
          : artistesFiltres.map((artiste) => {
              const tag    = artistReleaseTagMap[artiste.name];
              const tagStr = getReleaseTag(tag);
              const isActive = artisteChoisi?.id === artiste.id;
              return (
                <button
                  type="button"
                  key={artiste.id}
                  aria-pressed={isActive}
                  onClick={() => { onOpenArtist(artiste); setSidebarOuverte(false); }}
                  style={{
                    display:"flex", alignItems:"center", gap:10, padding:"6px 12px", borderRadius:10,
                    width:"100%", textAlign:"left", border:"none", cursor:"pointer", position:"relative", transition:"background .15s",
                    background: isActive ? SURF3 : "transparent",
                  }}
                  onMouseEnter={e => { if(!isActive) e.currentTarget.style.background=SURF2; }}
                  onMouseLeave={e => { if(!isActive) e.currentTarget.style.background="transparent"; }}
                >
                  {tag && (
                    <span style={{ position:"absolute", left:4, top:"50%", transform:"translateY(-50%)", width:4, height:4, borderRadius:"50%", background:ACCENT, boxShadow:"0 0 0 3px rgba(244,237,224,.15)" }}/>
                  )}
                  <Avatar name={artiste.name} image={artiste.images?.[0]?.url} size={32} />
                  <span className="flex-1 truncate text-sm font-medium" title={[artiste.name, artiste.genres?.[0]].filter(Boolean).join(" · ")}>{artiste.name}</span>
                  {tagStr && (
                    <span style={{ fontSize:10, color:ACCENT, padding:"3px 7px", background:"rgba(244,237,224,.14)", borderRadius:999, flexShrink:0 }}>{tagStr}</span>
                  )}
                </button>
              );
            })}
      </div>

      <div style={{ flexShrink:0, padding:"10px 16px", borderTop:`1px solid ${HAIR2}`, display:"flex", flexDirection:"column", gap:10 }}>
        {!isDemo && (
          <button
            type="button"
            role="switch"
            aria-checked={emailOn}
            aria-label="Récap du lundi par email"
            aria-describedby="recap-description"
            onClick={onToggleEmail}
            className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/5 focus-visible:outline-offset-2"
            style={{ border:`1px solid ${emailOn ? INK_M : HAIR}`, color:INK }}
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold">Récap du lundi</span>
              <span id="recap-description" className="text-xs leading-4" style={{ color:INK_S }}>{emailSubtitle}</span>
            </span>
            <span aria-hidden="true" className="shrink-0 rounded-full p-[3px] w-9 transition-colors" style={{ background:emailOn ? ACCENT : INK_M }}>
              <span className={`block h-4 w-4 rounded-full motion-safe:transition-transform ${emailOn ? "translate-x-[14px]" : ""}`} style={{ background:emailOn ? SURF : INK }} />
            </span>
          </button>
        )}
        {isGuest ? (
          <details className="group">
            <summary className="flex items-center justify-between cursor-pointer min-h-11 md:min-h-8 text-sm [&::-webkit-details-marker]:hidden" style={{ color:INK_S }}>
              Mode sans compte
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 6l5 5 5-5"/></svg>
            </summary>
            <p className="mb-3 text-xs md:hidden" style={{ color:INK_S }}>Tes artistes sont enregistrés sur cet appareil.</p>
            <button
              onClick={() => navigate("/login")}
              className="min-h-11 md:min-h-0" style={{ width:"100%", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8, background:SPOTIFY_GREEN, color:"#000", fontWeight:700, fontSize:13.5, padding:"8px 0", borderRadius:999, border:"none", cursor:"pointer" }}
            >
              <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ display:"block" }} />
              Se connecter avec Spotify
            </button>
            <button
              type="button"
              onClick={() => { exitGuestMode(); navigate("/", { replace:true }); }}
              className="w-full min-h-11 md:min-h-8 text-xs underline-offset-4 hover:underline" style={{ color:INK_S, alignSelf:"center" }}
            >
              Quitter le mode sans compte
            </button>
          </details>
        ) : isDemo ? (
          <button
            onClick={() => navigate("/login")}
            className="min-h-11 md:min-h-0" style={{ width:"100%", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8, background:SPOTIFY_GREEN, color:"#000", fontWeight:700, fontSize:13.5, padding:"8px 0", borderRadius:999, border:"none", cursor:"pointer" }}
          >
            <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ display:"block" }} />
            Se connecter avec Spotify
          </button>
        ) : (
          <div style={{ display:"flex", alignItems:"center", gap:10, padding:8, borderRadius:10 }}>
            <Avatar name={utilisateur?.display_name||"U"} image={utilisateur?.images?.[0]?.url} size={30} />
            <div style={{ flex:1, minWidth:0 }}>
              <span style={{ fontSize:13, fontWeight:500, display:"block", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{utilisateur?.display_name||"Chargement…"}</span>
              <button type="button" onClick={deconnexion} style={{ fontSize:11, color:INK_M, background:"none", border:"none", padding:0, cursor:"pointer", textDecoration:"underline" }}>Se déconnecter</button>
            </div>
          </div>
        )}
        <div className="hidden md:flex" style={{ justifyContent:"center", borderTop:`1px solid ${HAIR}`, paddingTop:12 }}>
          <SpotifyAttribution color={INK_M} />
        </div>
      </div>
    </aside>
  </>
  );
};

Sidebar.propTypes = {
  sidebarOuverte: PropTypes.bool.isRequired,
  setSidebarOuverte: PropTypes.func.isRequired,
  navigate: PropTypes.func.isRequired,
  deconnexion: PropTypes.func.isRequired,
  rechercheArtiste: PropTypes.string.isRequired,
  setRechercheArtiste: PropTypes.func.isRequired,
  ongletActif: PropTypes.string.isRequired,
  setOngletActif: PropTypes.func.isRequired,
  onOpenArtist: PropTypes.func.isRequired,
  chargement: PropTypes.bool.isRequired,
  artistesFiltres: PropTypes.array.isRequired,
  artistesCount: PropTypes.number.isRequired,
  artistReleaseTagMap: PropTypes.object.isRequired,
  artisteChoisi: PropTypes.object,
  isDemo: PropTypes.bool.isRequired,
  isGuest: PropTypes.bool,
  onManageArtists: PropTypes.func,
  emailEnabled: PropTypes.bool.isRequired,
  onToggleEmail: PropTypes.func.isRequired,
  utilisateur: PropTypes.object,
  guestSubStatus: PropTypes.oneOf(["pending", "active", null]),
};

export default Sidebar;
