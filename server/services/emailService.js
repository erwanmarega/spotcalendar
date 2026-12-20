const { Resend } = require('resend');
const crypto = require('crypto');

let resendClient = null;
function getResend() {
  if (!resendClient) resendClient = new Resend(process.env.RESEND_API_KEY);
  return resendClient;
}

function generateUnsubscribeToken(userId) {
  const sig = crypto.createHmac('sha256', process.env.UNSUBSCRIBE_SECRET).update(userId).digest('hex');
  return Buffer.from(`${userId}:${sig}`).toString('base64url');
}

function getUserIdFromToken(token) {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const colonIndex = decoded.lastIndexOf(':');
    const userId = decoded.slice(0, colonIndex);
    const sig = Buffer.from(decoded.slice(colonIndex + 1), 'hex');
    const expected = crypto.createHmac('sha256', process.env.UNSUBSCRIBE_SECRET).update(userId).digest();
    if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) return null;
    return userId;
  } catch {
    return null;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsUrl(value, fallback = '') {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return fallback;
    return escapeHtml(url.href);
  } catch {
    return fallback;
  }
}

function formatReleaseType(type) {
  const types = { album: 'Album', single: 'Single', compilation: 'Compilation', appears_on: 'Feat' };
  return types[type] || type;
}

const MISSED_COPY = {
  title: 'Tu as peut-être raté...',
  heading: 'Tu as peut-être raté...',
  intro: 'Des artistes que tu suis ont sorti de la musique récemment.',
  footer: 'Tu reçois cet email car tu as activé les notifications hebdomadaires sur Sillon.',
};

