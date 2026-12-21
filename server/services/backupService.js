const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand, GetObjectCommand } = require('@aws-sdk/client-s3');

const MAGIC = Buffer.from('SLNBK1');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SUFFIX = '.sqlite.gz.enc';
const KEEP = { daily: 7, weekly: 4 };
const PREFIXES = ['daily/', 'weekly/'];

function getBackupConfig(env = process.env) {
  const config = {
    endpoint: env.BACKUP_S3_ENDPOINT,
    bucket: env.BACKUP_S3_BUCKET,
    accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID,
    secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY,
    encryptionKey: env.BACKUP_ENCRYPTION_KEY,
  };
  return Object.values(config).every(Boolean) ? config : null;
}

function createClient(config) {
  return new S3Client({
    region: 'auto',
    endpoint: config.endpoint,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    forcePathStyle: true,
  });
}

function keyBuffer(keyHex) {
  if (!/^[0-9a-f]{64}$/i.test(keyHex || '')) throw new Error('BACKUP_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)');
  return Buffer.from(keyHex, 'hex');
}

// The object key is bound as AAD: renaming or copying an object makes it undecryptable on purpose
function aad(objectKey) {
  return Buffer.concat([MAGIC, Buffer.from(String(objectKey))]);
}

function encryptBackup(buf, keyHex, objectKey) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer(keyHex), iv, { authTagLength: TAG_LENGTH });
  cipher.setAAD(aad(objectKey));
  const ciphertext = Buffer.concat([cipher.update(buf), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

function decryptBackup(buf, keyHex, objectKey) {
  const headerLength = MAGIC.length + IV_LENGTH + TAG_LENGTH;
  if (buf.length < headerLength || !buf.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Not a Sillon backup (bad magic)');
  }
  const iv = buf.subarray(MAGIC.length, MAGIC.length + IV_LENGTH);
  const tag = buf.subarray(MAGIC.length + IV_LENGTH, headerLength);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer(keyHex), iv, { authTagLength: TAG_LENGTH });
  decipher.setAAD(aad(objectKey));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buf.subarray(headerLength)), decipher.final()]);
}

const parisFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

// Returns the Paris calendar date as YYYY-MM-DD and whether it is a Monday
function parisDate(now) {
  const date = parisFormat.format(now);
  const [y, m, d] = date.split('-').map(Number);
  return { date, isMonday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1 };
}

// Keys are YYYY-MM-DD named, so lexical order is chronological. Returns keys to delete.
function selectExpired(keys, keep = KEEP) {
  const expired = [];
  for (const [kind, limit] of Object.entries(keep)) {
    const prefix = `${kind}/`;
    const own = keys.filter((k) => k.startsWith(prefix) && k.endsWith(SUFFIX)).sort().reverse();
    expired.push(...own.slice(limit));
  }
  return expired;
}

async function listObjects(client, bucket) {
  const objects = [];
  for (const Prefix of PREFIXES) {
    let ContinuationToken;
    do {
      const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix, ContinuationToken }));
      for (const o of res.Contents || []) objects.push({ key: o.Key, size: o.Size, lastModified: o.LastModified });
      ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (ContinuationToken);
  }
  return objects;
}

async function snapshot(db) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'sillon-backup-'));
  try {
    const tmpPath = path.join(dir, 'snapshot.sqlite');
    await db.backup(tmpPath);
    return await fs.promises.readFile(tmpPath);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}

async function runBackup({ client, db, now = new Date(), config = getBackupConfig() } = {}) {
  if (!config) throw new Error('Backup is not configured');
  if (process.env.NODE_ENV === 'production' && !process.env.DATA_DIR) {
    throw new Error('Refusing to back up: DATA_DIR is not set in production');
  }
  const s3 = client || createClient(config);
  const database = db || require('../db');

  const raw = await snapshot(database);
  const compressed = zlib.gzipSync(raw);

  const { date, isMonday } = parisDate(now);
  const key = `daily/${date}${SUFFIX}`;
  const keys = [key];
  if (isMonday) keys.push(`weekly/${date}${SUFFIX}`);
  // Each copy is encrypted separately because the object key is authenticated
  const bodies = keys.map((Key) => ({ Key, Body: encryptBackup(compressed, config.encryptionKey, Key) }));
  const bytes = bodies[0].Body.length;

  const before = await listObjects(s3, config.bucket);

  // Guard against overwriting good history with a suspiciously small (e.g. empty) database
  const latest = before.filter((o) => o.key.startsWith('daily/')).sort((a, b) => a.key.localeCompare(b.key)).pop();
  if (latest && latest.size > 0 && bytes < latest.size * 0.5 && process.env.BACKUP_ALLOW_SHRINK !== '1') {
    throw new Error(`Refusing to upload: new backup (${bytes} bytes) is under 50% of the latest one (${latest.size} bytes). Set BACKUP_ALLOW_SHRINK=1 to override.`);
  }

  for (const { Key, Body } of bodies) {
    await s3.send(new PutObjectCommand({ Bucket: config.bucket, Key, Body, ContentType: 'application/octet-stream' }));
  }

  const expired = selectExpired([...new Set([...before.map((o) => o.key), ...keys])]);
  let deleted = 0;
  let failed = 0;
  for (let i = 0; i < expired.length; i += 1000) {
    const chunk = expired.slice(i, i + 1000);
    const res = await s3.send(new DeleteObjectsCommand({
      Bucket: config.bucket,
      Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: false },
    }));
    const errors = (res && res.Errors) ? res.Errors.length : 0;
    failed += errors;
    deleted += chunk.length - errors;
  }
  return { key, bytes, deleted, failed };
}

async function downloadBackup(client, bucket, key) {
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return Buffer.from(await res.Body.transformToByteArray());
}

function describeBackupError(e) {
  return `${e && e.name}${e && e.$metadata && e.$metadata.httpStatusCode ? ` (HTTP ${e.$metadata.httpStatusCode})` : ''}`;
}

module.exports = {
  getBackupConfig, createClient, encryptBackup, decryptBackup, selectExpired, parisDate,
  listObjects, runBackup, downloadBackup, describeBackupError, SUFFIX,
};
