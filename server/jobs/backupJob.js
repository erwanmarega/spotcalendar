const cron = require('node-cron');
const { getBackupConfig, runBackup, describeBackupError } = require('../services/backupService');
const { CRON_OPTIONS } = require('../utils/cronOptions');

let running = false;
let warnedDisabled = false;

async function runBackupJob() {
  if (!getBackupConfig()) {
    if (!warnedDisabled) {
      console.warn('[CRON] Sauvegarde désactivée : configuration BACKUP_* incomplète');
      warnedDisabled = true;
    }
    return;
  }
  if (running) {
    console.warn('[CRON] Sauvegarde déjà en cours, exécution ignorée');
    return;
  }
  running = true;
  try {
    console.log('[CRON] Démarrage de la sauvegarde de la base...');
    const { key, bytes, deleted, failed } = await runBackup();
    if (failed > 0) console.error(`[CRON] Sauvegarde partielle : ${failed} suppression(s) de rétention en échec`);
    console.log(`[CRON] Sauvegarde terminée : ${key} (${bytes} octets), ${deleted} ancienne(s) supprimée(s)`);
  } catch (e) {
    console.error(`[CRON] Échec de la sauvegarde : ${describeBackupError(e)}`);
  } finally {
    running = false;
  }
}

// 03:30 Paris time, after the 03:00 purge
cron.schedule('30 3 * * *', runBackupJob, CRON_OPTIONS);

module.exports = { runBackupJob };
