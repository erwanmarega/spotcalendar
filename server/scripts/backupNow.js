require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });

const path = require('path');
const { getBackupConfig, runBackup, describeBackupError } = require('../services/backupService');

if (!getBackupConfig()) {
  console.error('Backup is not configured: set all BACKUP_* environment variables.');
  process.exit(1);
}

const db = require('../db');
console.log(`Database: ${path.join(process.env.DATA_DIR || path.join(__dirname, '..'), 'spotcalendar.db')}`);
for (const table of ['users', 'guest_subscriptions']) {
  console.log(`${table}: ${db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n} row(s)`);
}

runBackup({ db })
  .then(({ key, bytes, deleted, failed }) => {
    console.log(`Backup uploaded: ${key} (${bytes} bytes), ${deleted} old object(s) deleted.`);
    if (failed > 0) {
      console.error(`${failed} retention deletion(s) failed.`);
      process.exit(2);
    }
    process.exit(0);
  })
  .catch((e) => {
    console.error(`Backup failed: ${describeBackupError(e)}`);
    process.exit(1);
  });
