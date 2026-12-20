const SUB_KEY = "spotcal:guestSub";
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export const loadGuestSub = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(SUB_KEY));
    if (!parsed || typeof parsed !== "object") return null;
    const { id, secret } = parsed;
    if (typeof id !== "string" || !ID_RE.test(id)) return null;
    if (typeof secret !== "string" || !secret || secret.length > 128) return null;
    return { id, secret };
  } catch { return null; }
};

export const saveGuestSub = (sub) => {
  try { localStorage.setItem(SUB_KEY, JSON.stringify({ id: sub.id, secret: sub.secret })); } catch { /* storage unavailable */ }
};

export const clearGuestSub = () => {
  try { localStorage.removeItem(SUB_KEY); } catch { /* storage unavailable */ }
};
