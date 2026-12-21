import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion, useScrollProgress } from "./hooks";
import { GENRES, RELEASES, SHOWCASE_MONTH } from "./data";
import "./CalendarShowcase.css";
import PropTypes from "prop-types";

const STEP_COUNT = 5;

const Icon = ({ children }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const STEPS = [
  {
    label: "Mois",
    title: "Mois",
    desc: "Toutes les sorties à venir, d'un coup d'œil.",
    release: RELEASES[0],
    icon: (
      <Icon>
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
      </Icon>
    ),
  },
  {
    label: "Semaine",
    title: "Semaine",
    desc: "Du lundi au dimanche, rien ne t'échappe.",
    release: RELEASES[3],
    icon: (
      <Icon>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M9.3 4v16M14.7 4v16" />
      </Icon>
    ),
  },
  {
    label: "Agenda",
    title: "Agenda",
    desc: "Une liste claire, jour par jour.",
    release: RELEASES[4],
    icon: (
      <Icon>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <circle cx="4.5" cy="6" r=".8" />
        <circle cx="4.5" cy="12" r=".8" />
        <circle cx="4.5" cy="18" r=".8" />
      </Icon>
    ),
  },
  {
    label: "Genres",
    title: "Genres",
    desc: "Rap, afrobeat, jazz : garde seulement ce qui te parle.",
    release: RELEASES[1],
    icon: (
      <Icon>
        <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.3 7.3a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.3-7.3a1 1 0 0 1-.3-.7Z" />
        <circle cx="8" cy="8" r="1.2" />
      </Icon>
    ),
  },
  {
    label: "Historique",
    title: "Historique",
    desc: "Retrouve ce qui est sorti, trié comme tu veux.",
    release: RELEASES[6],
    icon: (
      <Icon>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </Icon>
    ),
  },
];

const WEEK_DAYS = [
  { name: "Lun", day: 14 },
  { name: "Mar", day: 15 },
  { name: "Mer", day: 16 },
  { name: "Jeu", day: 17 },
  { name: "Ven", day: 18 },
  { name: "Sam", day: 19 },
  { name: "Dim", day: 20 },
];
const PAST_DATES = ["4 déc.", "27 nov.", "20 nov.", "13 nov.", "6 nov."];
const GENRE_BARS = [
  { label: "french rap", w: 92 },
  { label: "afrobeat", w: 74 },
  { label: "jazz", w: 58 },
  { label: "r&b", w: 41 },
  { label: "electronic", w: 27 },
];
const ACTIVE_GENRES = ["french rap", "afrobeat", "jazz"];

const Cover = ({ release, size, className = "" }) => (
  <img
    className={`cs-cover ${className}`}
    src={release.cover}
    alt=""
    width={size}
    height={size}
    loading="lazy"
    decoding="async"
    style={{ width: size, height: size }}
  />
);

const MonthStep = () => {
  const { firstWeekday, days, today } = SHOWCASE_MONTH;
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  return (
    <div className="cs-month">
      {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
        <span key={i} className="cs-month__head">
          {d}
        </span>
      ))}
      {cells.map((d, i) => {
        if (d === null) return <span key={`e${i}`} />;
        const rel = RELEASES.filter((r) => r.day === d);
        return (
          <div
            key={d}
            className={`cs-month__cell${d === today ? " is-today" : ""}`}
          >
            <span className="cs-month__num">{d}</span>
            {rel.length > 0 && (
              <span className="cs-month__covers">
                {rel.slice(0, 2).map((r) => (
                  <Cover key={r.id} release={r} size={22} />
                ))}
              </span>
            )}
            {d === today && rel.length > 0 && (
              <span className="cs-month__badge">{rel.length}</span>
            )}
          </div>
        );
      })}
    </div>
  );
};

const WeekStep = () => (
  <div className="cs-week">
    {WEEK_DAYS.map(({ name, day }) => (
      <div key={day} className="cs-week__col">
        <div className="cs-week__head">
          {name} <b>{day}</b>
        </div>
        {RELEASES.filter((r) => r.day === day).map((r) => (
          <div key={r.id} className="cs-week__card">
            <Cover release={r} size={64} className="cs-week__cover" />
            <span className="cs-week__artist">{r.artist}</span>
            <span className="cs-mono-tag">{r.type}</span>
          </div>
        ))}
      </div>
    ))}
  </div>
);

