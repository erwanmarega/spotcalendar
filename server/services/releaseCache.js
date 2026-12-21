const Database = require('better-sqlite3');
const path = require('node:path');

// Only public, per-artist data. Keep cache writes off the subscriptions database.
function createReleaseCache(filename) {
  const db = new Database(filename, { timeout: 100 });
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS artist_releases (
      artist TEXT PRIMARY KEY, fetched INTEGER NOT NULL, payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS by_fetch_time ON artist_releases(fetched);
  `);
  const select = db.prepare('SELECT fetched, payload FROM artist_releases WHERE artist = ?');
  const insert = db.prepare('INSERT OR REPLACE INTO artist_releases VALUES (?, ?, ?)');
  const prune = db.prepare(`
    DELETE FROM artist_releases WHERE fetched < ? OR rowid IN (
      SELECT rowid FROM artist_releases ORDER BY fetched DESC LIMIT -1 OFFSET 10000
    )
  `);
  const remove = db.prepare('DELETE FROM artist_releases WHERE artist = ?');
  let writes = 0;
  return {
    get(id) {
      const row = select.get(id);
      if (row && Date.now() - row.fetched < 86400000) {
        const releases = JSON.parse(row.payload);
        if (Array.isArray(releases)) return { releases, fetched: row.fetched };
      }
    },
    set(id, releases) {
      const now = Date.now();
      insert.run(id, now, JSON.stringify(releases));
      if (writes++ % 100 === 0) prune.run(now - 86400000);
    },
    remove(id) { remove.run(id); },
    close() { db.close(); },
    clear() { db.exec('DELETE FROM artist_releases'); },
  };
}

let cache;
function useCache(method, ...args) {
  if (cache === null) return;
  try {
    if (!cache) {
      const directory = process.env.DATA_DIR || path.join(__dirname, '..');
      cache = createReleaseCache(process.env.NODE_ENV === 'test' ? ':memory:' : path.join(directory, 'release-cache.db'));
    }
    return cache[method](...args);
  } catch {
    // A read-only filesystem or a full disk must not block live results.
    if (!cache) cache = null;
    console.warn('Public release cache unavailable');
  }
}

module.exports = useCache;
module.exports.createReleaseCache = createReleaseCache;
