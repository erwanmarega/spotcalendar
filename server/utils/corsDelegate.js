// CORS policy: the configured front origins, plus same-origin requests. The confirm and
// unsubscribe pages served by this API post their form back to it, and browsers send an
// Origin header on those posts.
function corsDelegate(allowedOrigins) {
  return (req, callback) => {
    const origin = req.get('Origin');
    const selfOrigin = `${req.protocol}://${req.get('host')}`;
    if (!origin || allowedOrigins.includes(origin) || origin === selfOrigin) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(new Error(`Origine non autorisée par CORS: ${origin}`));
    }
  };
}

module.exports = { corsDelegate };