const AgendaStep = () => {
  const groups = [];
  RELEASES.forEach((r) => {
    const g = groups.find((x) => x.when === r.when);
    if (g) g.items.push(r);
    else groups.push({ when: r.when, items: [r] });
  });
  return (
    <div className="cs-agenda">
      {groups.slice(0, 5).map((g) => (
        <div key={g.when}>
          <div className="cs-agenda__date">{g.when}</div>
          {g.items.map((r) => (
            <div key={r.id} className="cs-row">
              <Cover release={r} size={40} />
              <span className="cs-row__text">
                <span className="cs-row__title">{r.title}</span>
                <span className="cs-row__sub">
                  {r.artist} · {r.type}
                </span>
              </span>
              <span className="cs-badge">{r.genre}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

const GenresStep = () => (
  <div className="cs-genres">
    <div className="cs-pills">
      {GENRES.map((g) => (
        <span
          key={g}
          className={`cs-pill${ACTIVE_GENRES.includes(g) ? " is-on" : ""}`}
        >
          {g}
        </span>
      ))}
    </div>
    <div className="cs-bars">
      <div className="cs-bars__title">Tes genres</div>
      {GENRE_BARS.map((b, i) => (
        <div key={b.label} className="cs-bar">
          <span className="cs-bar__label">{b.label}</span>
          <span className="cs-bar__track">
            <span
              className={`cs-bar__fill ${i % 2 ? "is-accent-d" : "is-peach"}`}
              style={{ width: `${b.w}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  </div>
);

const HistoryStep = () => (
  <div className="cs-history">
    <div className="cs-history__sort">
      <span className="cs-badge">Plus récent ↓</span>
    </div>
    {[...RELEASES]
      .reverse()
      .slice(0, 5)
      .map((r, i) => (
        <div key={r.id} className="cs-row">
          <Cover release={r} size={40} />
          <span className="cs-row__text">
            <span className="cs-row__title">{r.title}</span>
            <span className="cs-row__sub">
              {r.artist} · {r.type}
            </span>
          </span>
          <span className="cs-badge cs-badge--muted">
            Sorti · {PAST_DATES[i]}
          </span>
        </div>
      ))}
  </div>
);

const STEP_VIEWS = [MonthStep, WeekStep, AgendaStep, GenresStep, HistoryStep];

const CalendarShowcase = () => {
  const runwayRef = useRef(null);
  const [step, setStep] = useState(0);
  const reduced = useReducedMotion();
  // Click mode is reserved for reduced motion; mobile uses the same scroll-driven runway as desktop.
  const clickMode = reduced;
  const clickRef = useRef(clickMode);
  clickRef.current = clickMode;

  useScrollProgress(runwayRef, {
    onProgress: (p) => {
      if (clickRef.current) return;
      const idx = Math.min(STEP_COUNT - 1, Math.floor(p * STEP_COUNT));
      setStep((prev) => (prev === idx ? prev : idx));
    },
  });

  // Leaving click mode: resync with the actual scroll position on the next frame.
  useEffect(() => {
    if (clickMode) return undefined;
    const el = runwayRef.current;
    const id = requestAnimationFrame(() => {
      const p = Number.parseFloat(el?.style.getPropertyValue("--p")) || 0;
      setStep(Math.min(STEP_COUNT - 1, Math.floor(p * STEP_COUNT)));
    });
    return () => cancelAnimationFrame(id);
  }, [clickMode]);

  const goTo = useCallback(
    (i) => {
      if (clickMode) {
        setStep(i);
        return;
      }
      const el = runwayRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const target =
        top + ((i + 0.5) / STEP_COUNT) * (el.offsetHeight - window.innerHeight);
      window.scrollTo({ top: target, behavior: reduced ? "auto" : "smooth" });
    },
    [clickMode, reduced]
  );

  const current = STEPS[step];

  return (
    <section aria-labelledby="showcase-title" className="cs">
      <div
        ref={runwayRef}
        className={`sc-runway cs-runway${clickMode ? " is-click" : ""}`}
      >
        <div className="sc-stage cs-stage">
          <div className="cs-bg" aria-hidden="true">
            {STEPS.map((s, i) => (
              <img
                key={s.label}
                className={`cs-bg__img${i === step ? " is-active" : ""}`}
                src={s.release.coverBlur}
                alt=""
                width={64}
                height={64}
                loading="lazy"
                decoding="async"
              />
            ))}
            <div className="cs-bg__vignette" />
            <div className="sc-grain" />
          </div>

          <div className="sc-container cs-inner">
            <div className="cs-left">
              <p className="sc-eyebrow">02 — Plan</p>
              <h2 id="showcase-title" className="cs-title">
                Un calendrier{" "}
                <span className="sc-serif">rien que pour ton oreille</span>
              </h2>

              <div className="cs-controls">
                <div
                  className="cs-rail"
                  role="group"
                  aria-label="Vues du calendrier"
                >
                  {STEPS.map((s, i) => (
                    <button
                      key={s.label}
                      type="button"
                      className={`cs-rail__btn${
                        i === step ? " is-active" : ""
                      }`}
                      style={{ "--i": i }}
                      aria-label={s.title}
                      aria-current={i === step ? "step" : undefined}
                      onClick={() => goTo(i)}
                    >
                      <span className="cs-rail__ring" aria-hidden="true" />
                      {s.icon}
                      <span className="cs-rail__label">{s.label}</span>
                    </button>
                  ))}
                </div>
                <div className="cs-text" aria-live="polite">
                  {STEPS.map((s, i) => (
                    <div
                      key={s.label}
                      className={`cs-text__item${
                        i === step ? " is-active" : ""
                      }`}
                      aria-hidden={i === step ? undefined : "true"}
                    >
                      <h3>{s.title}</h3>
                      <p>{s.desc}</p>
                    </div>
                  ))}
                  <div className="cs-text__sizer" aria-hidden="true">
                    <h3>{current.title}</h3>
                    <p>{current.desc}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="cs-panel" aria-hidden="true">
              <div className="cs-panel__bar">
                <div className="cs-seg">
                  {["Mois", "Semaine", "Agenda"].map((l, i) => (
                    <span
                      key={l}
                      className={`cs-seg__item${
                        i === step ? " is-active" : ""
                      }`}
                    >
                      {l}
                    </span>
                  ))}
                </div>
                <span className="cs-panel__month sc-serif">
                  Décembre<span className="cs-panel__year"> 2026</span>
                </span>
              </div>
              <div className="cs-panel__body">
                {STEP_VIEWS.map((View, i) => (
                  <div
                    key={STEPS[i].label}
                    className={`cs-step${i === step ? " is-active" : ""}`}
                  >
                    <View />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

Icon.propTypes = { children: PropTypes.node };
Cover.propTypes = {
  release: PropTypes.shape({ cover: PropTypes.string.isRequired }).isRequired,
  size: PropTypes.number,
  className: PropTypes.string,
};

export default CalendarShowcase;
