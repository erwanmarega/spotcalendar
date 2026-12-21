import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { checkTokens, startOAuth } from "../api";
import { enterGuestMode } from "../components/calendar/guestArtists";
import SpotifyAttribution from "../components/SpotifyAttribution";
import dayjs from "dayjs";
import "dayjs/locale/fr";

dayjs.locale("fr");

const BG    = "#0c0b0a";
const SURF  = "#161412";
const SURF2 = "#1d1a17";
const SURF3 = "#26221d";
const HAIR  = "#2a2622";
const INK   = "#f4ede0";
const INK_S = "#c9bfa9";
const INK_M = "#7c7468";
const INK_F = "#4a443c";
// Official Spotify Green: only used for the "Se connecter avec Spotify" button.
const SPOTIFY_GREEN = "#1ED760";
const PEACH = "#f4ede0";
const LAVENDER = "#b4a4d6";
const POWDER = "#91b6d1";
const ROSE  = "#e89aa3";
const AMBER = INK_S;

const MINI_CELLS = [
  { d:"",   bars:[] },         { d:"",   bars:[] },        { d:"1",  bars:[] },
  { d:"2",  bars:[] },         { d:"3",  bars:[PEACH] },   { d:"4",  bars:[] },
  { d:"5",  bars:[] },         { d:"6",  bars:[] },        { d:"7",  bars:[AMBER] },
  { d:"8",  bars:[] },         { d:"9",  bars:[] },        { d:"10", bars:[LAVENDER] },
  { d:"11", bars:[] },         { d:"12", bars:[] },        { d:"13", bars:[] },
  { d:"14", bars:[] },         { d:"15", bars:[ROSE] },    { d:"16", bars:[POWDER] },
  { d:"17", bars:[] },         { d:"18", bars:[AMBER] },   { d:"19", bars:[] },
  { d:"20", bars:[] },         { d:"21", bars:[AMBER] },   { d:"22", bars:[] },
  { d:"23", bars:[] },         { d:"24", bars:[LAVENDER] },{ d:"25", bars:[] },
  { d:"26", bars:[] },         { d:"27", bars:[] },        { d:"28", bars:[PEACH,ROSE] },
];

