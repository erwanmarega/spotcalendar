import { useState, useEffect, useRef, useId } from "react";
import PropTypes from "prop-types";
import { subscribeGuestEmail } from "../../api";
import { saveGuestSub } from "./guestSubscription";
import { SURF, SURF2, HAIR, HAIR2, INK, INK_S, INK_M, ACCENT, ACCENT_INK } from "./theme";

const inputStyle = { width: "100%", boxSizing: "border-box", background: SURF2, border: `1px solid ${HAIR}`, borderRadius: 10, color: INK, fontFamily: "inherit", fontSize: 13.5, padding: "9px 12px", outline: "none" };
const primaryBtn = { background: ACCENT, color: ACCENT_INK, fontWeight: 700, fontSize: 12.5, padding: "8px 16px", borderRadius: 999, border: "none", cursor: "pointer" };
const ghostBtn = { background: "transparent", color: INK_S, fontWeight: 600, fontSize: 12.5, padding: "8px 16px", borderRadius: 999, border: `1px solid ${HAIR}`, cursor: "pointer" };

const GuestEmailDialog = ({ open, onClose, artistIds, onSubscribed, isMobile = false }) => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const inputRef = useRef(null);
  const busyRef = useRef(false);
  const titleId = useId();
  const inputId = useId();

  useEffect(() => {
    if (open) { setEmail(""); setError(null); setDone(false); inputRef.current?.focus(); }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    const value = email.trim();
    if (!value || busyRef.current) return;
    busyRef.current = true;
    setLoading(true); setError(null);
    try {
      const { id, secret } = await subscribeGuestEmail(value, artistIds);
      saveGuestSub({ id, secret });
      setDone(true);
      onSubscribed?.({ id, secret });
    } catch (err) {
      setError(err.message || "Inscription impossible.");
    } finally { busyRef.current = false; setLoading(false); }
  };

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        className="max-md:[&_button]:min-h-[44px] max-md:[&_button]:w-full" role="dialog" aria-modal="true" aria-labelledby={titleId}
        style={{ width: isMobile ? "100%" : 420, maxWidth: "100%", background: SURF, border: `1px solid ${HAIR2}`, borderRadius: 16, maxHeight: "100%", overflowY: "auto", overscrollBehavior: "contain", padding: isMobile ? 16 : 22, color: INK, boxShadow: "0 24px 60px -20px rgba(0,0,0,.7)" }}
      >
        <h2 id={titleId} style={{ fontWeight: 500, fontSize: 20, margin: "0 0 12px" }}>Récap du lundi</h2>
        {done ? (
          <>
            <p role="status" style={{ fontSize: 13.5, lineHeight: 1.5, color: INK_S, margin: "0 0 18px" }}>
              Vérifie ta boîte mail : clique sur le lien de confirmation pour activer ton récap.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="button" onClick={onClose} style={primaryBtn}>Fermer</button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <label htmlFor={inputId} style={{ display: "block", fontSize: 12.5, color: INK_S, marginBottom: 6 }}>Adresse email</label>
            <input
              id={inputId} ref={inputRef} type="email" required value={email} autoComplete="email"
              onChange={(e) => setEmail(e.target.value)} placeholder="toi@exemple.fr" style={inputStyle}
            />
            <p style={{ fontSize: isMobile ? 14 : 12, lineHeight: 1.5, color: INK_M, margin: "10px 0 0" }}>
              Chaque lundi, un email avec les sorties de la semaine de tes artistes. Tu confirmes ton adresse par email, et tu peux te désabonner en un clic.{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: INK_S, textDecoration: "underline" }}>Confidentialité</a>
            </p>
            {error && <p role="alert" style={{ fontSize: 12.5, color: "#e08a8a", margin: "10px 0 0" }}>{error}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", flexDirection: isMobile ? "column-reverse" : "row", gap: 8, marginTop: 18 }}>
              <button type="button" onClick={onClose} style={ghostBtn}>Annuler</button>
              <button type="submit" disabled={loading || !email.trim()} style={{ ...primaryBtn, opacity: loading || !email.trim() ? 0.5 : 1 }}>
                {loading ? "Envoi…" : "Recevoir le récap"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

GuestEmailDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  artistIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  onSubscribed: PropTypes.func,
  isMobile: PropTypes.bool,
};

export default GuestEmailDialog;
