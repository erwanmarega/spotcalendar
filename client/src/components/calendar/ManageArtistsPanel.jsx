import { useState, useEffect, useRef, useId } from "react";
import PropTypes from "prop-types";
import SpotifyAttribution from "../SpotifyAttribution";
import { Avatar } from "./primitives";
import { searchArtists, importLastfm, importPlaylist } from "../../api";
import { mergeArtists, removeArtist, GUEST_ARTISTS_MAX } from "./guestArtists";
import { SURF, SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, ACCENT_INK } from "./theme";

const sectionTitle = { fontSize: 10.5, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: INK_M, margin: "0 0 10px" };
const inputStyle = { flex: 1, minWidth: 0, background: SURF2, border: `1px solid ${HAIR}`, borderRadius: 10, color: INK, fontFamily: "inherit", fontSize: 13.5, padding: "9px 12px", outline: "none" };
const primaryBtn = { background: ACCENT, color: ACCENT_INK, fontWeight: 700, fontSize: 12.5, padding: "8px 16px", borderRadius: 999, border: "none", cursor: "pointer", flexShrink: 0 };
const ghostBtn = { background: "transparent", color: INK_S, fontWeight: 600, fontSize: 12, padding: "6px 12px", borderRadius: 999, border: `1px solid ${HAIR}`, cursor: "pointer", flexShrink: 0 };

const HELP = {
  search: "Tape le nom d'un artiste (2 lettres minimum), puis clique sur « Ajouter ». Ses nouvelles sorties apparaîtront dans ton calendrier.",
  lastfm: "Ton nom d'utilisateur Last.fm, celui de l'adresse last.fm/user/ton-pseudo. On importe tes 50 artistes les plus écoutés sur les 12 derniers mois. Astuce : relie Spotify à Last.fm dans tes réglages Last.fm pour que ton écoute y soit enregistrée.",
  playlist: "Le lien d'une playlist Spotify publique : dans Spotify, « Partager » puis « Copier le lien » (open.spotify.com/playlist/…). On ajoute les artistes de ses 500 premiers titres, 200 artistes max. Les playlists privées ou générées par Spotify (Daily Mix, Discover Weekly…) ne fonctionnent pas.",
};

const labelRow = { display: "flex", alignItems: "center", gap: 6, margin: sectionTitle.margin };

// "?" button showing a tooltip on hover, keyboard focus, or tap (mobile).
const HelpTip = ({ label, text }) => {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  return (
    <span style={{ position: "relative", display: "inline-flex" }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button" aria-label={`Aide : ${label}`} aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        style={{ width: 16, height: 16, borderRadius: "50%", border: `1px solid ${HAIR}`, background: "transparent", color: INK_M, fontSize: 10, fontWeight: 700, lineHeight: 1, padding: 0, cursor: "help", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
      >?</button>
      {open && (
        <span
          id={tipId} role="tooltip"
          style={{ position: "absolute", top: "calc(100% + 8px)", left: -8, zIndex: 5, width: 260, maxWidth: "70vw", background: SURF3, border: `1px solid ${HAIR}`, borderRadius: 10, padding: "10px 12px", fontSize: 12.5, lineHeight: 1.5, fontWeight: 400, letterSpacing: 0, textTransform: "none", color: INK_S, boxShadow: "0 12px 28px -10px rgba(0,0,0,.6)" }}
        >{text}</span>
      )}
    </span>
  );
};

HelpTip.propTypes = {
  label: PropTypes.string.isRequired,
  text: PropTypes.string.isRequired,
};

const ImportForm = ({ label, help, placeholder, buttonLabel, onSubmit, onResult }) => {
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const inputId = useId();

  const submit = async (e) => {
    e.preventDefault();
    const v = value.trim();
    if (!v || loading) return;
    setLoading(true); setFeedback(null);
    try {
      const data = await onSubmit(v);
      const { added, skipped } = onResult(data.artists || []);
      const unmatched = data.unmatched?.length || 0;
      const parts = [`${added} artiste${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""}`];
      if (unmatched) parts.push(`${unmatched} non trouvé${unmatched > 1 ? "s" : ""}`);
      if (skipped && added === 0 && !unmatched) parts.push("déjà dans ta liste ou limite atteinte");
      setFeedback({ ok: true, text: parts.join(" · ") });
    } catch (err) {
      setFeedback({ ok: false, text: err.message || "Import impossible." });
    } finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit}>
      <div style={labelRow}>
        <label htmlFor={inputId} style={{ ...sectionTitle, margin: 0 }}>{label}</label>
        {help && <HelpTip label={label} text={help} />}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input id={inputId} type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} style={inputStyle} />
        <button type="submit" disabled={loading || !value.trim()} style={{ ...primaryBtn, opacity: loading || !value.trim() ? 0.5 : 1 }}>
          {loading ? "Import…" : buttonLabel}
        </button>
      </div>
      {feedback && (
        <p role={feedback.ok ? "status" : "alert"} style={{ fontSize: 12.5, margin: "8px 0 0", color: feedback.ok ? INK_S : "#e08a8a" }}>{feedback.text}</p>
      )}
    </form>
  );
};

ImportForm.propTypes = {
  label: PropTypes.string.isRequired,
  help: PropTypes.string,
  placeholder: PropTypes.string.isRequired,
  buttonLabel: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onResult: PropTypes.func.isRequired,
};