function generateEmailHTML(releases, unsubscribeUrl, copy = MISSED_COPY) {
  const releaseCards = releases.map((release) => {
    const lienSpotify = safeHttpsUrl(release.lienSpotify);
    const image = safeHttpsUrl(release.image);
    return `
    <tr>
      <td style="padding: 12px 0; border-bottom: 1px solid #2a2622;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td width="64" style="vertical-align: top; padding-right: 16px;">
              <a href="${lienSpotify}" target="_blank" style="text-decoration: none;">
                <img src="${image}" alt="${escapeHtml(release.titre)}" width="64" height="64"
                  style="border-radius: 4px; display: block;" />
              </a>
            </td>
            <td style="vertical-align: top;">
              <p style="margin: 0 0 4px; font-size: 14px; font-weight: 700; color: #ffffff;">
                ${escapeHtml(release.artiste)}
              </p>
              <p style="margin: 0 0 4px; font-size: 13px; color: #c9bfa9;">
                ${escapeHtml(release.titre)}
              </p>
              <p style="margin: 0 0 8px; font-size: 11px; color: #7c7468;">
                ${escapeHtml(formatReleaseType(release.type))} · ${escapeHtml(release.date)}
              </p>
              <a href="${lienSpotify}" target="_blank"
                style="display: inline-block; background-color: #1ED760; color: #000000;
                  font-size: 11px; font-weight: 700; padding: 5px 14px; border-radius: 20px;
                  text-decoration: none;">
                Écouter sur Spotify
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
  }).join('');

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(copy.title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0c0b0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #0c0b0a;">
    <tr>
      <td align="center" style="padding: 40px 16px;">
        <table width="100%" style="max-width: 560px;" cellpadding="0" cellspacing="0" border="0">

          <tr>
            <td style="padding-bottom: 32px; text-align: center;">
              <p style="margin: 0 0 8px; font-size: 24px; font-weight: 800; color: #ffffff;">
                ${escapeHtml(copy.heading)}
              </p>
              <p style="margin: 0; font-size: 14px; color: #c9bfa9;">
                ${escapeHtml(copy.intro)}
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color: #161412; border-radius: 12px; padding: 8px 20px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                ${releaseCards}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding-top: 24px; text-align: center;">
              <a href="https://open.spotify.com" target="_blank" style="text-decoration: none;">
                <span style="display: block; font-size: 11px; color: #7c7468; margin-bottom: 8px;">Contenu fourni par</span>
                <img src="${escapeHtml(`${process.env.SERVER_URL || ''}/brand/spotify-full-logo-white.png`)}" alt="Spotify" width="84" height="23" style="display: inline-block; border: 0;" />
              </a>
            </td>
          </tr>

          <tr>
            <td style="padding-top: 32px; text-align: center;">
              <p style="margin: 0 0 8px; font-size: 11px; color: #7c7468;">
                ${escapeHtml(copy.footer)}
              </p>
              <a href="${escapeHtml(unsubscribeUrl)}" style="font-size: 11px; color: #7c7468; text-decoration: underline;">
                Se désabonner
              </a>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

async function sendMissedReleasesEmail(userEmail, releases, unsubscribeUrl) {
  const html = generateEmailHTML(releases, unsubscribeUrl);

  const { data, error } = await getResend().emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
    to: userEmail,
    subject: `Tu as peut-être raté ${releases.length} sortie${releases.length > 1 ? 's' : ''} cette semaine`,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });

  if (error) {
    throw new Error(`Resend error: ${JSON.stringify(error)}`);
  }

  return data;
}

const GUEST_DIGEST_COPY = {
  title: 'Tes sorties de la semaine',
  heading: 'Tes sorties de la semaine',
  intro: 'Les artistes que tu suis ont sorti de la musique cette semaine.',
  footer: 'Tu reçois cet email car tu t’es abonné au récap hebdomadaire de Sillon.',
};

// Resend errors may echo the recipient: keep only name and status code
function resendError(error) {
  const err = new Error(`Resend error: ${error.name || 'unknown'} ${error.statusCode || ''}`.trim());
  err.name = 'ResendError';
  err.resendName = error.name;
  err.statusCode = error.statusCode;
  return err;
}

function describeError(e) {
  return `${e.resendName || e.name || 'Error'}${e.statusCode ? ` ${e.statusCode}` : ''}`;
}

function getFrom() {
  return process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
}

async function sendGuestConfirmationEmail(email, confirmUrl) {
  const safeUrl = safeHttpsUrl(confirmUrl);
  const html = `
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8" /><title>Confirme ton abonnement</title></head>
<body style="margin: 0; padding: 0; background-color: #0c0b0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #0c0b0a;">
    <tr>
      <td align="center" style="padding: 40px 16px;">
        <table width="100%" style="max-width: 560px;" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="text-align: center;">
              <p style="margin: 0 0 12px; font-size: 22px; font-weight: 800; color: #ffffff;">Confirme ton abonnement</p>
              <p style="margin: 0 0 24px; font-size: 14px; color: #c9bfa9;">
                Tu recevras chaque lundi un récap des sorties de la semaine des artistes que tu suis sur Sillon.
              </p>
              <a href="${safeUrl}" style="display: inline-block; background-color: #f0c294; color: #0c0b0a; font-size: 14px; font-weight: 700; padding: 10px 28px; border-radius: 24px; text-decoration: none;">
                Confirmer mon abonnement
              </a>
              <p style="margin: 24px 0 0; font-size: 11px; color: #7c7468;">
                Si tu n’es pas à l’origine de cette demande, ignore simplement cet email : rien ne sera activé.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const text = [
    'Confirme ton abonnement au récap Sillon.',
    '',
    'Tu recevras chaque lundi un récap des sorties de la semaine des artistes que tu suis.',
    `Pour confirmer : ${confirmUrl}`,
    '',
    'Si tu n’es pas à l’origine de cette demande, ignore cet email : rien ne sera activé.',
  ].join('\n');

  const { data, error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: 'Confirme ton abonnement au récap Sillon',
    html,
    text,
  });
  if (error) throw resendError(error);
  return data;
}

async function sendGuestDigestEmail(email, releases, unsubscribeUrl) {
  const html = generateEmailHTML(releases, unsubscribeUrl, GUEST_DIGEST_COPY);
  const n = releases.length;

  const { data, error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `${n} nouvelle${n > 1 ? 's' : ''} sortie${n > 1 ? 's' : ''} cette semaine`,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
  if (error) throw resendError(error);
  return data;
}

module.exports = { describeError, sendGuestConfirmationEmail, sendGuestDigestEmail, sendMissedReleasesEmail, generateUnsubscribeToken, getUserIdFromToken };
