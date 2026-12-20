import SpotifyAttribution from "../SpotifyAttribution";
import PropTypes from "prop-types";
import { Avatar } from "./primitives";
import { getReleaseTag } from "./helpers";
import { SideNav } from "./Tabs";
import { exitGuestMode } from "./guestArtists";
import { SURF, SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, SPOTIFY_GREEN } from "./theme";

const GUEST_EMAIL_SUBTITLE = {
  none: "Tes sorties de la semaine par email",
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
  const emailOn = isGuest ? guestSubStatus === "pending" || guestSubStatus === "active" : emailEnabled;
  const emailSubtitle = isGuest ? GUEST_EMAIL_SUBTITLE[guestSubStatus] || GUEST_EMAIL_SUBTITLE.none : "Tes sorties de la semaine par email";
  return (
  <>
    <button
      className="md:hidden fixed top-3 left-3 z-50 w-9 h-9 flex items-center justify-center rounded-full"
      style={{ background:SURF2, border:`1px solid ${HAIR}` }}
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
      className={`fixed md:relative top-0 left-0 h-full w-[280px] flex-shrink-0 flex flex-col z-40 transform transition-transform duration-300 ease-in-out ${sidebarOuverte ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}
      style={{ background:SURF, borderRadius:16, border:`1px solid ${HAIR2}`, overflow:"hidden" }}
    >
      <div style={{ padding:"22px 22px 16px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <button onClick={() => navigate("/")} style={{ display:"inline-flex", alignItems:"center", gap:10, fontWeight:700, fontSize:16, letterSpacing:"-0.01em", color:INK }}>
          <span style={{ fontFamily:"'Fraunces',serif", fontWeight:500, fontSize:"1.12em", letterSpacing:"-0.01em" }}>Sillon</span>
        </button>
        <button
          onClick={deconnexion}
          aria-label="Se déconnecter"
          style={{ width:32, height:32, borderRadius:8, display:"grid", placeItems:"center", color:INK_S, background:"none", border:"none", cursor:"pointer" }}
          title="Déconnexion"
        >
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 2h3.5a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5H9M6 4.5l3 3-3 3M9 7.5H2"/>
          </svg>
        </button>
      </div>

      <SideNav
        ongletActif={ongletActif}
        setOngletActif={(id) => { setOngletActif(id); setSidebarOuverte(false); }}
      />

      <div style={{ margin:"0 16px 16px", background:SURF2, border:`1px solid ${HAIR}`, borderRadius:10, display:"flex", alignItems:"center", padding:"0 12px", height:38, gap:10 }}>
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke={INK_M} strokeWidth="1.6"><circle cx="6" cy="6" r="4.5"/><path d="m9.4 9.4 3 3"/></svg>
        <input
          type="text"
          placeholder="Rechercher un artiste…"
          aria-label="Rechercher un artiste"
          value={rechercheArtiste}
          onChange={e => setRechercheArtiste(e.target.value)}
          style={{ border:0, background:"transparent", color:INK, fontFamily:"inherit", fontSize:13.5, outline:"none", width:"100%" }}
        />
      </div>

      <div style={{ padding:"8px 22px", fontSize:10.5, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", color:INK_M, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <span>Artistes suivis</span>
        <span style={{ background:SURF3, color:INK_S, padding:"2px 7px", borderRadius:999, fontSize:10, letterSpacing:0 }}>{artistesCount}</span>
      </div>

      <div style={{ flex:1, overflowY:"auto", padding:"0 8px 12px", scrollbarWidth:"thin", scrollbarColor:`${HAIR} transparent` }}>
        {chargement
          ? [...Array(5)].map((_,i) => (
              <div key={i} style={{ display:"flex", alignItems:"center", gap:12, padding:"8px 12px" }}>
                <div style={{ width:38, height:38, borderRadius:"50%", background:SURF3, flexShrink:0 }}/>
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
                    display:"flex", alignItems:"center", gap:12, padding:"8px 12px", borderRadius:10,
                    width:"100%", textAlign:"left", border:"none", cursor:"pointer", position:"relative", transition:"background .15s",
                    background: isActive ? SURF3 : "transparent",
                  }}
                  onMouseEnter={e => { if(!isActive) e.currentTarget.style.background=SURF2; }}
                  onMouseLeave={e => { if(!isActive) e.currentTarget.style.background="transparent"; }}
                >
                  {tag && (
                    <span style={{ position:"absolute", left:4, top:"50%", transform:"translateY(-50%)", width:4, height:4, borderRadius:"50%", background:ACCENT, boxShadow:"0 0 0 3px rgba(244,237,224,.15)" }}/>
                  )}
                  <Avatar name={artiste.name} image={artiste.images?.[0]?.url} size={38} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <b title={artiste.name} style={{ display:"block", fontSize:13.5, fontWeight:500, color:INK, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{artiste.name}</b>
                    <span style={{ display:"block", fontSize:11.5, color:INK_M }}>{artiste.genres?.[0] || "Artiste"}</span>
                  </div>
                  {tagStr && (
                    <span style={{ fontFamily:'"JetBrains Mono",monospace', fontSize:10, color:ACCENT, padding:"3px 7px", background:"rgba(244,237,224,.14)", borderRadius:999, flexShrink:0 }}>{tagStr}</span>
                  )}
                </button>
              );
            })}
      </div>

      <div style={{ padding:"12px 16px 16px", borderTop:`1px solid ${HAIR2}`, display:"flex", flexDirection:"column", gap:10 }}>
        {!isDemo && (
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, padding:"10px 12px", background:SURF2, border:`1px solid ${HAIR}`, borderRadius:12 }}>
            <div>
              <b style={{ fontSize:12.5, fontWeight:500, display:"block", color:INK }}>Récap du lundi</b>
              <span style={{ fontSize:11, color:INK_M }}>{emailSubtitle}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={emailOn}
              aria-label="Récap du lundi par email"
              onClick={onToggleEmail}
              style={{ width:32, height:18, background:emailOn?ACCENT:SURF3, borderRadius:999, position:"relative", cursor:"pointer", flexShrink:0, border:"none", transition:"background .2s" }}
            >
              <span style={{ position:"absolute", width:14, height:14, borderRadius:"50%", background:"#fff", top:2, right:emailOn?2:undefined, left:emailOn?undefined:2, boxShadow:"0 1px 2px rgba(0,0,0,.3)", transition:"all .2s" }}/>
            </button>
          </div>
        )}
        {isGuest ? (
          <>
            <span style={{ fontSize:10.5, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", color:INK_M }}>Mode sans compte</span>
            <button
              type="button"
              onClick={onManageArtists}
              style={{ width:"100%", background:SURF2, color:INK, border:`1px solid ${HAIR}`, fontWeight:600, fontSize:13, padding:"8px 0", borderRadius:999, cursor:"pointer" }}
            >
              Gérer mes artistes
            </button>
            <button
              onClick={() => navigate("/login")}
              style={{ width:"100%", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8, background:SPOTIFY_GREEN, color:"#000", fontWeight:700, fontSize:13.5, padding:"8px 0", borderRadius:999, border:"none", cursor:"pointer" }}
            >
              <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ display:"block" }} />
              Se connecter avec Spotify
            </button>
            <button
              type="button"
              onClick={() => { exitGuestMode(); navigate("/", { replace:true }); }}
              style={{ fontSize:11, color:INK_M, background:"none", border:"none", padding:0, cursor:"pointer", textDecoration:"underline", alignSelf:"center" }}
            >
              Quitter le mode sans compte
            </button>
          </>
        ) : isDemo ? (
          <button
            onClick={() => navigate("/login")}
            style={{ width:"100%", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8, background:SPOTIFY_GREEN, color:"#000", fontWeight:700, fontSize:13.5, padding:"8px 0", borderRadius:999, border:"none", cursor:"pointer" }}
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
        <div className="hidden md:flex" style={{ justifyContent:"center", marginTop:4 }}>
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
