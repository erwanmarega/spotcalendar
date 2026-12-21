import SpotifyAttribution from "../components/SpotifyAttribution";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import iconeProfil from "../assets/profile-icon.avif";
import dayjs from "dayjs";
import "dayjs/locale/fr";
import {
  checkTokens,
  refreshToken,
  logout,
  fetchSpotifyData,
  getEmailPreferences,
  setEmailPreferences,
  getDemoData,
  getPublicReleases,
  getPublicArtistAlbums,
  getGuestSubscription,
  updateGuestSubscriptionArtists,
  deleteGuestSubscription,
} from "../api";
import DiscoverTab from "../components/discover/DiscoverTab";
import { BG, SURF, SURF2, HAIR, HAIR2, INK, INK_S, ACCENT } from "../components/calendar/theme";
import { DEMO_ARTISTES, DEMO_SORTIES_GLOBALES, DEMO_GENRES, getDemoDiscography } from "../components/calendar/demoData";
import Sidebar from "../components/calendar/Sidebar";
import CalendarTab from "../components/calendar/CalendarTab";
import ArtistesTab from "../components/calendar/ArtistesTab";
import HomeTab from "../components/calendar/home/HomeTab";
import { BottomNav } from "../components/calendar/Tabs";
import { safeSpotifyUrl } from "../components/calendar/helpers";
import ManageArtistsPanel from "../components/calendar/ManageArtistsPanel";
import GuestEmailDialog from "../components/calendar/GuestEmailDialog";
import { loadGuestSub, clearGuestSub } from "../components/calendar/guestSubscription";
import { isGuestMode, exitGuestMode, loadGuestArtists, saveGuestArtists } from "../components/calendar/guestArtists";

dayjs.locale("fr");

const LAST_VISIT_KEY = "spotcal:lastVisit";

const readLastVisit = () => {
  try {
    const raw = localStorage.getItem(LAST_VISIT_KEY);
    const d = raw ? dayjs(raw) : null;
    return d?.isValid() ? d : null;
  } catch { return null; }
};

const GENRE_COLORS = ["#f4ede0","#b4a4d6","#e89aa3","#91b6d1","#FF6384","#36A2EB","#FFCE56","#4BC0C0","#9966FF","#FF9F40"];

const buildGenreChart = (artistList) => {
  const compteGenres = {};
  artistList.forEach(a => a?.genres?.forEach(g => { compteGenres[g] = (compteGenres[g]||0)+1; }));
  const genresTries = Object.entries(compteGenres).sort((a,b) => b[1]-a[1]).slice(0,10);
  return { labels: genresTries.map(([g])=>g), datasets:[{ label:"Artistes", data:genresTries.map(([,c])=>c), backgroundColor:genresTries.map((_,i)=>GENRE_COLORS[i%GENRE_COLORS.length]), borderColor:"#121212", borderWidth:2 }] };
};

