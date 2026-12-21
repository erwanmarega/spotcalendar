import PropTypes from "prop-types";
import { Cover } from "./primitives";
import SpotifyListenButton from "../SpotifyListenButton";
import { getDaysLabel, typeLabel } from "./helpers";
import { downloadIcs } from "./ics";
import { INK, INK_M, INK_S, INK_F, SURF, SURF3, HAIR, HAIR2, ACCENT, PEACH } from "./theme";

export const CAL_STYLES = `
  .cal-focus:focus-visible { outline: 2px solid ${PEACH}; outline-offset: 2px; }
  .cal-listen { transition: transform .15s, background .15s; }
  .cal-listen:hover { background: #fff; transform: translateY(-1px); }
  .cal-spotify { transition: transform .15s, background .15s; }
  .cal-spotify:hover { background: #3be477 !important; transform: translateY(-1px); }
  .cal-ghost { transition: background .15s, border-color .15s, color .15s; }
  .cal-ghost:hover { background: ${SURF3}; color: ${INK}; border-color: ${INK_F}; }
  .cal-link:hover { color: ${INK}; }
  @media (prefers-reduced-motion: reduce) {
    .cal-listen, .cal-spotify, .cal-ghost, .cal-day, .cal-chip { transition: none !important; transform: none !important; }
    .cal-skel { animation: none !important; }
  }
`;

const CalendarPlusIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="3" width="12" height="11" rx="2.5" />
    <path d="M5 1.5v3M11 1.5v3M8 7v4M6 9h4" />
  </svg>
);

const dayDiff = (date, today) => date.startOf("day").diff(today.startOf("day"), "day");

export const ReleaseRow = ({ release: r, today, isMobile, onListen }) => {
  const diff = dayDiff(r.date, today);
  const released = diff <= 0;
  return (
    <div style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "14px 0" }}>
      {released ? (
        <a href={r.lienSpotify} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
          <Cover name={r.artiste} image={r.image} size={isMobile ? 56 : 64} radius={10} />
        </a>
      ) : (
        <Cover name={r.artiste} image={r.image} size={isMobile ? 56 : 64} radius={10} />
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div title={r.titre} style={{ fontSize: 15, fontWeight: 500, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {released ? <a href={r.lienSpotify} target="_blank" rel="noopener noreferrer" className="cal-link cal-focus" style={{ color: "inherit", textDecoration: "none" }}>{r.titre}</a> : r.titre}
        </div>
        <div title={r.artiste} style={{ fontSize: 13, color: INK_S, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.artiste}</div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
          <span style={{ fontSize: 11, color: INK_S, background: SURF3, padding: "3px 9px", borderRadius: 999 }}>{typeLabel(r.type)}</span>
          {released ? (
            <SpotifyListenButton
              className="cal-spotify cal-focus"
              compact={isMobile}
              href={r.lienSpotify}
              title={r.titre}
              onClick={() => onListen?.(r.titre)}
              style={isMobile ? { width: 44, height: 44 } : { fontSize: 12, padding: "3px 14px 3px 8px" }}
            />
          ) : (
            <span style={{ fontSize: 11.5, padding: "4px 9px", borderRadius: 8, background: diff <= 1 ? "rgba(244,237,224,.14)" : SURF3, color: diff <= 1 ? ACCENT : INK_S }}>
              {getDaysLabel(r.date, today)}
            </span>
          )}
          <button
            type="button"
            className="cal-ghost cal-focus"
            aria-label={`Ajouter ${r.titre} à mon agenda`}
            title="Ajouter à mon agenda"
            onClick={() => downloadIcs([r], `${r.artiste}-${r.titre}`)}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "transparent", color: INK_S, border: `1px solid ${HAIR}`, borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: "pointer", padding: isMobile ? 0 : "5px 12px", width: isMobile ? 44 : "auto", height: isMobile ? 44 : "auto", justifyContent: "center" }}
          >
            <CalendarPlusIcon />
            {!isMobile && "Ajouter à mon agenda"}
          </button>
        </div>
      </div>
    </div>
  );
};

ReleaseRow.propTypes = {
  release: PropTypes.object.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const DayPanel = ({ day, releases, today, isMobile, month, monthReleases, onListen }) => {
  const n = releases.length;
  return (
    <aside
      aria-label="Sorties du jour sélectionné"
      style={{
        background: SURF, border: `1px solid ${HAIR}`, borderRadius: 20, padding: isMobile ? "18px 4px 8px" : 24,
        ...(isMobile ? { background: "transparent", border: "none" } : { position: "sticky", top: 16, alignSelf: "flex-start" }),
      }}
    >
      <h2 style={{ fontWeight: 400, fontSize: isMobile ? 22 : 30, lineHeight: 1.1, margin: 0, color: INK, letterSpacing: "-0.02em" }}>
        {capitalize(day.format("dddd D MMMM"))}
      </h2>
      <p style={{ fontSize: 13.5, color: INK_M, margin: "6px 0 0" }} aria-live="polite">
        {n === 0 ? "Aucune sortie ce jour-là" : `${n} sortie${n > 1 ? "s" : ""}`}
      </p>
      <div style={{ borderTop: `1px solid ${HAIR2}`, marginTop: 16 }}>
        {n === 0 ? (
          <p style={{ fontSize: 13.5, color: INK_M, margin: "16px 0 0", lineHeight: 1.5 }}>
            Choisis un jour avec une pochette pour voir les sorties de tes artistes.
          </p>
        ) : (
          releases.map((r, i) => (
            <div key={r.albumId} style={{ borderTop: i ? `1px solid ${HAIR2}` : "none" }}>
              <ReleaseRow release={r} today={today} isMobile={isMobile} onListen={onListen} />
            </div>
          ))
        )}
      </div>
      {monthReleases.length > 0 && (
        <button
          type="button"
          className="cal-link cal-focus"
          onClick={() => downloadIcs(monthReleases, `sillon-${month.format("YYYY-MM")}`, { calName: `Sillon — ${capitalize(month.format("MMMM YYYY"))}` })}
          style={{ background: "none", border: "none", color: PEACH, fontSize: 13, cursor: "pointer", minHeight: isMobile ? 44 : undefined, padding: "8px 0 0", marginTop: 8 }}
        >
          Exporter le mois (.ics)
        </button>
      )}
    </aside>
  );
};

DayPanel.propTypes = {
  day: PropTypes.object.isRequired,
  releases: PropTypes.array.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  month: PropTypes.object.isRequired,
  monthReleases: PropTypes.array.isRequired,
  onListen: PropTypes.func,
};

export default DayPanel;
