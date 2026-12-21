import PropTypes from "prop-types";
import { SURF2, HAIR2, INK, INK_S, INK_M, BG, ACCENT } from "./theme";

const Icon = ({ children }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink:0 }}>
    {children}
  </svg>
);

Icon.propTypes = { children: PropTypes.node };

const ICONS = {
  home: <Icon><path d="M5 20V12M10 20V6M15 20V10M20 20V15"/></Icon>,
  calendar: <Icon><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></Icon>,
  discover: <Icon><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></Icon>,
  artists: <Icon><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.5a3 3 0 0 1 0 6M18 14c1.8.7 3 2.5 3 5"/></Icon>,
};

export const TABS = [
  { id:"home",     label:"Pour toi",    icon:ICONS.home },
  { id:"calendar", label:"Calendrier",  icon:ICONS.calendar },
  { id:"discover", label:"Découvertes", icon:ICONS.discover },
  { id:"artists",  label:"Artistes",    icon:ICONS.artists },
];

export const SideNav = ({ ongletActif, setOngletActif }) => (
  <nav aria-label="Navigation principale" className="hidden md:flex flex-col shrink-0 gap-0.5 px-3 pb-3">
    {TABS.map(({ id, label, icon }) => {
      const actif = ongletActif === id;
      return (
        <button
          key={id}
          type="button"
          onClick={() => setOngletActif(id)}
          aria-current={actif ? "page" : undefined}
          style={{
            display:"flex", alignItems:"center", gap:12, width:"100%", padding:"8px 12px", borderRadius:10,
            border:"none", cursor:"pointer", fontSize:14, fontWeight:500, textAlign:"left", transition:"background .15s",
            background: actif ? INK : "transparent",
            color: actif ? BG : INK_S,
          }}
          onMouseEnter={e => { if (!actif) e.currentTarget.style.background = SURF2; }}
          onMouseLeave={e => { if (!actif) e.currentTarget.style.background = "transparent"; }}
        >
          {icon}
          <span>{label}</span>
        </button>
      );
    })}
  </nav>
);

SideNav.propTypes = {
  ongletActif: PropTypes.string.isRequired,
  setOngletActif: PropTypes.func.isRequired,
};

export const BottomNav = ({ ongletActif, setOngletActif }) => (
  <nav
    aria-label="Navigation principale"
    className="md:hidden shrink-0 border-t flex [&_svg]:w-[22px] [&_svg]:h-[22px]"
    style={{ background:"rgba(12,11,10,.95)", backdropFilter:"blur(12px)", borderColor:HAIR2, paddingBottom:"env(safe-area-inset-bottom)" }}
  >
    {TABS.map(({ id, label, icon }) => {
      const actif = ongletActif === id;
      return (
        <button
          key={id}
          type="button"
          onClick={() => setOngletActif(id)}
          aria-current={actif ? "page" : undefined}
          style={{ flex:1, minHeight:60, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:3, padding:"8px 0", color:actif?ACCENT:INK_M, background:"none", border:"none", cursor:"pointer", fontSize:"clamp(11px, 3.4vw, 13px)", fontWeight:actif?600:400 }}
        >
          {icon}
          <span>{label}</span>
        </button>
      );
    })}
  </nav>
);

BottomNav.propTypes = {
  ongletActif: PropTypes.string.isRequired,
  setOngletActif: PropTypes.func.isRequired,
};