const Calendar = () => {
  const [ongletActif, setOngletActif] = useState("home");
  const [artistes, setArtistes] = useState([]);
  const [donneesGenres, setDonneesGenres] = useState({ labels:[], datasets:[] });
  const [chargement, setChargement] = useState(false);
  const [artisteChoisi, setArtisteChoisi] = useState(null);
  const [toutesSorties, setToutesSorties] = useState([]);
  const [utilisateur, setUtilisateur] = useState(null);
  const [rechercheArtiste, setRechercheArtiste] = useState("");
  const [sidebarOuverte, setSidebarOuverte] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [sortiesGlobales, setSortiesGlobales] = useState([]);
  const [chargementCalendrier, setChargementCalendrier] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [guestSubStatus, setGuestSubStatus] = useState(null);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [topArtistes, setTopArtistes] = useState([]);
  const [lastVisit] = useState(readLastVisit);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const mainRef = useRef(null);
  useEffect(() => {
    if (isMobile && mainRef.current) mainRef.current.scrollTop = 0;
  }, [ongletActif, isMobile]);

  const tokenExpiresAtRef = useRef(null);
  const cacheAlbumsRef = useRef({});
  const isDemoRef = useRef(false);
  const isGuestRef = useRef(false);
  const guestDirtyRef = useRef(false);
  const guestRequestRef = useRef(null);
  const guestRetryAt = useRef(0);
  const [guestProgress, setGuestProgress] = useState("");
  const [guestWarning, setGuestWarning] = useState("");
  const demoImageMapRef = useRef({});

  const [aujourdHui] = useState(() => dayjs());
  const navigate = useNavigate();
  useEffect(() => {
    try { localStorage.setItem(LAST_VISIT_KEY, dayjs().toISOString()); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const artistReleaseTagMap = useMemo(() => {
    const map = {};
    sortiesGlobales.forEach(s => {
      const diff = s.date.startOf("day").diff(aujourdHui.startOf("day"), "day");
      if (diff >= -1 && diff <= 30) {
        if (!map[s.artiste] || Math.abs(diff) < Math.abs(map[s.artiste].diff)) {
          map[s.artiste] = { diff, date: s.date };
        }
      }
    });
    return map;
  }, [sortiesGlobales, aujourdHui]);

  const rafraichirToken = useCallback(async () => {
    await refreshToken();
    tokenExpiresAtRef.current = Date.now() + 3600 * 1000;
  }, []);

  const fetchAvecAuth = useCallback(async function request(path, options = {}, retries = 1) {
    setChargement(true);
    try {
      if (!tokenExpiresAtRef.current || Date.now() >= tokenExpiresAtRef.current) await rafraichirToken();
      return await fetchSpotifyData(path.replace(/^\/+|\/+$/g, ""), options);
    } catch (e) {
      if (e.message.includes("429") && retries > 0) { await new Promise(r => setTimeout(r, 2000)); return request(path, options, retries-1); }
      return null;
    } finally { setChargement(false); }
  }, [rafraichirToken]);

  const recupererArtistes = useCallback(async () => {
    const data = await fetchAvecAuth("me/following?type=artist&limit=50");
    if (data) {
      setArtistes(data.artists.items);
      return data.artists.items;
    }
    return [];
  }, [fetchAvecAuth]);

  const recupererToutesSortiesGlobales = useCallback(async (artistesList) => {
    if (!artistesList?.length) return;
    setChargementCalendrier(true);
    const since = dayjs().subtract(3, "month").format("YYYY-MM-DD");
    const results = [];
    try {
      if (!tokenExpiresAtRef.current || Date.now() >= tokenExpiresAtRef.current) { await refreshToken(); tokenExpiresAtRef.current = Date.now() + 3600000; }
      for (let i = 0; i < artistesList.length; i += 5) {
        const batch = artistesList.slice(i, i+5);
        const batchResults = await Promise.all(batch.map(async (a) => {
          try {
            const data = await fetchSpotifyData(`artists/${a.id}/albums?include_groups=album,single&limit=10&market=FR`);
            return data.items.filter(item => item.release_date >= since).map(item => ({
              albumId: item.id, date: dayjs(item.release_date), titre: item.name,
              artiste: a.name, type: item.album_type, groupe: item.album_group,
              lienSpotify: safeSpotifyUrl(item.external_urls?.spotify), image: item.images[0]?.url || iconeProfil,
            }));
          } catch { return []; }
        }));
        results.push(...batchResults.flat());
      }
      setSortiesGlobales(results);
    } finally { setChargementCalendrier(false); }
  }, []);

  const recupererChansonsRecentes = useCallback(async () => {
    const data = await fetchAvecAuth("me/player/recently-played?limit=50");
    if (!data) return;
    const chansons = data.items.map(i => i.track).filter(Boolean);
    if (!chansons.length) return;
    const idsArtistes = [...new Set(chansons.flatMap(c => c.artists.map(a => a.id)))];
    const artisteData = [];
    for (let i = 0; i < idsArtistes.length; i += 50) {
      const d = await fetchAvecAuth(`artists?ids=${idsArtistes.slice(i, i+50).join(",")}`);
      if (d) artisteData.push(...d.artists);
    }
    if (!artisteData.length) return;
    setDonneesGenres(buildGenreChart(artisteData));
  }, [fetchAvecAuth]);

  const recupererPlaylistEnBoucle = useCallback(async () => {
    let playlists = [], url = "me/playlists?limit=50";
    while (url) {
      const data = await fetchAvecAuth(url);
      if (!data) return;
      playlists = [...playlists, ...data.items];
      url = data.next ? data.next.replace("https://api.spotify.com/v1","") : null;
    }
    const pl = playlists.find(p => p.name === "En Boucle" || p.name === "On Repeat");
    if (!pl) { await recupererChansonsRecentes(); return; }
    const d = await fetchAvecAuth(`playlists/${pl.id}/tracks?limit=50`);
    if (!d) return;
    const chansons = d.items.map(i => i.track).filter(Boolean);
    if (!chansons.length) { await recupererChansonsRecentes(); return; }
    const idsArtistes = [...new Set(chansons.flatMap(c => c.artists.map(a => a.id)))];
    const artisteData = [];
    for (let i = 0; i < idsArtistes.length; i += 50) {
      const ad = await fetchAvecAuth(`artists?ids=${idsArtistes.slice(i,i+50).join(",")}`);
      if (ad) artisteData.push(...ad.artists);
    }
    if (!artisteData.length) return;
    setDonneesGenres(buildGenreChart(artisteData));
  }, [fetchAvecAuth, recupererChansonsRecentes]);

  const recupererSortiesGuest = useCallback(async (list) => {
    guestRequestRef.current?.abort();
    const controller = new AbortController();
    guestRequestRef.current = controller;
    const current = () => !controller.signal.aborted;
    setGuestWarning("");
    setGuestProgress("");
    setSortiesGlobales([]);
    setChargementCalendrier(Boolean(list.length));
    const releases = [];
    let failed = 0;
    let retried = false;
    let offset = 0;
    try {
      while (offset < list.length && current()) {
        // Keep the first render small and limit 200 artists to five batches.
        const ids = list.slice(offset, offset + (offset ? 50 : 2)).map(a => a.id);
        while (guestRetryAt.current > Date.now()) {
          const wait = guestRetryAt.current - Date.now();
          setGuestProgress("Spotify est sollicité. Reprise automatique en attente…");
          await new Promise(resolve => {
            const timer = setTimeout(resolve, Math.min(wait, 2147483647));
            controller.signal.addEventListener("abort", () => {
              clearTimeout(timer);
              resolve();
            }, { once:true });
          });
          if (!current()) return;
        }
        setGuestProgress(`Chargement des sorties… ${offset}/${list.length} artistes`);
        let data;
        try {
          data = await getPublicReleases(ids, controller.signal);
        } catch (error) {
          if (!current()) return;
          if (error.retryAfterSeconds > 0 || error.status === 503) {
            guestRetryAt.current = Date.now() + (error.retryAfterSeconds || 2) * 1000;
            if (error.status === 503 && !retried) {
              retried = true;
              continue;
            }
          }
          throw error;
        }
        if (!current()) return;
        const batch = (data.releases || []).map(r => ({
          albumId: r.albumId, date: dayjs(r.date), titre: r.titre, artiste: r.artiste,
          type: r.type, groupe: r.groupe,
          lienSpotify: safeSpotifyUrl(r.lienSpotify), image: r.image || iconeProfil,
        }));
        setSortiesGlobales([...releases, ...batch].sort((a,b) => b.date - a.date));
        if (data.retryAfterSeconds > 0) {
          guestRetryAt.current = Date.now() + data.retryAfterSeconds * 1000;
          if (data.failed && !retried) {
            retried = true;
            continue;
          }
        }
        releases.push(...batch);
        failed += data.failed || 0;
        offset += ids.length;
      }
      if (failed) setGuestWarning("Calendrier incomplet. Certaines sorties sont indisponibles.");
    } catch (error) {
      if (current()) setGuestWarning(`Calendrier incomplet. ${error.message || "Impossible de charger tes sorties."}`);
    } finally {
      if (current()) {
        setChargementCalendrier(false);
        setGuestProgress("");
      }
    }
  }, []);

  const recupererSortiesArtiste = useCallback(async (idArtiste) => {
    if (isDemoRef.current) {
      const nom = DEMO_ARTISTES.find(a => a.id === idArtiste)?.name;
      const image = demoImageMapRef.current[nom] || null;
      setToutesSorties(getDemoDiscography(nom).map(s => ({ ...s, image: s.image ? (image || s.image) : null })));
      return;
    }
    if (cacheAlbumsRef.current[idArtiste]) {
      const cached = cacheAlbumsRef.current[idArtiste];
      setToutesSorties(cached); return;
    }
    if (isGuestRef.current) {
      try {
        const data = await getPublicArtistAlbums(idArtiste);
        const fmt = (data.releases || []).map(r => ({ date:dayjs(r.date), titre:r.titre, type:r.type, groupe:r.groupe, lienSpotify:safeSpotifyUrl(r.lienSpotify), image:r.image||iconeProfil }));
        cacheAlbumsRef.current[idArtiste] = fmt;
        setToutesSorties(fmt);
      } catch (e) {
        toast.error(e.message || "Discographie indisponible.", { position:"bottom-right", theme:"dark" });
      }
      return;
    }
    const cutoff = dayjs().subtract(5, "year");
    let all = [], url = `artists/${idArtiste}/albums?include_groups=album,single,compilation,appears_on&limit=50&market=FR`;
    while (url) {
      const data = await fetchAvecAuth(url);
      if (!data) return;
      all = [...all, ...data.items];
      if (data.items.at(-1) && dayjs(data.items.at(-1).release_date).isBefore(cutoff)) break;
      url = data.next ? data.next.replace("https://api.spotify.com/v1","") : null;
    }
    const fmt = all.map(item => ({ date:dayjs(item.release_date), titre:item.name, type:item.album_type, groupe:item.album_group, lienSpotify:safeSpotifyUrl(item.external_urls?.spotify), image:item.images[0]?.url||iconeProfil }));
    cacheAlbumsRef.current[idArtiste] = fmt;
    setToutesSorties(fmt);
  }, [fetchAvecAuth]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const tokens = await checkTokens();
        if (!tokens?.access_token_exists) throw new Error("not authenticated");
        if (tokens?.expires_at) tokenExpiresAtRef.current = parseInt(tokens.expires_at);
      } catch {
        if (cancelled) return;
        if (isGuestMode()) {
          const list = loadGuestArtists();
          isGuestRef.current = true; setIsGuest(true);
          setArtistes(list);
          setTopArtistes(list.slice(0, 10));
          setDonneesGenres(buildGenreChart(list));
          if (list.length === 0) setPanelOpen(true);
          const sub = loadGuestSub();
          if (sub) {
            getGuestSubscription(sub).then(r => setGuestSubStatus(r?.status === "active" ? "active" : "pending")).catch(e => {
              if (e?.status === 404 || e?.status === 401) { clearGuestSub(); setGuestSubStatus(null); }
            });
          }
          await recupererSortiesGuest(list);
          return;
        }
        isDemoRef.current = true; setIsDemo(true);
        setArtistes(DEMO_ARTISTES);
        setTopArtistes(DEMO_ARTISTES);
        setSortiesGlobales(DEMO_SORTIES_GLOBALES);
        setDonneesGenres(DEMO_GENRES);
        getDemoData().then(data => {
          if (!data.artists) return;
          const imageMap = Object.fromEntries(data.artists.filter(a=>a.image).map(a=>[a.name,a.image]));
          demoImageMapRef.current = imageMap;
          setArtistes(prev => prev.map(a => ({ ...a, images: imageMap[a.name] ? [{url:imageMap[a.name]}] : a.images })));
          setSortiesGlobales(prev => prev.map(s => ({ ...s, image: imageMap[s.artiste]||s.image })));
        }).catch(()=>{});
        return;
      }
      // Spotify Development Mode answers 403 for accounts not allowlisted in the dashboard.
      try {
        if (!tokenExpiresAtRef.current || Date.now() >= tokenExpiresAtRef.current) await rafraichirToken();
        setUtilisateur(await fetchSpotifyData("me"));
      } catch (e) {
        if (e.message?.includes("403")) {
          try { await logout(); } catch { /* cookies may already be gone */ }
          navigate("/login", { replace:true, state:{ error:"Ton compte Spotify n'est pas encore autorisé pendant la bêta. Tu peux utiliser Sillon sans compte en attendant." } });
          return;
        }
      }
      const [artistesList] = await Promise.all([
        recupererArtistes(), recupererPlaylistEnBoucle(),
        getEmailPreferences().then(p => setEmailEnabled(p.enabled)).catch(()=>{}),
        fetchSpotifyData("me/top/artists?limit=10&time_range=short_term")
          .then(d => { if (d?.items) setTopArtistes(d.items); })
          .catch(()=>{}),
      ]);
      if (artistesList?.length) await recupererToutesSortiesGlobales(artistesList);
    };
    init();
    return () => { cancelled = true; guestRequestRef.current?.abort(); };
  }, [navigate, rafraichirToken, recupererArtistes, recupererPlaylistEnBoucle, recupererToutesSortiesGlobales, recupererSortiesGuest]);

  const handleGuestChange = (list) => {
    saveGuestArtists(list);
    guestDirtyRef.current = true;
    setArtistes(list);
    setTopArtistes(list.slice(0, 10));
    setDonneesGenres(buildGenreChart(list));
    if (artisteChoisi && !list.some(a => a.id === artisteChoisi.id)) {
      setArtisteChoisi(null); setToutesSorties([]);
    }
  };

  const closePanel = useCallback(() => {
    setPanelOpen(false);
    if (guestDirtyRef.current) {
      guestDirtyRef.current = false;
      const list = loadGuestArtists();
      recupererSortiesGuest(list);
      const sub = loadGuestSub();
      if (sub) {
        updateGuestSubscriptionArtists(sub, list.map(a => a.id)).catch(e => {
          if (e?.status === 404 || e?.status === 401) { clearGuestSub(); setGuestSubStatus(null); }
        });
      }
    }
  }, [recupererSortiesGuest]);

  const deconnexion = useCallback(() => {
    if (isGuestRef.current) { exitGuestMode(); navigate("/", { replace:true }); return; }
    toast.info("Déconnexion en cours... 👋", { position:"bottom-right", autoClose:2000, theme:"dark" });
    setTimeout(async () => { try { await logout(); } catch { /* Redirect even if the session has expired. */ } finally { navigate("/", {replace:true,state:{fromLogout:true}}); } }, 2000);
  }, [navigate]);

  const handleSpotifyLinkClick = useCallback((titre) => {
    toast.success(`Redirection vers Spotify 🎧 : ${titre}`, { position:"bottom-right", autoClose:3000, theme:"dark" });
  }, []);

  const artistesFiltres = useMemo(() => {
    const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
    const query = normalize(rechercheArtiste);
    return query ? artistes.filter(a => normalize(a.name).includes(query)) : artistes;
  }, [artistes, rechercheArtiste]);

  const deselectionnerArtiste = () => { setArtisteChoisi(null); setToutesSorties([]); };

  const ouvrirArtiste = (artiste) => {
    setArtisteChoisi(artiste);
    recupererSortiesArtiste(artiste.id);
    setOngletActif("artists");
  };

  const toggleGuestEmail = async () => {
    const sub = loadGuestSub();
    if (!guestSubStatus || !sub) { setEmailDialogOpen(true); return; }
    try {
      await deleteGuestSubscription(sub);
    } catch (e) {
      if (e?.status !== 404) {
        toast.error("Impossible de te désabonner pour le moment. Réessaie.", { position:"bottom-right", theme:"dark" });
        return;
      }
    }
    clearGuestSub();
    setGuestSubStatus(null);
  };

  const toggleEmail = () => {
    if (isGuestRef.current) { toggleGuestEmail(); return; }
    const next = !emailEnabled;
    setEmailEnabled(next);
    setEmailPreferences(next).catch(() => setEmailEnabled(!next));
  };

  return (
    <div
      style={{ height:isMobile ? "100dvh" : undefined, background:BG, color:INK, WebkitFontSmoothing:"antialiased" }}
      className="flex h-screen overflow-hidden flex-col md:flex-row md:p-2 md:gap-2"
    >
      <Sidebar
        sidebarOuverte={sidebarOuverte} setSidebarOuverte={setSidebarOuverte}
        navigate={navigate} deconnexion={deconnexion}
        rechercheArtiste={rechercheArtiste} setRechercheArtiste={setRechercheArtiste}
        ongletActif={ongletActif} setOngletActif={setOngletActif}
        chargement={chargement} artistesFiltres={artistesFiltres} artistesCount={artistes.length}
        artistReleaseTagMap={artistReleaseTagMap} artisteChoisi={artisteChoisi} onOpenArtist={ouvrirArtiste}
        isDemo={isDemo} isGuest={isGuest} onManageArtists={() => setPanelOpen(true)} emailEnabled={emailEnabled} onToggleEmail={toggleEmail} utilisateur={utilisateur} guestSubStatus={guestSubStatus}
      />

      <main
        ref={mainRef}
        style={{ flex:1, minHeight:0, background:SURF, borderRadius:isMobile ? 0 : 16, border:isMobile ? "none" :`1px solid ${HAIR2}`, overflowY:"auto", overflowX:"hidden", scrollbarWidth:"thin", scrollbarColor:`${HAIR} transparent`, display:"flex", flexDirection:"column" }}
      >
        {(isMobile || isDemo || isGuest) && (
          <div style={{
            display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexShrink:0,
            ...(isMobile ? { position:"sticky", top:0, zIndex:20, minHeight:60, padding:"calc(8px + env(safe-area-inset-top)) 12px 8px 64px", background:SURF2 }
              : { padding:"10px 24px", background:"rgba(244,237,224,.08)" }),
            borderBottom:`1px solid rgba(244,237,224,.18)`,
          }}>
            <p style={{ fontSize:isMobile ? 14 : 13, color:INK_S, margin:0 }}>
              <span style={{ color:ACCENT, fontWeight:600 }}>{isDemo ? "Mode démo" : isGuest ? "Mode sans compte" : "Sillon"}</span>
              {!isMobile && (isDemo ? " — Connecte-toi pour voir tes vraies données Spotify" : " — tes artistes sont enregistrés sur cet appareil")}
            </p>
            {(isDemo || isGuest) && (
              <button onClick={() => isDemo ? navigate("/login") : setPanelOpen(true)}
                style={{ background:ACCENT, color:"#000", fontWeight:700, fontSize:isMobile ? 13 : 12, padding:isMobile ? "8px 12px" : "6px 16px", minHeight:isMobile ? 44 : undefined, borderRadius:999, border:"none", cursor:"pointer", flexShrink:0 }}>
                {isDemo ? "Se connecter" : "Gérer mes artistes"}
              </button>
            )}
          </div>
        )}

        <div className={isMobile ? "px-4 pt-5 pb-6" : "px-10 pt-9 pb-10"} style={{ flex:1, width:"100%", maxWidth:1200, margin:"0 auto" }}>

          {isGuest && (guestProgress || guestWarning) && (
            <div role="status" style={{ color:INK_S, fontSize:14, marginBottom:16 }}>
              {guestProgress || guestWarning}
              {guestWarning && (
                <button type="button" onClick={() => recupererSortiesGuest(artistes)}
                  style={{ marginLeft:10, color:ACCENT, textDecoration:"underline", cursor:"pointer" }}>
                  Réessayer
                </button>
              )}
            </div>
          )}

          {ongletActif === "home" && (
            <HomeTab
              releases={sortiesGlobales} topArtists={topArtistes} today={aujourdHui} lastVisit={lastVisit}
              loading={chargementCalendrier && sortiesGlobales.length === 0} isMobile={isMobile}
              userName={utilisateur?.display_name}
              onOpenCalendar={() => setOngletActif("calendar")}
              onListen={handleSpotifyLinkClick}
            />
          )}

          {ongletActif === "calendar" && (
            <CalendarTab
              releases={sortiesGlobales} today={aujourdHui} isMobile={isMobile}
              loading={chargementCalendrier && sortiesGlobales.length === 0}
              onListen={handleSpotifyLinkClick}
            />
          )}

          {ongletActif === "discover" && (
            <DiscoverTab isDemo={isDemo} isGuest={isGuest} onConnectSpotify={() => navigate("/login")} today={aujourdHui} isMobile={isMobile} onListen={handleSpotifyLinkClick} />
          )}

          {ongletActif === "artists" && (
            <ArtistesTab
              artistes={artistes} artisteChoisi={artisteChoisi} chargement={chargement}
              artistReleases={toutesSorties}
              donneesGenres={donneesGenres} artistReleaseTagMap={artistReleaseTagMap}
              today={aujourdHui} isMobile={isMobile}
              onSelectArtiste={(a) => { setArtisteChoisi(a); recupererSortiesArtiste(a.id); }}
              onBack={deselectionnerArtiste}
              onListen={handleSpotifyLinkClick}
            />
          )}

          {isMobile && (
            <div style={{ display:"flex", justifyContent:"center", marginTop:24 }}>
              <SpotifyAttribution color={INK_S} />
            </div>
          )}

        </div>

      </main>
      {isMobile && <BottomNav ongletActif={ongletActif} setOngletActif={setOngletActif} />}

      <ManageArtistsPanel open={panelOpen} onClose={closePanel} artists={artistes} onChange={handleGuestChange} isMobile={isMobile} />

      {isGuest && (
        <GuestEmailDialog
          open={emailDialogOpen} onClose={() => setEmailDialogOpen(false)}
          artistIds={artistes.map(a => a.id)} isMobile={isMobile}
          onSubscribed={() => setGuestSubStatus("pending")}
        />
      )}

      <ToastContainer style={isMobile ? { bottom:"calc(64px + env(safe-area-inset-bottom))" } : undefined} position="bottom-right" autoClose={3000} theme="dark"
        toastClassName="!bg-[#1d1a17] !text-[#f4ede0] !border !border-[#2a2622] !rounded-xl !shadow-xl"
        progressClassName="!bg-[#f4ede0]"
      />
    </div>
  );
};

export default Calendar;
