// Cron times are Paris times. Railway containers run in UTC, where 09:15 would be
// 10:15 or 11:15 in Paris depending on daylight saving time.
const CRON_TIMEZONE = process.env.CRON_TIMEZONE || 'Europe/Paris';
const CRON_OPTIONS = { timezone: CRON_TIMEZONE };

module.exports = { CRON_OPTIONS };
