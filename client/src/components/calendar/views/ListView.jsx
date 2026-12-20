import PropTypes from "prop-types";
import { ReleaseRow } from "../DayPanel";
import { INK, INK_M, BG, HAIR2, PEACH } from "../theme";

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const ListView = ({ releases, today, isMobile, onListen, onNextMonth }) => {
  if (releases.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "56px 16px" }}>
        <p style={{ fontFamily: '"Fraunces",serif', fontSize: 20, color: INK, margin: "0 0 6px" }}>Rien de prévu ce mois-ci</p>
        <p style={{ fontSize: 13.5, color: INK_M, margin: "0 0 18px" }}>Aucune sortie de tes artistes sur cette période.</p>
        <button type="button" className="cal-listen cal-focus" onClick={onNextMonth} style={{ background: INK, color: BG, border: "none", borderRadius: 999, padding: "9px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          Voir le mois suivant
        </button>
      </div>
    );
  }
  const sorted = [...releases].sort((a, b) => a.date.valueOf() - b.date.valueOf());
  const groups = [];
  sorted.forEach((r) => {
    const key = r.date.format("YYYY-MM-DD");
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(r);
    else groups.push({ key, date: r.date, items: [r] });
  });
  return (
    <div>
      {groups.map((g) => {
        const isToday = g.date.isSame(today, "day");
        const past = g.date.isBefore(today, "day");
        return (
          <section key={g.key} aria-label={g.date.format("dddd D MMMM")} style={{ display: isMobile ? "block" : "grid", gridTemplateColumns: "170px 1fr", gap: 8, padding: "14px 0", borderTop: `1px solid ${HAIR2}`, opacity: past ? 0.55 : 1 }}>
            <h3 style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: 17, color: isToday ? PEACH : INK, margin: isMobile ? "0 0 4px" : "14px 0 0" }}>
              {capitalize(g.date.format("dddd D MMMM"))}
              {isToday && <span style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11, marginLeft: 8, color: PEACH }}>Aujourd&apos;hui</span>}
            </h3>
            <div>
              {g.items.map((r) => (
                <ReleaseRow key={r.albumId} release={r} today={today} isMobile={isMobile} onListen={onListen} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};

ListView.propTypes = {
  releases: PropTypes.array.isRequired,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
  onNextMonth: PropTypes.func.isRequired,
};

export default ListView;
