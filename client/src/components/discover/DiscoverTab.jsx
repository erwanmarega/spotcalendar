import { useState, useEffect, useMemo } from "react";
import PropTypes from "prop-types";
import dayjs from "dayjs";
import { getSmartReleases, getMissedReleases } from "../../api";
import { INK, INK_M, INK_S, PEACH, SPOTIFY_GREEN } from "../calendar/theme";
import { safeSpotifyUrl } from "../calendar/helpers";
import { buildDemoReleases, buildDemoMissed } from "./fixtures";
import { DiscoverStyles, InlineError } from "./shared";
import MissedRow from "./MissedRow";
import LoopList from "./LoopList";
import NewReleasesGrid from "./NewReleasesGrid";

const withParsed = (list) => (list || []).map((r) => ({ ...r, lienSpotify: safeSpotifyUrl(r.lienSpotify), parsed: dayjs(r.date) }));
const day = (d, today) => d.startOf("day").diff(today.startOf("day"), "day");

const DiscoverTab = ({ isDemo = false, isGuest = false, onConnectSpotify, today, isMobile = false, onListen }) => {
  const [smart, setSmart] = useState([]);
  const [missed, setMissed] = useState([]);
  const [loadingSmart, setLoadingSmart] = useState(!isDemo && !isGuest);
  const [loadingMissed, setLoadingMissed] = useState(!isDemo && !isGuest);
  const [errSmart, setErrSmart] = useState(false);
  const [errMissed, setErrMissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (isGuest) return undefined;
    if (isDemo) {
      const t = dayjs();
      setSmart(buildDemoReleases(t));
      setMissed(buildDemoMissed(t));
      setLoadingSmart(false);
      setLoadingMissed(false);
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
      fetch(`${API_BASE_URL}/api/demo-data`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled || !data.artists) return;
          const map = Object.fromEntries(data.artists.filter((a) => a.image).map((a) => [a.name, a.image]));
          const enrich = (prev) => prev.map((r) => ({ ...r, image: map[r.artiste] || r.image }));
          setSmart(enrich);
          setMissed(enrich);
        })
        .catch(() => {});
      return () => { cancelled = true; };
    }
    setLoadingSmart(true); setLoadingMissed(true); setErrSmart(false); setErrMissed(false);
    getSmartReleases()
      .then((d) => { if (!cancelled) setSmart(d || []); })
      .catch(() => { if (!cancelled) setErrSmart(true); })
      .finally(() => { if (!cancelled) setLoadingSmart(false); });
    getMissedReleases()
      .then((d) => { if (!cancelled) setMissed(d || []); })
      .catch(() => { if (!cancelled) setErrMissed(true); })
      .finally(() => { if (!cancelled) setLoadingMissed(false); });
    return () => { cancelled = true; };
  }, [isDemo, isGuest]);

  const missedList = useMemo(
    () => withParsed(missed).sort((a, b) => b.parsed.valueOf() - a.parsed.valueOf()).slice(0, 8),
    [missed],
  );
  const parsedSmart = useMemo(() => withParsed(smart), [smart]);
  const loop = useMemo(
    () => parsedSmart.filter((r) => r.source === "top").sort((a, b) => a.parsed.valueOf() - b.parsed.valueOf()),
    [parsedSmart],
  );
  const followed = useMemo(() => parsedSmart.filter((r) => r.source === "followed" || r.source === "both"), [parsedSmart]);
  const upcoming = useMemo(
    () => followed.filter((r) => day(r.parsed, today) > 0).sort((a, b) => a.parsed.valueOf() - b.parsed.valueOf()),
    [followed, today],
  );
  const released = useMemo(
    () => followed.filter((r) => day(r.parsed, today) <= 0).sort((a, b) => b.parsed.valueOf() - a.parsed.valueOf()),
    [followed, today],
  );

  const loading = loadingSmart || loadingMissed;
  const allEmpty = !loading && !errSmart && !errMissed && missedList.length + loop.length + followed.length === 0;

  if (isGuest) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 28 : 36 }}>
        <header>
          <h1 style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: isMobile ? 30 : 40, margin: "0 0 6px", letterSpacing: "-0.02em", color: INK }}>
            Découvertes <em style={{ color: PEACH }}>pour toi</em>
          </h1>
        </header>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "70px 0", gap: 14, textAlign: "center" }}>
          <p style={{ fontFamily: '"Fraunces",serif', fontSize: 22, color: INK_S, fontStyle: "italic", margin: 0 }}>Les découvertes ont besoin de tes écoutes</p>
          <p style={{ color: INK_M, fontSize: 13, margin: 0, maxWidth: 400 }}>
            Ces recommandations s&apos;appuient sur ton historique d&apos;écoute Spotify. Connecte ton compte pour les débloquer.
          </p>
          <button
            onClick={onConnectSpotify}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, background: SPOTIFY_GREEN, color: "#000", fontWeight: 700, fontSize: 13.5, padding: "10px 22px", borderRadius: 999, border: "none", cursor: "pointer" }}
          >
            <img src="/brand/spotify-icon-black.svg" width={21} height={20} alt="" style={{ display: "block" }} />
            Se connecter avec Spotify
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 28 : 36 }}>
      <DiscoverStyles />
      <header>
        <h1 style={{ fontFamily: '"Fraunces",serif', fontWeight: 400, fontSize: isMobile ? 30 : 40, margin: "0 0 6px", letterSpacing: "-0.02em", color: INK }}>
          Découvertes <em style={{ color: PEACH }}>pour toi</em>
        </h1>
        <p style={{ color: INK_M, fontSize: 14, margin: 0 }}>Ce que tu risques de manquer, et ce que tes écoutes te recommandent.</p>
      </header>

      {allEmpty ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "70px 0", gap: 10, textAlign: "center" }}>
          <p style={{ fontFamily: '"Fraunces",serif', fontSize: 22, color: INK_S, fontStyle: "italic", margin: 0 }}>Rien à découvrir pour le moment…</p>
          <p style={{ color: INK_M, fontSize: 13, margin: 0, maxWidth: 380 }}>
            Les suggestions viennent des artistes que tu suis et de ce que tu écoutes. Reviens après quelques écoutes.
          </p>
        </div>
      ) : (
        <>
          <MissedRow releases={missedList} loading={loadingMissed} error={errMissed} today={today} isMobile={isMobile} onListen={onListen} />
          {errSmart ? (
            <InlineError>Impossible de charger les recommandations pour le moment.</InlineError>
          ) : (
            <>
              <LoopList releases={loop} loading={loadingSmart} today={today} onListen={onListen} />
              <NewReleasesGrid upcoming={upcoming} released={released} loading={loadingSmart} today={today} onListen={onListen} />
            </>
          )}
        </>
      )}
    </div>
  );
};

DiscoverTab.propTypes = {
  isDemo: PropTypes.bool,
  isGuest: PropTypes.bool,
  onConnectSpotify: PropTypes.func,
  today: PropTypes.object.isRequired,
  isMobile: PropTypes.bool,
  onListen: PropTypes.func,
};

export default DiscoverTab;
