import { useCallback, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { useMediaQuery, useScrollProgress } from "./hooks";
import { HERO_IMAGE, RELEASES } from "./data";
import { AuthCtas, Chip } from "./shared";
import "./HeroSection.css";

const [FEATURED, ...REST] = RELEASES;
const WEEK = REST.slice(0, 3);

const HeroSection = ({ isLoggedIn, onGuest, onSpotify, onDemo }) => {
  const runwayRef = useRef(null);
  const copyRef = useRef(null);
  // Once the copy has faded out, take it out of hit-testing and the tab order so invisible CTAs can't be clicked.
  const onProgress = useCallback((p) => {
    const el = copyRef.current;
    if (!el) return;
    const hidden = p > 0.38;
    if (el.inert !== hidden) el.inert = hidden;
    el.classList.toggle("is-past", hidden);
  }, []);
  const mobile = useMediaQuery("(max-width: 760px)");
  useScrollProgress(runwayRef, {
    onProgress,
    disabled: mobile,
    reducedValue: 0,
  });

  // The image card must start just below the CTAs whatever the viewport/font size: measure the copy block
  // and expose its bottom edge as --card-top (px) on the stage.
  const stageRef = useRef(null);
  useEffect(() => {
    const stage = stageRef.current;
    const copy = copyRef.current;
    if (!stage || !copy) return undefined;
    const update = () => {
      const top = copy.offsetTop + copy.offsetHeight + 32;
      const max = stage.clientHeight - 120; // always keep a visible slice of the card
      stage.style.setProperty("--card-top", `${Math.min(top, max)}px`);
    };
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(copy);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  return (
    <section aria-labelledby="hero-title" className="hero">
      <div ref={runwayRef} className="sc-runway hero__runway">
        <div ref={stageRef} className="sc-stage hero__stage">
          <div ref={copyRef} className="hero__copy">
            <p className="sc-eyebrow hero__eyebrow">
              <span className="hero__dot" aria-hidden="true" />
              Beta · Gratuit pendant la beta
            </p>
            <h1 id="hero-title" className="hero__title">
              Chaque <Chip variant="plus">+single</Chip> de{" "}
              <Chip variant="at">@tes artistes</Chip>,
              <br />
              <span className="sc-serif">dans ton calendrier</span>
            </h1>
            <p className="hero__sub">
              Ajoute tes artistes ou importe une playlist Spotify : Sillon te
              prévient dès qu&apos;un album, un single ou un EP sort. Sans
              compte, plus aucune sortie manquée.
            </p>
            <AuthCtas
              align="center"
              isLoggedIn={isLoggedIn}
              onGuest={onGuest}
              onSpotify={onSpotify}
              onDemo={onDemo}
            />
          </div>

          <div className="hero__media">
            <img
              className="hero__img"
              src={HERO_IMAGE.src}
              srcSet={HERO_IMAGE.srcSet}
              sizes="100vw"
              width={HERO_IMAGE.width}
              height={HERO_IMAGE.height}
              alt={HERO_IMAGE.alt}
              {...{ fetchpriority: "high" }}
              decoding="async"
            />
            <div className="hero__shade" aria-hidden="true" />
            <div className="sc-grain" aria-hidden="true" />
          </div>

          <div className="hero__mock" aria-hidden="true">
            <div className="hero__app">
              <div className="hero__feat">
                <span className="hero__mono hero__feat-eyebrow">
                  <i className="hero__peach-dot" />
                  Sortie aujourd&apos;hui · Vendredi 11
                </span>
                <img
                  src={FEATURED.cover}
                  width={112}
                  height={112}
                  alt=""
                  className="hero__cover-lg"
                />
                <div className="hero__feat-title">{FEATURED.title}</div>
                <div className="hero__feat-meta">
                  {FEATURED.artist} · {FEATURED.type}
                </div>
                <div className="hero__pill">
                  <img
                    src="/brand/spotify-icon-black.svg"
                    width={21}
                    height={20}
                    alt=""
                  />
                  Écouter sur Spotify
                </div>
              </div>
              <div className="hero__week">
                <div className="hero__week-head">
                  <b>Cette semaine</b>
                  <span className="sc-serif">· 3 sorties</span>
                </div>
                {WEEK.map((r) => (
                  <div className="hero__row" key={r.id}>
                    <img
                      src={r.cover}
                      width={44}
                      height={44}
                      alt=""
                      className="hero__cover-sm"
                    />
                    <div className="hero__row-text">
                      <div className="hero__row-title">{r.title}</div>
                      <div className="hero__row-meta">
                        {r.artist} · {r.type}
                      </div>
                    </div>
                    <span
                      className={`hero__badge hero__mono ${
                        r.when === "Aujourd'hui"
                          ? "hero__badge--today"
                          : "hero__badge--soon"
                      }`}
                    >
                      {r.when}
                    </span>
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

HeroSection.propTypes = {
  isLoggedIn: PropTypes.bool,
  onGuest: PropTypes.func.isRequired,
  onSpotify: PropTypes.func.isRequired,
  onDemo: PropTypes.func.isRequired,
};

export default HeroSection;
