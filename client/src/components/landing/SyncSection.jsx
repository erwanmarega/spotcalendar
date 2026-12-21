import { useRef } from "react";
import { useScrollProgress } from "./hooks";
import { RELEASES } from "./data";
import { Chip } from "./shared";
import "./SyncSection.css";

// Per-cover constants: x/y = left/top in % of the stage, w = max size, r = rotation, depth = parallax range.
const LAYOUT = [
  { x: "4%", y: "8%", w: "200px", r: "-5deg", depth: "24vh" },
  { x: "79%", y: "10%", w: "170px", r: "6deg", depth: "-20vh" },
  { x: "5%", y: "60%", w: "240px", r: "4deg", depth: "-28vh" },
  { x: "77%", y: "58%", w: "210px", r: "-6deg", depth: "30vh" },
  { x: "17%", y: "33%", w: "130px", r: "7deg", depth: "18vh" },
  { x: "75%", y: "34%", w: "140px", r: "-4deg", depth: "-16vh" },
  { x: "22%", y: "80%", w: "150px", r: "-3deg", depth: "12vh" },
  { x: "70%", y: "80%", w: "160px", r: "5deg", depth: "-12vh" },
];

const SyncSection = () => {
  const ref = useRef(null);
  useScrollProgress(ref, { mode: "runway" });

  return (
    <section
      id="fonctionnalites"
      aria-labelledby="sync-title"
      style={{ scrollMarginTop: "var(--header-h)" }}
    >
      <div ref={ref} className="sc-runway sc-sync">
        <div className="sc-stage sc-sync__stage">
          <div className="sc-sync__covers" aria-hidden="true">
            {RELEASES.map((r, i) => {
              const l = LAYOUT[i];
              return (
                <img
                  key={r.id}
                  className="sc-sync__cover"
                  src={r.cover}
                  alt=""
                  width={640}
                  height={640}
                  loading="lazy"
                  decoding="async"
                  style={{
                    "--i": i,
                    "--x": l.x,
                    "--y": l.y,
                    "--w": l.w,
                    "--r": l.r,
                    "--depth": l.depth,
                  }}
                />
              );
            })}
          </div>

          <div className="sc-sync__center">
            <p className="sc-eyebrow">01 — Sync</p>
            <h2 id="sync-title" className="sc-sync__title">
              Tes artistes,{" "}
              <span className="sc-serif">retrouvés tout seuls</span>
            </h2>
            <div className="sc-sync__card">
              <p className="sc-sync__line1">
                Ajoute tes artistes ou importe une playlist.
              </p>
              <p className="sc-sync__flow">
                On suit{" "}
                <span className="sc-sync__tok" style={{ "--k": 0 }}>
                  <Chip variant="at">@Nocturne 75</Chip>
                </span>{" "}
                <span className="sc-sync__tok" style={{ "--k": 1 }}>
                  <Chip variant="at">@Velours</Chip>
                </span>{" "}
                <span className="sc-sync__tok" style={{ "--k": 2 }}>
                  <Chip variant="at">@Ayo Lumen</Chip>
                </span>{" "}
                et{" "}
                <span className="sc-sync__tok" style={{ "--k": 3 }}>
                  <Chip variant="plus">+33 artistes</Chip>
                </span>
                <span className="sc-sync__caret" aria-hidden="true" />
              </p>
            </div>
            <p className="sc-sync__hint">
              Recherche-les un par un ou colle le lien d&apos;une playlist
              Spotify publique. Tu gardes la main pour en ajouter ou en retirer.
            </p>
          </div>

          <div className="sc-grain" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};

export default SyncSection;
