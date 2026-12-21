import PropTypes from "prop-types";
import { useRef } from "react";
import SpotifyAttribution from "../SpotifyAttribution";
import { RELEASES } from "./data";
import { useInView, useScrollProgress } from "./hooks";
import { AuthCtas, AppInitial, Wordmark } from "./shared";
import "./FinalCta.css";

// Scattered start positions (viewport units) and rotations, one per cover.
const SCATTER = [
  { x: -40, y: -26, r: -22 },
  { x: 36, y: -30, r: 18 },
  { x: -30, y: 24, r: 25 },
  { x: 42, y: 10, r: -14 },
  { x: -42, y: -2, r: 12 },
  { x: 24, y: 28, r: -25 },
  { x: -14, y: -30, r: 20 },
  { x: 14, y: 22, r: -18 },
];

const FinalCta = ({ isLoggedIn, onGuest, onSpotify, onDemo, onPrivacy }) => {
  const sectionRef = useRef(null);
  const revealRef = useInView();
  useScrollProgress(sectionRef, { mode: "view" });

  return (
    <section ref={sectionRef} className="fc" aria-labelledby="final-title">
      <div className="fc__main sc-container">
        <div className="fc__converge" aria-hidden="true">
          <div className="fc__stage">
            <div className="fc__vinyl">
              <div className="fc__disc">
                <span className="fc__label">
                  <AppInitial size={28} />
                </span>
              </div>
            </div>
            {RELEASES.map((r, i) => (
              <img
                key={r.id}
                className="fc__cover"
                src={r.cover}
                width={640}
                height={640}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                style={{
                  "--i": i,
                  "--x": `${SCATTER[i].x}vw`,
                  "--y": `${SCATTER[i].y}vh`,
                  "--r": SCATTER[i].r,
                }}
              />
            ))}
          </div>
        </div>

        <div ref={revealRef} className="fc__copy sc-reveal">
          <h2 id="final-title" className="fc__title">
            Ne rate plus <span className="sc-serif">aucune sortie</span>
          </h2>
          <p className="fc__sub">
            Gratuit pendant la beta · Aucune carte requise
          </p>
          <AuthCtas
            align="center"
            isLoggedIn={isLoggedIn}
            onGuest={onGuest}
            onSpotify={onSpotify}
            onDemo={onDemo}
          />
        </div>
      </div>

      <footer className="fc__footer sc-container">
        <div className="fc__footer-left">
          <Wordmark size={20} />
          <span>© 2026</span>
        </div>
        <div className="fc__footer-right">
          <button type="button" onClick={onPrivacy}>
            Politique de confidentialité
          </button>
          <a href="mailto:maregaerwan@gmail.com">Contact</a>
          <span>Made with ♡ in Paris</span>
          <SpotifyAttribution />
        </div>
      </footer>
    </section>
  );
};

FinalCta.propTypes = {
  isLoggedIn: PropTypes.bool,
  onGuest: PropTypes.func,
  onSpotify: PropTypes.func,
  onDemo: PropTypes.func,
  onPrivacy: PropTypes.func,
};

export default FinalCta;
