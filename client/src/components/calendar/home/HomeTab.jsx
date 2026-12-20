import PropTypes from "prop-types";
import HeroRelease from "./HeroRelease";
import JustReleasedRow from "./JustReleasedRow";
import UpcomingList from "./UpcomingList";
import { getFocusRelease, getJustReleased, groupUpcoming, countThisWeek, isNewSince, getDaysLabel } from "../helpers";
import { INK, INK_M, INK_S, SURF3, PEACH, ACCENT } from "../theme";

const Skeleton = ({ isMobile }) => (
  <div aria-busy="true" aria-label="Chargement des sorties" style={{ display: "flex", flexDirection: "column", gap: 28 }}>
    <div>
      <div style={{ height: 30, width: "55%", background: SURF3, borderRadius: 6, marginBottom: 10 }} />
      <div style={{ height: 12, width: "35%", background: SURF3, borderRadius: 4 }} />
    </div>
    <div style={{ height: isMobile ? 260 : 240, background: SURF3, borderRadius: 20 }} />
    <div style={{ display: "flex", gap: 14, overflow: "hidden" }}>
      {[...Array(4)].map((_, i) => <div key={i} style={{ width: isMobile ? 140 : 180, height: isMobile ? 140 : 180, flexShrink: 0, background: SURF3, borderRadius: 12 }} />)}
    </div>
  </div>
);
Skeleton.propTypes = { isMobile: PropTypes.bool };

const HomeTab = ({ releases, topArtists, today, lastVisit, loading, isMobile, userName, onOpenCalendar, onListen }) => {
  if (loading) return <Skeleton isMobile={isMobile} />;

  const all = releases || [];
  if (all.length === 0) {
    return (
      <div style={{ padding: "48px 0", textAlign: "center" }}>
        <h1 style={{ fontFamily: '"Fraunces",serif', fontStyle: "italic", fontWeight: 400, fontSize: 26, color: INK_S, margin: "0 0 8px" }}>Rien à l&apos;horizon pour l&apos;instant…</h1>
        <p style={{ fontSize: 13.5, color: INK_M, margin: 0 }}>Dès qu&apos;un artiste que tu suis sortira quelque chose, tu le verras ici.</p>
      </div>
    );
  }

  const n = countThisWeek(all, today);
  const todayCount = all.filter((r) => r.date.startOf("day").isSame(today.startOf("day"), "day")).length;
  const newCount = all.filter((r) => isNewSince(r, lastVisit, today)).length;
  const focus = getFocusRelease(all, today, topArtists || []);
  const justReleased = getJustReleased(all, today).filter((r) => r.albumId !== focus?.release.albumId);
  const nextRelease = groupUpcoming(all, today)[0]?.items[0];

  const parts = [];
  if (todayCount > 0) parts.push(`dont ${todayCount} aujourd'hui`);
  if (newCount > 0) parts.push(`${newCount} nouveauté${newCount > 1 ? "s" : ""} depuis ta dernière visite`);
  let subline = parts.join(" · ");
  if (n === 0 && nextRelease) {
    subline = `Prochaine sortie : ${nextRelease.titre} — ${nextRelease.artiste} (${getDaysLabel(nextRelease.date, today)})`;
  }

  const h1Style = { fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: isMobile ? 28 : 38, lineHeight: 1.1, letterSpacing: "-0.02em", margin: 0, color: INK };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 28 : 40 }}>
      <header>
        {n > 0 ? (
          <h1 style={h1Style}>
            {userName ? <span style={{ display: "block", fontSize: 14, fontFamily: "inherit", color: INK_M, letterSpacing: 0, marginBottom: 6 }}>{userName}</span> : null}
            {n} sortie{n > 1 ? "s" : ""}{" "}
            <em style={{ color: PEACH, fontStyle: "italic" }}>cette semaine</em>
          </h1>
        ) : (
          <h1 style={h1Style}>Semaine <em style={{ color: PEACH }}>calme</em></h1>
        )}
        {subline && <p style={{ margin: "10px 0 0", fontSize: 14, color: INK_S }}>{subline}</p>}
      </header>

      {focus && <HeroRelease release={focus.release} status={focus.status} today={today} isMobile={isMobile} onListen={onListen} />}
      <JustReleasedRow releases={justReleased} today={today} lastVisit={lastVisit} isMobile={isMobile} onListen={onListen} />
      <UpcomingList releases={all} today={today} isMobile={isMobile} onListen={onListen} />

      <div>
        <button type="button" onClick={onOpenCalendar}
          style={{ background: "none", border: "none", padding: "6px 0", color: INK_M, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}
          onMouseEnter={(e) => { e.currentTarget.style.color = ACCENT; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = INK_M; }}>
          Voir le calendrier complet →
        </button>
      </div>
    </div>
  );
};

HomeTab.propTypes = {
  releases: PropTypes.array,
  topArtists: PropTypes.array,
  today: PropTypes.object.isRequired,
  lastVisit: PropTypes.object,
  loading: PropTypes.bool,
  isMobile: PropTypes.bool,
  userName: PropTypes.string,
  onOpenCalendar: PropTypes.func,
  onListen: PropTypes.func,
};

export default HomeTab;
