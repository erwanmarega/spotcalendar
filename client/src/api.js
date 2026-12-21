const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const checkTokens = async () => {
  const response = await fetch(`${API_BASE_URL}/api/check-tokens`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const startOAuth = async () => {
  const response = await fetch(`${API_BASE_URL}/api/oauth/start`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw new Error('OAuth unavailable');
  return response.json();
};

export const getToken = async (code, state) => {
  const response = await fetch(`${API_BASE_URL}/api/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code, state }),
    credentials: 'include',
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const refreshToken = async () => {
  const response = await fetch(`${API_BASE_URL}/api/refresh-token`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const logout = async () => {
  const response = await fetch(`${API_BASE_URL}/api/logout`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const fetchSpotifyData = async (path, options = {}) => {
  const cleanPath = path.replace(/^\/+|\/+$/g, '');
  const response = await fetch(`${API_BASE_URL}/api/spotify/${cleanPath}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`Erreur HTTP : ${response.status} - ${errorData.error || 'Erreur inconnue'}`);
  }
  return response.json();
};

export const getMissedReleases = async () => {
  const response = await fetch(`${API_BASE_URL}/api/missed-releases`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const getSmartReleases = async () => {
  const response = await fetch(`${API_BASE_URL}/api/smart-releases`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const getEmailPreferences = async () => {
  const response = await fetch(`${API_BASE_URL}/api/email-preferences`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const getDemoData = async () => {
  const response = await fetch(`${API_BASE_URL}/api/demo-data`, {
    method: 'GET',
  });
  if (!response.ok) {
    throw new Error(`Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

export const setEmailPreferences = async (enabled) => {
  const response = await fetch(`${API_BASE_URL}/api/email-preferences`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Erreur HTTP : ${response.status}`);
  }
  return response.json();
};

const publicRequest = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}/api/public/${path}`, options);
  if (!response.ok) {
    let errorData = {};
    try { errorData = await response.json(); } catch { /* non-JSON body */ }
    const error = new Error(errorData?.error || `Erreur HTTP : ${response.status}`);
    error.status = response.status;
    error.retryAfterSeconds = Number(errorData?.retryAfterSeconds || response.headers?.get?.("Retry-After")) || 0;
    throw error;
  }
  return response.json();
};

export const searchArtists = (q) =>
  publicRequest(`search?q=${encodeURIComponent(q)}`, { method: 'GET' });

export const getPublicReleases = (artistIds, signal) =>
  publicRequest('releases', {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artistIds }),
  });

export const getPublicArtistAlbums = (id) =>
  publicRequest(`artists/${encodeURIComponent(id)}/albums`, { method: 'GET' });

export const importPlaylist = (url) =>
  publicRequest(`import/playlist?url=${encodeURIComponent(url)}`, { method: 'GET' });

const guestSubRequest = async (options = {}, auth = null, path = '') => {
  const headers = { ...(options.headers || {}) };
  if (auth) headers.Authorization = `Bearer ${auth.id}.${auth.secret}`;
  const response = await fetch(`${API_BASE_URL}/api/guest-subscription${path}`, { ...options, headers });
  if (!response.ok) {
    let errorData = {};
    try { errorData = await response.json(); } catch { /* non-JSON body */ }
    const err = new Error(errorData?.error || `Erreur HTTP : ${response.status}`);
    err.status = response.status;
    throw err;
  }
  if (response.status === 204) return null;
  return response.json();
};

export const subscribeGuestEmail = (email, artistIds) =>
  guestSubRequest({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, artistIds }),
  });

export const getGuestSubscription = (auth) => guestSubRequest({ method: 'GET' }, auth);

export const updateGuestSubscriptionArtists = (auth, artistIds) =>
  guestSubRequest({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artistIds }),
  }, auth, '/artists');

export const deleteGuestSubscription = (auth) => guestSubRequest({ method: 'DELETE' }, auth);
