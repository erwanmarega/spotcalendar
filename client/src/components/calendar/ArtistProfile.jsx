import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Avatar, Cover } from "./primitives";
import { typeLabel, getDaysLabel, safeSpotifyUrl } from "./helpers";
import { downloadIcs } from "./ics";
import SpotifyAttribution from "../SpotifyAttribution";
import SpotifyListenButton from "../SpotifyListenButton";
import { BG, SURF, SURF2, SURF3, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, PEACH, getGrad } from "./theme";

const FILTERS = [
  { key: "tout", label: "Tout", test: () => true },
  { key: "albums", label: "Albums", test: (r) => r.groupe === "album" || r.groupe === "compilation" },
  { key: "singles", label: "Singles", test: (r) => r.groupe === "single" },
  { key: "feats", label: "Featurings", test: (r) => r.groupe === "appears_on" },
];

const dedupe = (releases) => {
  const seen = new Set();
  return (releases || []).filter((r) => {
    const k = `${r.titre}|${r.date.format("YYYY-MM-DD")}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

const kindLabel = (r) => (r.groupe === "appears_on" ? "Featuring" : typeLabel(r.type));

const isUpcoming = (r, today) => r.date.startOf("day").isAfter(today.startOf("day"));

const STYLES = `
  .artp-card, .artp-btn, .artp-seg { transition: background .15s, border-color .15s; }
  .artp-card:hover { background: ${SURF3} !important; }
  .artp-btn:hover { filter: brightness(1.08); }
  .artp-focus:focus-visible, .artp-card:focus-visible, .artp-btn:focus-visible, .artp-seg:focus-visible { outline: 2px solid ${PEACH}; outline-offset: 2px; }
  @keyframes artpPulse { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: no-preference) { .artp-skel { animation: artpPulse 1.6s ease-in-out infinite; } }
  @media (prefers-reduced-motion: reduce) { .artp-card, .artp-btn, .artp-seg { transition: none; } }
`;

const pillGhost = {
  padding: "9px 18px", background: "transparent", color: INK, borderRadius: 999,
  fontSize: 13, fontWeight: 500, border: `1px solid ${HAIR}`, cursor: "pointer",
  display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit",
};
const chip = (bg, color) => ({
  fontFamily: '"JetBrains Mono",monospace', fontSize: 10.5, color, background: bg,
  padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap", flexShrink: 0,
});

const HighlightCard = ({ label, release, today, isMobile, children }) => (
  <div style={{ display: "flex", gap: 16, padding: 16, background: SURF2, border: `1px solid ${HAIR2}`, borderRadius: 16, alignItems: "center", minWidth: 0 }}>
    <Cover name={release.titre} image={release.image} size={isMobile ? 84 : 112} radius={10} />
    <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
      <span style={{ fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", color: INK_M, fontWeight: 600 }}>{typeLabel(release.type)}</span>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", justifyContent: "space-between", width: "100%" }}>
        <p style={{ fontFamily: '"Fraunces",serif', fontSize: 18, lineHeight: 1.2, color: INK, margin: 0, overflowWrap: "anywhere" }}>{release.titre}</p>
        <span style={chip(label === "Prochaine sortie" ? "rgba(244,237,224,.14)" : SURF3, label === "Prochaine sortie" ? ACCENT : INK_S)}>{getDaysLabel(release.date, today)}</span>
      </div>
      {children}
    </div>
  </div>
);

HighlightCard.propTypes = {
  label: PropTypes.string.isRequired,
  release: PropTypes.object.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  children: PropTypes.node,
};

const ArtistProfile = ({ artist, releases, loading, today, isMobile, onBack, onListen }) => {
  const [filter, setFilter] = useState("tout");

  const all = useMemo(() => dedupe(releases).sort((a, b) => b.date.valueOf() - a.date.valueOf()), [releases]);
  const upcoming = useMemo(() => all.filter((r) => isUpcoming(r, today)).sort((a, b) => a.date.valueOf() - b.date.valueOf())[0], [all, today]);
  const last = useMemo(() => all.find((r) => !isUpcoming(r, today)), [all, today]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, all.filter(f.test).length])), [all]);
  const active = FILTERS.find((f) => f.key === filter) || FILTERS[0];
  const visible = all.filter(active.test);
  const years = useMemo(() => {
    const map = new Map();
    visible.forEach((r) => {
      const y = r.date.year();
      if (!map.has(y)) map.set(y, []);
      map.get(y).push(r);
    });
    return [...map.entries()];
  }, [visible]);

  const image = artist.images?.[0]?.url;
  const spotifyUrl = safeSpotifyUrl(artist.external_urls?.spotify);
  const hasSpotify = spotifyUrl !== "#";
  const genre = artist.genres?.[0];
  const firstYear = all.length ? all[all.length - 1].date.year() : null;
  const meta = [
    genre ? genre.charAt(0).toUpperCase() + genre.slice(1) : null,
    all.length ? `${all.length} sortie${all.length > 1 ? "s" : ""}${firstYear ? ` depuis ${firstYear}` : ""}` : null,
  ].filter(Boolean).join(" · ");

  const addToAgenda = (r) =>
    downloadIcs([{ ...r, artiste: artist.name, albumId: undefined }], `${artist.name}-${r.titre}`);

  const gridStyle = { display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(${isMobile ? 130 : 160}px,1fr))`, gap: 14 };
  const avatarSize = isMobile ? 96 : 140;

  return (
    <div>
      <style>{STYLES}</style>
      <section aria-label="Profil de l'artiste" style={{ position: "relative", borderRadius: 20, overflow: "hidden", background: getGrad(artist.name), isolation: "isolate", minHeight: isMobile ? 220 : 240 }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(12,11,10,.35) 0%,rgba(12,11,10,.8) 100%)", zIndex: -1 }} />
        <div style={{ padding: isMobile ? 16 : 24, display: "flex", flexDirection: "column", gap: isMobile ? 18 : 28 }}>
          <div>
            <button type="button" onClick={onBack} className="artp-btn" style={{ ...pillGhost, background: "rgba(12,11,10,.45)", color: INK, padding: "7px 14px", fontSize: 12.5 }}>← Tes artistes</button>
          </div>
          {loading && !all.length ? (
            <div className="artp-skel" aria-busy="true" style={{ display: "flex", gap: 20, alignItems: "flex-end" }}>
              <div style={{ width: avatarSize, height: avatarSize, borderRadius: "50%", background: SURF3 }} />
              <div style={{ flex: 1 }}>
                <h1 style={{ fontFamily: '"Fraunces",serif', fontWeight: 500, fontSize: isMobile ? 32 : 52, margin: 0, color: INK }}>{artist.name}</h1>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: isMobile ? 16 : 28, alignItems: "flex-end", flexWrap: isMobile ? "wrap" : "nowrap" }}>
              <Avatar name={artist.name} image={image} size={avatarSize} style={{ boxShadow: "0 16px 40px -12px rgba(0,0,0,.7)" }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <h1 style={{ fontFamily: '"Fraunces",serif', fontWeight: 500, fontSize: isMobile ? 32 : 52, lineHeight: 1.05, margin: "0 0 8px", letterSpacing: "-0.02em", color: INK, overflowWrap: "anywhere" }}>{artist.name}</h1>
                {meta && <p style={{ margin: 0, color: "rgba(244,237,224,.7)", fontSize: 14 }}>{meta}</p>}
                <SpotifyAttribution color="rgba(244,237,224,.7)" style={{ marginLeft: -12, marginBottom: -12 }} />
              </div>
              {hasSpotify && (
                <SpotifyListenButton href={spotifyUrl} label="Ouvrir Spotify" className="artp-btn" style={{ padding: "6px 20px 6px 12px", fontSize: 13, width: isMobile ? "100%" : "auto" }} />
              )}
            </div>
          )}
        </div>
      </section>

      {loading ? (
        <div className="artp-skel" aria-busy="true" style={{ marginTop: 28 }}>
          <div style={{ height: 132, background: SURF2, borderRadius: 16, marginBottom: 28 }} />
          <div style={gridStyle}>
            {[...Array(8)].map((_, i) => (
              <div key={i} style={{ background: SURF2, borderRadius: 14, padding: 12 }}>
                <div style={{ aspectRatio: "1/1", background: SURF3, borderRadius: 10, marginBottom: 10 }} />
                <div style={{ height: 10, background: SURF3, borderRadius: 4, width: "70%", marginBottom: 7 }} />
                <div style={{ height: 8, background: SURF3, borderRadius: 4, width: "50%" }} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: isMobile || !last ? "1fr" : "1fr 1fr", gap: 16, marginTop: 24 }}>
            <section aria-labelledby="artp-next" style={{ minWidth: 0 }}>
              <h2 id="artp-next" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 20, margin: "0 0 12px", color: INK }}>Prochaine sortie</h2>
              {upcoming ? (
                <HighlightCard label="Prochaine sortie" release={upcoming} today={today} isMobile={isMobile}>
                  <button type="button" className="artp-btn" onClick={() => addToAgenda(upcoming)} style={pillGhost}>Ajouter à mon agenda</button>
                </HighlightCard>
              ) : (
                <div style={{ padding: 20, background: SURF, border: `1px dashed ${HAIR}`, borderRadius: 16 }}>
                  <p style={{ margin: 0, color: INK_S, fontSize: 14, fontFamily: '"Fraunces",serif', fontStyle: "italic" }}>Pas de sortie annoncée — on te prévient dès qu&apos;il y a du nouveau.</p>
                </div>
              )}
            </section>
            {last && (
              <section aria-labelledby="artp-last" style={{ minWidth: 0 }}>
                <h2 id="artp-last" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 20, margin: "0 0 12px", color: INK }}>Dernière sortie</h2>
                <HighlightCard label="Dernière sortie" release={last} today={today} isMobile={isMobile}>
                  <SpotifyListenButton href={last.lienSpotify} title={last.titre} onClick={() => onListen?.(last.titre)} className="artp-btn" style={{ padding: "6px 18px 6px 10px", fontSize: 13 }} />
                </HighlightCard>
              </section>
            )}
          </div>

          <section aria-labelledby="artp-disco" style={{ marginTop: 36 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
              <h2 id="artp-disco" style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 22, margin: 0, color: INK }}>Discographie</h2>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {FILTERS.map((f) => {
                  const on = f.key === active.key;
                  return (
                    <button key={f.key} type="button" aria-pressed={on} onClick={() => setFilter(f.key)} className="artp-seg"
                      style={{ padding: "6px 12px", borderRadius: 999, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit", background: on ? INK : SURF2, color: on ? BG : INK_S, border: `1px solid ${on ? INK : HAIR}`, fontWeight: on ? 600 : 400 }}>
                      {f.label} <span style={{ opacity: 0.65 }}>{counts[f.key]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visible.length === 0 ? (
              <div style={{ padding: "48px 0", textAlign: "center" }}>
                <p style={{ fontFamily: '"Fraunces",serif', fontStyle: "italic", fontSize: 20, color: INK_S, margin: "0 0 6px" }}>Rien ici…</p>
                <p style={{ color: INK_M, fontSize: 13, margin: 0 }}>{all.length ? "Aucune sortie de ce type pour cet artiste." : "Aucune sortie trouvée pour cet artiste."}</p>
              </div>
            ) : (
              years.map(([year, items]) => (
                <div key={year} style={{ marginTop: 22 }}>
                  <h3 style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 18, color: INK_S, margin: "0 0 12px" }}>{year}</h3>
                  <div style={gridStyle}>
                    {items.map((r) => (
                      <a key={`${r.titre}|${r.date.valueOf()}`} href={r.lienSpotify} target="_blank" rel="noopener noreferrer" onClick={() => onListen?.(r.titre)} className="artp-card"
                        style={{ display: "block", background: SURF2, border: `1px solid ${HAIR2}`, borderRadius: 14, padding: 12, textDecoration: "none", minWidth: 0 }}>
                        <div style={{ marginBottom: 10 }}>
                          <div style={{ width: "100%", aspectRatio: "1/1", borderRadius: r.image ? 8 : 10, overflow: "hidden", position: "relative", background: getGrad(r.titre) }}>
                            {r.image
                              ? <img src={r.image} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                              : <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: '"Fraunces",serif', fontSize: 40, color: "rgba(0,0,0,.45)" }}>{r.titre[0]}</span>}
                          </div>
                        </div>
                        {isUpcoming(r, today) && <span style={{ ...chip("rgba(244,237,224,.14)", ACCENT), display: "inline-block", marginBottom: 6 }}>À venir</span>}
                        <p title={r.titre} style={{ fontSize: 13, fontWeight: 500, color: INK, margin: "0 0 4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</p>
                        <p title={`${kindLabel(r)} · ${r.date.format("D MMM")}`} style={{ fontSize: 11.5, color: INK_M, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{kindLabel(r)} · {r.date.format("D MMM")}</p>
                      </a>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
};

ArtistProfile.propTypes = {
  artist: PropTypes.object.isRequired,
  releases: PropTypes.array,
  loading: PropTypes.bool,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onBack: PropTypes.func.isRequired,
  onListen: PropTypes.func,
};

export default ArtistProfile;
