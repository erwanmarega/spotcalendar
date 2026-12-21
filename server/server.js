const express = require('express');
const cors = require('cors');
const { corsDelegate } = require('./utils/corsDelegate');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const path = require('path');
require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });

const { getBackupConfig } = require('./services/backupService');

if (!process.env.REDIRECT_URI) {
  throw new Error('REDIRECT_URI is not defined in .env file');
}

if (process.env.NODE_ENV === 'production') {
  const missing = ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'SERVER_URL', 'ENCRYPTION_SECRET']
    .filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}
if (process.env.ENCRYPTION_SECRET && !/^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_SECRET)) {
  throw new Error('ENCRYPTION_SECRET must be a 64-char hex string (32 bytes)');
}
if (process.env.BACKUP_ENCRYPTION_KEY) {
  if (!/^[0-9a-f]{64}$/i.test(process.env.BACKUP_ENCRYPTION_KEY)) {
    throw new Error('BACKUP_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)');
  }
  if (process.env.BACKUP_ENCRYPTION_KEY.toLowerCase() === (process.env.ENCRYPTION_SECRET || '').toLowerCase()) {
    throw new Error('BACKUP_ENCRYPTION_KEY must differ from ENCRYPTION_SECRET');
  }
}
if (process.env.NODE_ENV === 'production' && !getBackupConfig()) {
  console.warn('Database backups are disabled: BACKUP_* environment variables are incomplete');
}
if (!process.env.UNSUBSCRIBE_SECRET || process.env.UNSUBSCRIBE_SECRET.trim().length < 32) {
  if (process.env.NODE_ENV === 'production') throw new Error('UNSUBSCRIBE_SECRET must be at least 32 characters');
  console.warn('UNSUBSCRIBE_SECRET is missing or shorter than 32 characters');
}
if (!process.env.RESEND_API_KEY) {
  console.warn('RESEND_API_KEY is not defined: emails are disabled');
}

const authRoutes = require('./routes/auth');
const spotifyRoutes = require('./routes/spotify');
const emailRoutes = require('./routes/email');
const publicRoutes = require('./routes/public');
const guestSubscriptionRoutes = require('./routes/guestSubscription');

const app = express();

app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https://*.scdn.co', 'https://*.spotifycdn.com'],
      mediaSrc: ["'self'"],
      connectSrc: ["'self'", 'https://accounts.spotify.com'],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

app.use(express.static(path.join(__dirname, 'front')));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives, réessaie plus tard' },
});

const unsubscribeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

// Heavy Spotify fan-out routes: limited per user (hashed access token), IP as fallback
const heavyReleasesLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const token = req.cookies?.access_token;
    if (token) return `t:${crypto.createHash('sha256').update(token).digest('hex')}`;
    return ipKeyGenerator(req.ip);
  },
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

const emailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop d'envois d'emails, réessaie plus tard" },
});

const publicSearchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de recherches, réessaie plus tard' },
});

const publicImportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop d'imports, réessaie plus tard" },
});

const publicReleasesLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

const publicArtistsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

const guestCreateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de demandes, réessaie plus tard' },
});

const guestConfirmLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

// Management calls only: creation and confirmation have their own limiters
const guestManageLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => (req.method === 'POST' && req.path === '/') || req.path.startsWith('/confirm'),
  message: { error: 'Trop de requêtes, réessaie plus tard' },
});

app.use('/api', globalLimiter);
app.use('/api/public/releases', publicReleasesLimiter);
app.use('/api/public/artists', publicArtistsLimiter);
app.use('/api/public/search', publicSearchLimiter);
app.use('/api/public/import', publicImportLimiter);
app.use(['/api/oauth/start', '/api/token', '/api/refresh-token'], authLimiter);
app.use('/api/test-email', emailLimiter);
app.use('/api/unsubscribe', unsubscribeLimiter);
app.post('/api/guest-subscription', guestCreateLimiter);
app.use('/api/guest-subscription/confirm', guestConfirmLimiter);
app.use('/api/guest-subscription', guestManageLimiter);

const allowedOrigins = [process.env.SERVER_URL].filter(Boolean);

app.use(cors(corsDelegate(allowedOrigins)));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(['/api/missed-releases', '/api/smart-releases'], heavyReleasesLimiter);

app.use('/api', authRoutes);
app.use('/api', spotifyRoutes);
app.use('/api', emailRoutes);
app.use('/api', publicRoutes);
app.use('/api', guestSubscriptionRoutes);

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'front', 'index.html'));
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  if (err.type === 'entity.parse.failed') status = 400;
  else if (err.message && err.message.startsWith('Origine non autorisée par CORS')) status = 403;
  if (status < 400 || status > 599) status = 500;
  if (status >= 500) console.error('Server request failed', status);
  res.status(status).json({ error: 'Erreur serveur' });
});

if (require.main === module) {
  require('./jobs/weeklyEmail');
  require('./jobs/guestWeeklyEmail');
  require('./jobs/backupJob');
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Serveur démarré sur le port ${port}`);
  });
}

module.exports = app;
