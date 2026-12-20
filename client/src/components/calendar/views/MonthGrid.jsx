import PropTypes from "prop-types";
import { Cover } from "../primitives";
import { INK, INK_M, INK_F, BG, SURF, SURF2, HAIR, PEACH } from "../theme";

const WEEKDAYS_LONG = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
const WEEKDAYS_SHORT = ["L", "M", "M", "J", "V", "S", "D"];

export const dayKey = (d) => d.format("YYYY-MM-DD");

// Monday-first list of days covering the month, padded to full weeks.
export const buildMonthDays = (month) => {
  const first = month.startOf("month");
  const lead = (first.day() + 6) % 7;
  const total = Math.ceil((lead + month.daysInMonth()) / 7) * 7;
  const start = first.subtract(lead, "day");
  return Array.from({ length: total }, (_, i) => start.add(i, "day"));
};

const gridStyles = `
  .cal-day { transition: box-shadow .15s, background .15s; }
  .cal-day[data-today="true"] { box-shadow: 0 0 0 2px ${PEACH}; }
  .cal-day[aria-pressed="true"] { box-shadow: 0 0 0 2px ${INK}; }
  .cal-day[data-has="true"]:hover { box-shadow: 0 0 0 2px ${INK_M}; }
  .cal-day[aria-pressed="true"][data-today="true"] { box-shadow: 0 0 0 2px ${INK}, 0 0 0 4px ${PEACH}; }
  .cal-mday[data-today="true"] .cal-num { box-shadow: inset 0 0 0 2px ${PEACH}; }
  .cal-mday[aria-pressed="true"] .cal-num { background: ${INK}; color: ${BG}; box-shadow: none; font-weight: 600; }
  @keyframes cal-pulse { 0%,100% { opacity: .5 } 50% { opacity: 1 } }
  .cal-skel { animation: cal-pulse 1.4s ease-in-out infinite; }
`;

export const GridSkeleton = ({ isMobile }) => (
  <div aria-busy="true" aria-label="Chargement du calendrier" style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: isMobile ? 4 : 8 }}>
    <style>{gridStyles}</style>
    {Array.from({ length: 35 }, (_, i) => (
      <div key={i} className="cal-skel" style={{ aspectRatio: isMobile ? "auto" : "1 / 1", height: isMobile ? 44 : "auto", background: SURF2, borderRadius: 12, animationDelay: `${(i % 7) * 60}ms` }} />
    ))}
  </div>
);

GridSkeleton.propTypes = { isMobile: PropTypes.bool };

const MonthGrid = ({ month, today, selectedDay, byDay, isMobile, onSelect }) => {
  const days = buildMonthDays(month);

  const onKeyDown = (e, d) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!delta) return;
    const next = d.add(delta, "day");
    if (!next.isSame(month, "month")) return;
    e.preventDefault();
    onSelect(next);
    setTimeout(() => document.getElementById(`cal-day-${dayKey(next)}`)?.focus(), 0);
  };

  return (
    <div role="group" aria-label={`Calendrier de ${month.format("MMMM YYYY")}`}>
      <style>{gridStyles}</style>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: isMobile ? 4 : 8, marginBottom: 8 }}>
        {(isMobile ? WEEKDAYS_SHORT : WEEKDAYS_LONG).map((w, i) => (
          <div key={i} aria-hidden="true" style={{ textAlign: "center", fontSize: 12.5, color: INK_M }}>{w}</div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: isMobile ? 4 : 8 }}>
        {days.map((d) => {
          const key = dayKey(d);
          if (!d.isSame(month, "month")) {
            return (
              <div key={key} aria-hidden="true" style={isMobile
                ? { minHeight: 44, display: "grid", placeItems: "center", color: INK_F, fontSize: 14 }
                : { aspectRatio: "1 / 1", borderRadius: 12, border: `1px solid ${SURF2}`, padding: "8px 10px", color: INK_F, fontSize: 14 }}>
                {d.date()}
              </div>
            );
          }
          const items = byDay[key] || [];
          const n = items.length;
          const selected = d.isSame(selectedDay, "day");
          const label = `${d.format("dddd D MMMM")}, ${n === 0 ? "aucune sortie" : `${n} sortie${n > 1 ? "s" : ""}`}`;
          const common = {
            id: `cal-day-${key}`,
            type: "button",
            "aria-label": label,
            "aria-pressed": selected,
            "data-today": d.isSame(today, "day"),
            "data-has": n > 0,
            tabIndex: selected ? 0 : -1,
            onClick: () => onSelect(d),
            onKeyDown: (e) => onKeyDown(e, d),
          };
          if (isMobile) {
            return (
              <button key={key} {...common} className="cal-mday cal-focus" style={{ minHeight: 44, background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, color: INK }}>
                <span className="cal-num" style={{ width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 14 }}>{d.date()}</span>
                <span style={{ height: 8, display: "block" }}>
                  {n > 0 && <Cover name={items[0].artiste} image={items[0].image} size={8} radius={4} />}
                </span>
              </button>
            );
          }
          return (
            <button key={key} {...common} className="cal-day cal-focus" style={{ position: "relative", aspectRatio: "1 / 1", borderRadius: 12, border: `1px solid ${n ? "transparent" : HAIR}`, background: n ? SURF2 : "transparent", padding: "8px 10px 10px", cursor: "pointer", overflow: "hidden", color: n ? INK : INK_M, textAlign: "left", display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4, minHeight: 20 }}>
                <span style={{ fontSize: 14, fontWeight: n ? 600 : 400 }}>{d.date()}</span>
                {n > 1 && (
                  <span className="cal-chip" style={{ background: SURF, color: INK, fontFamily: '"JetBrains Mono",monospace', fontSize: 11, padding: "2px 7px", borderRadius: 999 }}>+{n - 1}</span>
                )}
              </span>
              {n > 0 && <Cover name={items[0].artiste} image={items[0].image} size={48} radius={4} />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

MonthGrid.propTypes = {
  month: PropTypes.object.isRequired,
  today: PropTypes.object.isRequired,
  selectedDay: PropTypes.object.isRequired,
  byDay: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
};

export default MonthGrid;
