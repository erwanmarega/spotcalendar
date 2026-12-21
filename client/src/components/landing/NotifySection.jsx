import { useRef } from "react";
import { useScrollProgress, useInView } from "./hooks";
import { RELEASES } from "./data";
import { AppInitial } from "./shared";
import "./NotifySection.css";

const NOTIFS = RELEASES.slice(0, 4);
const RECAP = RELEASES.slice(4, 7);

const NotifySection = () => {
  const ref = useRef(null);
  useScrollProgress(ref, { mode: "view" });
  const recapRef = useInView();

  return (
    <section ref={ref} aria-labelledby="notify-title" className="sc-notify">
      <div className="sc-container sc-notify__grid">
        <div className="sc-notify__copy">
          <p className="sc-eyebrow">03 — Ping</p>
          <h2 id="notify-title" className="sc-notify__title">
            Le jour J, <span className="sc-serif">une notification douce</span>
          </h2>
          <p className="sc-notify__text">
            Et chaque lundi matin, un récap des sorties de la semaine dans ta
            boîte mail. Tu peux le couper quand tu veux.
          </p>
        </div>

        <div className="sc-notify__visual">
          <div className="sc-notify__stack" aria-hidden="true">
            {NOTIFS.map((r, i) => (
              <div
                key={r.id}
                className="sc-notify__card"
                style={{
                  "--i": i,
                  "--has-next": i < NOTIFS.length - 1 ? 1 : 0,
                }}
              >
                <div className="sc-notify__head">
                  <AppInitial size={18} />
                  <span className="sc-notify__app">Sillon</span>
                  <span className="sc-notify__now">· maintenant</span>
                </div>
                <div className="sc-notify__body">
                  <img
                    src={r.cover}
                    alt=""
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                  />
                  <div>
                    <p className="sc-notify__msg">
                      <b>{r.artist}</b> vient de sortir « {r.title} »
                    </p>
                    <p className="sc-notify__sub">
                      {r.type} · Écouter sur Spotify
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div
            ref={recapRef}
            className="sc-reveal sc-notify__recap"
            aria-hidden="true"
          >
            <div className="sc-notify__recap-head">
              <div>
                <p className="sc-notify__recap-title">Récap hebdomadaire</p>
                <p className="sc-notify__recap-sub">Chaque lundi matin</p>
              </div>
              <span className="sc-notify__toggle">
                <span />
              </span>
            </div>
            <ul className="sc-notify__rows">
              {RECAP.map((r) => (
                <li key={r.id}>
                  <img
                    src={r.cover}
                    alt=""
                    width={32}
                    height={32}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="sc-notify__row-text">
                    <span className="sc-notify__row-title">{r.title}</span>
                    <span className="sc-notify__row-artist">{r.artist}</span>
                  </span>
                  <span className="sc-notify__when">{r.when}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};

export default NotifySection;
