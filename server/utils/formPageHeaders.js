// The confirm and unsubscribe pages post a form back to this API. With the global
// `Referrer-Policy: no-referrer`, browsers send `Origin: null` on that POST, which CORS
// rejects. `same-origin` keeps the real Origin on same-origin requests and still sends
// no referrer (which holds the token) to any other site.
function formPageHeaders(req, res, next) {
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
}

module.exports = { formPageHeaders };