const ManageArtistsPanel = ({ open, onClose, artists, onChange, isMobile = false }) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const inputRef = useRef(null);
  const requestRef = useRef(0);
  const artistsRef = useRef(artists);
  artistsRef.current = artists;
  const titleId = useId();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const q = query.trim();
    const reqId = ++requestRef.current;
    if (q.length < 2) {
      setResults([]); setSearching(false); setSearchError(null);
      return undefined;
    }
    setSearching(true); setSearchError(null);
    const t = setTimeout(async () => {
      try {
        const data = await searchArtists(q);
        if (reqId !== requestRef.current) return;
        setResults(data.artists || []);
      } catch (err) {
        if (reqId !== requestRef.current) return;
        setResults([]); setSearchError(err.message || "Recherche impossible.");
      } finally {
        if (reqId === requestRef.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  if (!open) return null;

  const ids = new Set(artists.map((a) => a.id));
  const full = artists.length >= GUEST_ARTISTS_MAX;

  const merge = (incoming) => {
    const { list, added, skipped } = mergeArtists(artistsRef.current, incoming);
    if (added > 0) { artistsRef.current = list; onChange(list); }
    return { added, skipped };
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 0 : 24 }}
    >
      <div
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: SURF, border: isMobile ? "none" : `1px solid ${HAIR2}`, borderRadius: isMobile ? 0 : 16,
          width: "100%", maxWidth: isMobile ? "none" : 560, height: isMobile ? "100%" : "auto", maxHeight: isMobile ? "100%" : "88vh",
          display: "flex", flexDirection: "column", color: INK, fontFamily: '"DM Sans", system-ui, sans-serif',
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 22px 12px" }}>
          <h2 id={titleId} style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 22, margin: 0 }}>Mes artistes</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ ...ghostBtn, border: "none", fontSize: 18, lineHeight: 1, padding: "4px 10px" }}>×</button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "0 22px 12px", display: "flex", flexDirection: "column", gap: 24, scrollbarWidth: "thin", scrollbarColor: `${HAIR} transparent` }}>
          <section>
            <div style={labelRow}>
              <label htmlFor={`${titleId}-search`} style={{ ...sectionTitle, margin: 0 }}>Rechercher un artiste</label>
              <HelpTip label="Rechercher un artiste" text={HELP.search} />
            </div>
            <input
              id={`${titleId}-search`} ref={inputRef} type="text" value={query}
              onChange={(e) => setQuery(e.target.value)} placeholder="Nom de l'artiste…"
              style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
            />
            {searching && <p style={{ fontSize: 12.5, color: INK_M, margin: "8px 0 0" }}>Recherche…</p>}
            {searchError && <p role="alert" style={{ fontSize: 12.5, color: "#e08a8a", margin: "8px 0 0" }}>{searchError}</p>}
            {!searching && !searchError && query.trim().length >= 2 && results.length === 0 && (
              <p style={{ fontSize: 12.5, color: INK_M, margin: "8px 0 0" }}>Aucun résultat.</p>
            )}
            {results.length > 0 && (
              <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                {results.map((a) => {
                  const added = ids.has(a.id);
                  return (
                    <li key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 8px", borderRadius: 10, background: SURF2 }}>
                      <Avatar name={a.name} image={a.images?.[0]?.url} size={36} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <b style={{ display: "block", fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</b>
                        <span style={{ display: "block", fontSize: 11.5, color: INK_M }}>{a.genres?.[0] || "Artiste"}</span>
                      </div>
                      {added ? (
                        <span style={{ fontSize: 12, color: INK_M, padding: "6px 12px" }}>Ajouté</span>
                      ) : (
                        <button type="button" onClick={() => merge([a])} disabled={full} aria-label={`Ajouter ${a.name}`} style={{ ...ghostBtn, opacity: full ? 0.5 : 1 }}>Ajouter</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <ImportForm
              label="Importer depuis Last.fm" help={HELP.lastfm} placeholder="Ton pseudo Last.fm" buttonLabel="Importer"
              onSubmit={importLastfm} onResult={merge}
            />
          </section>

          <section>
            <ImportForm
              label="Importer une playlist publique" help={HELP.playlist} placeholder="Lien de la playlist Spotify" buttonLabel="Importer"
              onSubmit={importPlaylist} onResult={merge}
            />
          </section>

          <section>
            <h3 style={{ ...sectionTitle, display: "flex", justifyContent: "space-between" }}>
              <span>Ma liste</span>
              <span style={{ background: SURF3, color: INK_S, padding: "2px 8px", borderRadius: 999, letterSpacing: 0 }}>{artists.length} / {GUEST_ARTISTS_MAX}</span>
            </h3>
            {full && <p style={{ fontSize: 12.5, color: INK_S, margin: "0 0 8px" }}>Tu as atteint la limite de {GUEST_ARTISTS_MAX} artistes. Retire-en pour en ajouter d&apos;autres.</p>}
            {artists.length === 0 ? (
              <p style={{ fontSize: 13, color: INK_M, margin: 0 }}>Ta liste est vide. Ajoute des artistes pour voir leurs sorties.</p>
            ) : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                {artists.map((a) => (
                  <li key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 8px", borderRadius: 10 }}>
                    <Avatar name={a.name} image={a.images?.[0]?.url} size={32} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</span>
                    <button type="button" onClick={() => onChange(removeArtist(artistsRef.current, a.id))} aria-label={`Retirer ${a.name}`} style={ghostBtn}>Retirer</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div style={{ display: "flex", justifyContent: "center", borderTop: `1px solid ${HAIR2}`, padding: "4px 0" }}>
          <SpotifyAttribution color={INK_M} />
        </div>
      </div>
    </div>
  );
};

ManageArtistsPanel.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  artists: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired,
  isMobile: PropTypes.bool,
};

export default ManageArtistsPanel;
