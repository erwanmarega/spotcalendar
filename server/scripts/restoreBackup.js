require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const {
  getBackupConfig, createClient, listObjects, downloadBackup, decryptBackup, describeBackupError,
} = require('../services/backupService');

function liveDbPath() {
  return path.join(process.env.DATA_DIR || path.join(__dirname, '..'), 'spotcalendar.db');
}

function realParent(target) {
  return path.join(fs.realpathSync(path.dirname(target)), path.basename(target));
}

// Throws when outputPath must not be written. Never touches the live DB.
function assertSafeOutput(outputPath, livePath = liveDbPath()) {
  const target = path.resolve(outputPath);
  if (path.basename(target).startsWith('spotcalendar.db')) {
    throw new Error('Refusing to write a file named like the live database');
  }
  let realTarget;
  try {
    realTarget = realParent(target);
  } catch {
    throw new Error('Output directory does not exist');
  }
  const live = path.resolve(livePath);
  let realLive = live;
  try {
    realLive = realParent(live);
  } catch { /* live directory missing: nothing to collide with */ }
  if ([realLive, `${realLive}-wal`, `${realLive}-shm`].includes(realTarget)) {
    throw new Error('Refusing to write over the live database');
  }
  if (fs.existsSync(target)) throw new Error(`Output path already exists: ${target}`);
  return target;
}

function restoreToFile(encrypted, keyHex, outputPath, livePath, objectKey) {
  const target = assertSafeOutput(outputPath, livePath);
  const data = zlib.gunzipSync(decryptBackup(encrypted, keyHex, objectKey), { maxOutputLength: 1024 ** 3 });
  fs.writeFileSync(target, data, { flag: 'wx', mode: 0o600 });
  return target;
}

function integrityCheck(file) {
  const Database = require('better-sqlite3');
  const check = new Database(file, { readonly: true });
  try {
    return check.pragma('integrity_check', { simple: true });
  } finally {
    check.close();
  }
}

// Runs integrity_check; deletes the restored file when it is not ok (or unreadable)
function verifyOrRemove(file) {
  let result;
  try {
    result = String(integrityCheck(file));
  } catch (e) {
    result = `error: ${e.message}`;
  }
  if (result !== 'ok') fs.rmSync(file, { force: true });
  return result;
}

async function main(argv) {
  const config = getBackupConfig();
  if (!config) throw new Error('Backup is not configured: set all BACKUP_* environment variables.');
  const client = createClient(config);

  if (argv[0] === '--list') {
    const objects = (await listObjects(client, config.bucket)).sort((a, b) => a.key.localeCompare(b.key));
    for (const o of objects) {
      const date = o.lastModified ? new Date(o.lastModified).toISOString() : 'unknown date';
      console.log(`${o.key}\t${o.size} bytes\t${date}`);
    }
    if (objects.length === 0) console.log('No backups found.');
    return;
  }

  const [key, outputPath] = argv;
  if (!key || !outputPath) throw new Error('Usage: node scripts/restoreBackup.js --list | <key> <outputPath>');
  assertSafeOutput(outputPath);
  const encrypted = await downloadBackup(client, config.bucket, key);
  const target = restoreToFile(encrypted, config.encryptionKey, outputPath, undefined, key);
  console.log(`Restored ${key} to ${target}`);
  const result = verifyOrRemove(target);
  console.log(`integrity_check: ${result}`);
  if (result !== 'ok') process.exitCode = 3;
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`Restore failed: ${e.message || describeBackupError(e)}`);
    process.exit(1);
  });
}

module.exports = { assertSafeOutput, restoreToFile, integrityCheck, verifyOrRemove };
