import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { checkTokens } from "../api";
import { isGuestMode, enterGuestMode } from "../components/calendar/guestArtists";
import "../components/landing/landing.css";
import { Wordmark } from "../components/landing/shared";
import HeroSection from "../components/landing/HeroSection";
import SyncSection from "../components/landing/SyncSection";
import CalendarShowcase from "../components/landing/CalendarShowcase";
import NotifySection from "../components/landing/NotifySection";
import FinalCta from "../components/landing/FinalCta";

const Landing = () => {
  const navigate = useNavigate();
  // A returning guest already has a calendar: treat it like a session for the CTAs.
  const [isLoggedIn, setIsLoggedIn] = useState(isGuestMode);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    checkTokens()
      .then((data) => {
        if (data.access_token_exists && data.expires_at && Date.now() < parseInt(data.expires_at)) {
          setIsLoggedIn(true);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleSpotify = () => navigate(isLoggedIn ? "/calendar" : "/login");
  const handleDemo = () => navigate("/calendar");
  const handleGuest = () => { enterGuestMode(); navigate("/calendar"); };
  const ctaProps = { isLoggedIn, onGuest: handleGuest, onSpotify: handleSpotify, onDemo: handleDemo };

  return (
    <div className="sc-landing">

      <header
        className="fixed top-0 inset-x-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300"
        style={{
          height: "var(--header-h)",
          background: scrolled ? "rgba(12,11,10,.72)" : "transparent",
          backdropFilter: scrolled ? "blur(14px) saturate(140%)" : "none",
          WebkitBackdropFilter: scrolled ? "blur(14px) saturate(140%)" : "none",
          borderBottom: `1px solid ${scrolled ? "var(--hair2)" : "transparent"}`,
        }}
      >
        <div className="sc-container h-full flex items-center justify-between">
          <button type="button" onClick={() => window.scrollTo({ top: 0 })} aria-label="Sillon, retour en haut">
            <Wordmark />
          </button>
          <nav aria-label="Navigation principale" className="flex items-center gap-7 text-[14.5px] text-[var(--ink-s)]">
            <a href="#fonctionnalites" className="hover:text-[var(--ink)] transition-colors max-[760px]:hidden">
              Fonctionnalités
            </a>
            <button
              type="button"
              onClick={handleSpotify}
              className="px-4 py-2 rounded-full border border-[var(--hair)] bg-[var(--surf)] text-[var(--ink)] font-medium hover:bg-[var(--surf2)] transition-colors"
            >
              {isLoggedIn ? "Mon calendrier" : "Se connecter"}
            </button>
          </nav>
        </div>
      </header>

      <main>
        <HeroSection {...ctaProps} />
        <SyncSection />
        <CalendarShowcase />
        <NotifySection />
        <FinalCta {...ctaProps} onPrivacy={() => navigate("/privacy")} />
      </main>
    </div>
  );
};

export default Landing;
