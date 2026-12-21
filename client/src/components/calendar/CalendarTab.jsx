import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import DayPanel, { CAL_STYLES } from "./DayPanel";
import { dayKey } from "./helpers";
import MonthGrid, { GridSkeleton } from "./views/MonthGrid";
import ListView from "./views/ListView";
import { BG, SURF2, HAIR, INK, INK_S, INK_M, PEACH } from "./theme";

const TYPE_FILTERS = [["tous", "Tout"], ["album", "Albums"], ["single", "Singles"]];
const VIEWS = [["mois", "Mois"], ["liste", "Liste"]];

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const groupByDay = (list) => {
  const map = {};
  list.forEach((r) => { (map[dayKey(r.date)] ||= []).push(r); });
  return map;
};

const pickDefaultDay = (month, byDay, today) => {
  const inToday = month.isSame(today, "month");
  const start = inToday ? today.startOf("day") : month.startOf("month");
  for (let d = start; d.isSame(month, "month"); d = d.add(1, "day")) {
    if (byDay[dayKey(d)]?.length) return d;
  }
  return inToday ? today.startOf("day") : month.startOf("month");
};

const Chevron = ({ dir }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === "left" ? "m8.5 3.5-3.5 3.5 3.5 3.5" : "m5.5 3.5 3.5 3.5-3.5 3.5"} />
  </svg>
);
Chevron.propTypes = { dir: PropTypes.string.isRequired };

const pill = (active) => ({
  padding: "6px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer",
  border: `1px solid ${active ? INK : HAIR}`, background: active ? INK : "transparent", color: active ? BG : INK_S,
});

const CalendarTab = ({ releases, today, isMobile, loading, onListen }) => {
  const [month, setMonth] = useState(today.startOf("month"));
  const [view, setView] = useState("mois");
  const [typeFilter, setTypeFilter] = useState("tous");
  const [selectedDay, setSelectedDay] = useState(null);

  const filtered = useMemo(
    () => (releases || []).filter((r) => typeFilter === "tous" || r.type === typeFilter),
    [releases, typeFilter],
  );
  const byDay = useMemo(() => groupByDay(filtered), [filtered]);
  const monthReleases = useMemo(() => filtered.filter((r) => r.date.isSame(month, "month")), [filtered, month]);

  const effectiveDay = selectedDay && selectedDay.isSame(month, "month") ? selectedDay : pickDefaultDay(month, byDay, today);
  const dayReleases = byDay[dayKey(effectiveDay)] || [];

  const goMonth = (m) => { setMonth(m.startOf("month")); setSelectedDay(null); };
  const goToday = () => goMonth(today);

  const nav = (dir, label) => (
    <button type="button" className="cal-ghost cal-focus" aria-label={label} onClick={() => goMonth(month.add(dir === "left" ? -1 : 1, "month"))}
      style={{ width: isMobile ? 44 : 36, height: isMobile ? 44 : 36, borderRadius: "50%", border: `1px solid ${HAIR}`, background: SURF2, display: "grid", placeItems: "center", color: INK_S, cursor: "pointer" }}>
      <Chevron dir={dir} />
    </button>
  );

  const monthWord = capitalize(month.format("MMMM"));
  const showSkeleton = loading && (!releases || releases.length === 0);

  return (
    <section aria-label="Calendrier des sorties">
      <style>{CAL_STYLES}</style>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "space-between", gap: 16, marginBottom: 22 }}>
        <div>
          <h1 style={{ fontWeight: 400, fontSize: isMobile ? 30 : 44, lineHeight: 1.05, margin: "0 0 14px", letterSpacing: "-0.02em", color: INK }}>
            <em style={{ color: PEACH }}>{monthWord}</em> {month.format("YYYY")}
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {nav("left", "Mois précédent")}
            {nav("right", "Mois suivant")}
            <button type="button" className="cal-ghost cal-focus" onClick={goToday} style={{ minHeight: isMobile ? 44 : undefined, padding: "8px 16px", borderRadius: 999, border: `1px solid ${HAIR}`, background: "transparent", color: INK_S, fontSize: 13, cursor: "pointer" }}>
              Aujourd&apos;hui
            </button>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: isMobile ? "stretch" : "flex-end", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "inline-flex", background: SURF2, border: `1px solid ${HAIR}`, borderRadius: 999, padding: 4, gap: 2 }}>
            {VIEWS.map(([id, label]) => (
              <button key={id} type="button" className="cal-focus" aria-pressed={view === id} onClick={() => setView(id)}
                style={{ flex: isMobile ? 1 : undefined, minHeight: isMobile ? 44 : undefined, padding: "6px 16px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer", border: "none", background: view === id ? INK : "transparent", color: view === id ? BG : INK_M }}>
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {TYPE_FILTERS.map(([id, label]) => (
              <button key={id} type="button" className="cal-focus" aria-pressed={typeFilter === id} onClick={() => setTypeFilter(id)} style={{ ...pill(typeFilter === id), ...(isMobile && { flex: 1, minHeight: 44, padding: "6px" }) }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showSkeleton ? (
        <GridSkeleton isMobile={isMobile} />
      ) : view === "liste" ? (
        <ListView releases={monthReleases} today={today} isMobile={isMobile} onListen={onListen} onNextMonth={() => goMonth(month.add(1, "month"))} />
      ) : (
        <div style={{ display: isMobile ? "block" : "grid", gridTemplateColumns: "minmax(0, 65fr) minmax(0, 35fr)", gap: 24, alignItems: "start" }}>
          <MonthGrid month={month} today={today} selectedDay={effectiveDay} byDay={byDay} isMobile={isMobile} onSelect={setSelectedDay} />
          <DayPanel day={effectiveDay} releases={dayReleases} today={today} isMobile={isMobile} month={month} monthReleases={monthReleases} onListen={onListen} />
        </div>
      )}
    </section>
  );
};

CalendarTab.propTypes = {
  releases: PropTypes.array.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  loading: PropTypes.bool,
  onListen: PropTypes.func,
};

export default CalendarTab;