const Login = () => {
  const navigate  = useNavigate();
  const location  = useLocation();
  const [connecting, setConnecting] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const messageErreur = loginError || location.state?.error || null;
  const [heure, setHeure] = useState(() => dayjs().format("HH:mm"));

  const idClient      = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const uriRedirection = import.meta.env.VITE_REDIRECT_URI;
  const permissions   = [
    "user-follow-read","user-read-recently-played",
    "user-read-private","user-read-email","user-top-read",
  ];
  const urlAuth = idClient && uriRedirection
    ? `https://accounts.spotify.com/authorize?${new URLSearchParams({ response_type:"code", client_id:idClient, scope:permissions.join(" "), redirect_uri:uriRedirection, show_dialog:"true" })}`
    : "";

  useEffect(() => {
    const id = setInterval(() => setHeure(dayjs().format("HH:mm")), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (location.state?.fromLogout) return;
    checkTokens()
      .then(data => {
        if (data.access_token_exists && data.expires_at && Date.now() < parseInt(data.expires_at))
          navigate("/calendar");
      })
      .catch(() => {});
  }, [navigate, location]);

  const gererConnexion = async () => {
    if (!urlAuth || connecting) return;
    setConnecting(true);
    try {
      const { state, challenge } = await startOAuth();
      sessionStorage.setItem("oauth_state", state);
      const params = new URLSearchParams({ state, code_challenge: challenge, code_challenge_method: "S256" });
      window.location.href = `${urlAuth}&${params}`;
    } catch {
      setLoginError("Connexion indisponible. Réessaie dans un instant.");
      setConnecting(false);
    }
  };

  if (!idClient || !uriRedirection) {
    return <div style={{ color:"#e08080", textAlign:"center", padding:32 }}>Erreur de configuration.</div>;
  }

  const today = String(dayjs().date());

  return (
    <>
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0}
        body{background:${BG};color:${INK}}
        @keyframes float-card{0%,100%{transform:rotate(4deg) translateY(0)}50%{transform:rotate(4deg) translateY(-7px)}}
        @keyframes pulse-dot{0%,100%{box-shadow:0 0 0 0 rgba(244,237,224,.5)}60%{box-shadow:0 0 0 5px rgba(244,237,224,0)}}
        .login-btn-spotify:hover{background:#1bc455!important;transform:translateY(-1px)!important;box-shadow:0 22px 40px -16px rgba(30,215,96,.6)!important}
        .scene-stat:not(:last-child){border-right:1px solid ${HAIR};padding-right:20px;margin-right:0}
        @media(max-width:860px){.login-shell{grid-template-columns:1fr!important}.login-scene{display:none!important}}
        @media(max-width:560px){
          .login-shell{padding:0!important;gap:0!important;min-height:100svh!important}
          .login-form-side{min-width:0;padding:28px 16px calc(16px + env(safe-area-inset-bottom))!important;align-items:flex-start!important}
          .login-form-side button{min-height:48px;padding-inline:12px!important}
          .login-form-side button + p{font-size:14px!important}
          .login-form-side a{display:inline-flex;align-items:center;min-height:44px;font-size:14px!important;color:${INK_S}!important}
        }
      `}</style>

      <div className="login-shell" style={{
        display:"grid", gridTemplateColumns:"1fr 1fr",
        minHeight:"100vh", padding:14, gap:14, background:BG,
      }}>

        <aside className="login-scene" style={{
          borderRadius:22, padding:28, overflow:"hidden", position:"relative",
          display:"flex", flexDirection:"column", justifyContent:"space-between",
          background:`radial-gradient(ellipse at 30% 18%, rgba(244,237,224,.11) 0%, transparent 55%),
                      radial-gradient(ellipse at 72% 82%, rgba(244,237,224,.06) 0%, transparent 50%), ${SURF2}`,
          border:`1px solid ${HAIR}`,
        }}>
          <div style={{ position:"absolute", inset:0, pointerEvents:"none", borderRadius:22, opacity:.35,
            backgroundImage:`url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.05'/%3E%3C/svg%3E")`,
            backgroundSize:"140px",
          }}/>

          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", position:"relative", zIndex:2 }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontWeight:500, fontSize:18, color:INK, letterSpacing:"-0.01em" }}>Sillon</span>
            </div>
            <span style={{ fontSize:12, color:INK_M, letterSpacing:"0.06em" }}>{heure}</span>
          </div>

          <div style={{ position:"relative", flex:1, display:"flex", alignItems:"center", justifyContent:"center", margin:"28px 0 20px" }}>

            <div style={{
              position:"absolute", top:-10, left:-4, zIndex:4,
              transform:"rotate(-4deg)",
              display:"flex", alignItems:"center",
              background:SURF, border:`1px solid ${HAIR}`, borderRadius:999,
              padding:"5px 14px 5px 5px",
              boxShadow:"0 4px 18px rgba(0,0,0,.45)",
            }}>
              {[PEACH, ROSE, LAVENDER].map((c,i) => (
                <div key={i} style={{ width:26, height:26, borderRadius:"50%", background:`linear-gradient(135deg,${c},${c}99)`, border:`2px solid ${SURF}`, marginLeft: i===0?0:-8, flexShrink:0 }}/>
              ))}
              <span style={{ fontSize:11.5, fontWeight:500, color:INK_S, marginLeft:8, whiteSpace:"nowrap" }}>3 sorties en cours</span>
            </div>

            <div style={{
              transform:"rotate(-3deg)", position:"relative", zIndex:2,
              background:SURF, border:`1px solid ${HAIR}`, borderRadius:16,
              padding:14, width:248,
              boxShadow:"0 16px 48px rgba(0,0,0,.55)",
            }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
                <span style={{ fontSize:13, fontWeight:400, color:INK, textTransform:"capitalize", letterSpacing:"-0.01em" }}>
                  {dayjs().format("MMMM YYYY")}
                </span>
                <div style={{ display:"flex", gap:4 }}>
                  {[PEACH, ROSE, LAVENDER].map((c,i) => <span key={i} style={{ width:5, height:5, borderRadius:"50%", background:c }}/>)}
                </div>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2, marginBottom:3 }}>
                {["L","M","M","J","V","S","D"].map((d,i) => (
                  <div key={i} style={{ fontSize:8, fontWeight:700, color:INK_M, textAlign:"center", textTransform:"uppercase", letterSpacing:"0.08em", paddingBottom:3 }}>{d}</div>
                ))}
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2 }}>
                {MINI_CELLS.map((cell, i) => {
                  const isToday = cell.d === today;
                  const isWeekend = (i % 7) >= 5;
                  return (
                    <div key={i} style={{
                      borderRadius:4, padding:"4px 2px 3px", minHeight:26,
                      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"space-between", gap:2,
                      background: isToday ? "rgba(244,237,224,.14)" : isWeekend ? BG : SURF2,
                      border: isToday ? "1px solid rgba(244,237,224,.32)" : `1px solid ${HAIR}`,
                    }}>
                      <span style={{ fontSize:8, fontWeight: isToday ? 700 : 400, color: isToday ? PEACH : cell.d ? INK_S : "transparent" }}>{cell.d || "·"}</span>
                      <div style={{ display:"flex", gap:1, width:"100%", justifyContent:"center" }}>
                        {cell.bars.map((c,j) => <div key={j} style={{ flex:1, height:2.5, borderRadius:2, background:c, maxWidth:12 }}/>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{
              position:"absolute", bottom:0, right:-12, zIndex:4,
              transform:"rotate(4deg)",
              animation:"float-card 4s ease-in-out infinite",
              background:SURF3, border:`1px solid ${HAIR}`, borderRadius:14,
              padding:"12px 14px", width:184,
              boxShadow:"0 20px 48px rgba(0,0,0,.65)",
            }}>
              <div style={{ display:"flex", gap:10, alignItems:"center" }}>
                <div style={{ width:38, height:38, borderRadius:8, background:`linear-gradient(135deg,${AMBER},${PEACH})`, flexShrink:0 }}/>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:11.5, fontWeight:600, color:INK, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>New Album</div>
                  <div style={{ fontSize:10, color:INK_M }}>Artiste · Vendredi</div>
                </div>
              </div>
              <div style={{ marginTop:10, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div>
                  <span style={{ fontSize:24, fontWeight:400, color:INK, lineHeight:1 }}>3</span>
                  <div style={{ fontSize:9, color:INK_M, marginTop:1 }}>jours</div>
                </div>
                <span style={{ display:"inline-flex", alignItems:"center", gap:5, fontSize:9.5, fontWeight:700, color:PEACH, background:"rgba(244,237,224,.14)", border:"1px solid rgba(244,237,224,.28)", borderRadius:999, padding:"3px 9px" }}>
                  <span style={{ width:5, height:5, borderRadius:"50%", background:PEACH, animation:"pulse-dot 2s ease-in-out infinite", display:"inline-block" }}/>
                  Bientôt
                </span>
              </div>
            </div>
          </div>

          <div style={{ display:"flex", gap:20, paddingTop:16, borderTop:`1px solid ${HAIR}`, position:"relative", zIndex:2 }}>
            {[{val:"1 200",label:"mélomanes"},{val:"87k",label:"sorties"},{val:"0 €",label:"en bêta"}].map(({val,label},i,arr) => (
              <div key={i} style={{ paddingRight: i<arr.length-1?20:0, borderRight: i<arr.length-1?`1px solid ${HAIR}`:"none" }}>
                <div style={{ fontSize:20, fontWeight:400, color:INK, lineHeight:1, letterSpacing:"-0.01em" }}>{val}</div>
                <div style={{ fontSize:11, color:INK_M, marginTop:3 }}>{label}</div>
              </div>
            ))}
          </div>
        </aside>

        <main className="login-form-side" style={{ display:"flex", alignItems:"center", justifyContent:"center", padding:"32px 24px" }}>
          <div style={{ width:"100%", maxWidth:400 }}>

            <div style={{ display:"inline-flex", alignItems:"center", gap:8, fontSize:11.5, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.1em", color:INK_M, marginBottom:22 }}>
              <span style={{ width:6, height:6, borderRadius:"50%", background:PEACH, flexShrink:0 }}/>
              Connexion · Bêta
            </div>

            <h1 style={{ fontSize:"clamp(28px,3.5vw,42px)", fontWeight:600, letterSpacing:"-0.025em", lineHeight:1.1, marginBottom:14, color:INK }}>
              Tes sorties,{" "}
              <em style={{ fontStyle:"italic", fontWeight:400, color:PEACH }}>au bon moment.</em>
            </h1>

            <p style={{ fontSize:15, color:INK_M, lineHeight:1.65, marginBottom:32 }}>
              Suis tes artistes et retrouve toutes leurs sorties organisées dans un calendrier. Gratuit, sans compte.
            </p>

            {messageErreur && (
              <div style={{ background:"rgba(180,60,60,.12)", border:"1px solid rgba(180,60,60,.28)", borderRadius:10, padding:"10px 14px", marginBottom:18 }}>
                <p style={{ color:"#e08a8a", fontSize:13, margin:0 }}>{messageErreur}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => { enterGuestMode(); navigate("/calendar"); }}
              style={{
                width:"100%", padding:"15px 24px", borderRadius:14, border:"none", cursor:"pointer",
                background:INK, color:BG,
                fontSize:15.5, fontWeight:700, letterSpacing:"-0.01em",
                boxShadow:"0 18px 36px -14px rgba(244,237,224,.5)",
              }}
            >
              Commencer sans compte
            </button>
            <p style={{ fontSize:12, color:INK_M, textAlign:"center", marginTop:8, lineHeight:1.5 }}>
              Ajoute tes artistes à la main ou importe une playlist publique.
            </p>

            <div aria-hidden="true" style={{ display:"flex", alignItems:"center", gap:12, margin:"20px 0 16px" }}>
              <span style={{ flex:1, height:1, background:HAIR }} />
              <span style={{ fontSize:11.5, color:INK_F, textTransform:"uppercase", letterSpacing:"0.1em" }}>ou</span>
              <span style={{ flex:1, height:1, background:HAIR }} />
            </div>

            <button disabled={connecting} onClick={gererConnexion} className="login-btn-spotify" style={{
              width:"100%", display:"flex", alignItems:"center", justifyContent:"center", gap:10,
              padding:"12px 24px", borderRadius:14, border:"none", cursor:"pointer",
              background:SPOTIFY_GREEN, color:"#000",
              fontSize:14.5, fontWeight:700, letterSpacing:"-0.01em",
              transition:"background .18s,transform .18s,box-shadow .18s",
            }}>
              <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ flexShrink:0, display:"block" }}/>
              Se connecter avec Spotify
            </button>
            <p style={{ fontSize:12, color:INK_M, textAlign:"center", marginTop:8, lineHeight:1.5 }}>
              Sur invitation pendant la bêta : Spotify limite le nombre de comptes autorisés.
            </p>

            <div style={{ display:"flex", justifyContent:"center", marginTop:14 }}>
              <SpotifyAttribution />
            </div>

            <div style={{ background:SURF, border:`1px solid ${HAIR}`, borderRadius:14, overflow:"hidden", marginTop:28 }}>
              {[
                { text:"Accès en lecture seule", svg:<path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.35C17.25 22.15 21 17.25 21 12V7l-9-5z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none"/> },
                { text:"Aucune donnée sensible stockée", svg:<><rect x="8" y="2" width="8" height="4" rx="1.5" stroke="currentColor" strokeWidth="1.6" fill="none"/><path d="M5 4H4a2 2 0 00-2 2v13a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2h-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none"/></> },
                { text:"Connexion en 8 secondes", svg:<><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" fill="none"/><path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none"/></> },
              ].map(({ text, svg }, i, arr) => (
                <div key={i} style={{ display:"flex", alignItems:"center", gap:12, padding:"12px 16px", borderBottom: i < arr.length-1 ? `1px solid ${HAIR}` : "none" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" style={{ color:PEACH, flexShrink:0 }}>{svg}</svg>
                  <span style={{ fontSize:13, color:INK_S }}>{text}</span>
                </div>
              ))}
            </div>

            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:24, gap:12 }}>
              <a href="/" style={{ fontSize:12.5, color:INK_M, textDecoration:"none", display:"inline-flex", alignItems:"center", gap:5, transition:"color .15s" }}
                onMouseEnter={e=>e.currentTarget.style.color=INK_S}
                onMouseLeave={e=>e.currentTarget.style.color=INK_M}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7.5 2.5L4 6l3.5 3.5"/></svg>
                Retour à l&apos;accueil
              </a>
              <a href="/privacy" style={{ fontSize:12, color:INK_F, textDecoration:"none" }}
                onMouseEnter={e=>e.currentTarget.style.color=INK_M}
                onMouseLeave={e=>e.currentTarget.style.color=INK_F}
              >Confidentialité</a>
            </div>
          </div>
        </main>
      </div>
    </>
  );
};

export default Login;
