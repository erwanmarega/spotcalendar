// Links in emails must reach the API host. The front (SERVER_URL) may be a static
// host that rewrites every path to index.html, so API_PUBLIC_URL takes precedence.
function apiPublicUrl() {
  return (process.env.API_PUBLIC_URL || process.env.SERVER_URL || '').replace(/\/+$/, '');
}

module.exports = { apiPublicUrl };
