import { useState, useEffect } from "react";
import PropTypes from "prop-types";

const IntroVideo = ({ onFinish }) => {
  const [disparition, setDisparition] = useState(false);
  const [afficherVideo, setAfficherVideo] = useState(true);

  useEffect(() => {
    const aVuIntro = sessionStorage.getItem("aVuIntro");
    if (aVuIntro) {
      setAfficherVideo(false);
      onFinish();
    }
  }, [onFinish]);

  const gererFinVideo = () => {
    setDisparition(true);
    sessionStorage.setItem("aVuIntro", "true");
    setTimeout(() => {
      setAfficherVideo(false);
      onFinish();
    }, 10);
  };

  if (!afficherVideo) return null;

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black z-50 transition-opacity duration-500 ${
        disparition ? "opacity-0" : "opacity-100"
      }`}
    >
      <video
        className="w-2/3 md:w-1/4 h-auto object-cover"
        autoPlay
        playsInline
        muted
        onEnded={gererFinVideo}
        onError={gererFinVideo}
      >
        <source src="/video/Intro.mp4" type="video/mp4" />
        Votre navigateur ne prend pas en charge la vidéo.
      </video>
      <button
        onClick={gererFinVideo}
        className="absolute max-md:min-h-11 top-5 right-5 bg-white text-black px-4 py-2 rounded-lg shadow-md hover:bg-gray-200 transition"
      >
        Passer
      </button>
    </div>
  );
};

IntroVideo.propTypes = {
  onFinish: PropTypes.func.isRequired,
};

export default IntroVideo;
