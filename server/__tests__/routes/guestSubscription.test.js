import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRequire } from 'module';
import os from 'os';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const require = createRequire(import.meta.url);

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sillon-guest-'));
process.env.UNSUBSCRIBE_SECRET = 'u'.repeat(40);
process.env.SERVER_URL = 'https://sillon.test';
process.env.NODE_ENV = 'test';

// Fake Resend client, injected before emailService loads it
const sent = [];
let failSend = false;
const resendPath = require.resolve('resend');
require.cache[resendPath] = {
  id: resendPath,
  filename: resendPath,
  loaded: true,
  exports: {
    Resend: class {
      constructor() {
        this.emails = {
          send: async (msg) => {
            if (failSend) return { data: null, error: { message: 'boom secret-detail' } };
            sent.push(msg);
            return { data: { id: 'x' }, error: null };
          },
        };
      }
    },
  },
};

const db = require('../../db.js');
const { generateUnsubscribeToken } = require('../../services/emailService.js');
const { normalizeForCap } = require('../../services/guestSubscriptionService.js');
const guestRouter = require('../../routes/guestSubscription.js');
const emailRouter = require('../../routes/email.js');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use('/api', guestRouter);
  app.use('/api', emailRouter);
  return app;
}

const app = createApp();
const A1 = 'A'.repeat(22);
const A2 = 'B'.repeat(22);
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const auth = (id, secret) => ({ Authorization: `Bearer ${id}.${secret}` });
const rows = () => db.prepare('SELECT * FROM guest_subscriptions').all();

function tokenFromLastMail() {
  const body = sent[sent.length - 1].html;
  return /confirm\/([A-Za-z0-9_-]+)"/.exec(body)[1];
}

async function subscribe(...args) {
  const [email, artistIds] = args.length === 0 ? ['a@b.co', [A1]] : args.length === 1 ? [args[0], [A1]] : args;
  const res = await request(app).post('/api/guest-subscription').send({ email, artistIds });
  await new Promise((resolve) => setImmediate(resolve)); // confirmation mail is fire-and-forget
  return res;
}

beforeEach(() => {
  db.prepare('DELETE FROM guest_confirmation_attempts').run();
  db.prepare('DELETE FROM guest_subscriptions').run();
  sent.length = 0;
  failSend = false;
});

describe('POST /api/guest-subscription', () => {
  it('rejects invalid emails', async () => {
    const bad = [undefined, 42, '', 'nope', 'a@b', 'a b@c.de', `${'x'.repeat(250)}@b.co`,
      `${'x'.repeat(65)}@b.co`, 'a<b>@c.de', 'a"b@c.de', 'a,b@c.de', 'a;b@c.de', '(a)@c.de', 'a[b]@c.de',
      'a\\b@c.de', 'é@c.de', 'a@é.de', 'a@@c.de', 'a@b@c.de', 'a@-.', 'a@b..co', '@c.de'];
    for (const email of bad) {
      const res = await subscribe(email);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Adresse email invalide' });
    }
    expect(rows()).toHaveLength(0);
  });

  it('rejects invalid artist lists', async () => {
    const tooMany = Array.from({ length: 201 }, (_, i) => String(i).padStart(22, 'a'));
    for (const ids of [undefined, 'x', ['short'], [A1, 3], [`${A1.slice(1)}!`], tooMany]) {
      const res = await subscribe('a@b.co', ids);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Liste d’artistes invalide' });
    }
  });

  it('answers 202, stores hashes only, dedupes ids and normalizes email', async () => {
    const res = await subscribe('  Foo@Bar.COM ', [A1, A1, A2]);
    expect(res.status).toBe(202);
    expect(Object.keys(res.body).sort()).toEqual(['id', 'secret', 'status']);
    expect(res.body.status).toBe('pending');

    const [row] = rows();
    expect(row.email).toBe('foo@bar.com');
    expect(JSON.parse(row.artist_ids)).toEqual([A1, A2]);
    expect(row.secret_hash).toBe(sha(res.body.secret));
    expect(row.secret_hash).not.toBe(res.body.secret);
    expect(JSON.stringify(row)).not.toContain(tokenFromLastMail());
  });

  it('accepts an empty artist list', async () => {
    expect((await subscribe('a@b.co', [])).status).toBe(202);
  });

  it('sends the confirmation mail with the right URL', async () => {
    await subscribe();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('a@b.co');
    expect(sent[0].subject).toBe('Confirme ton abonnement au récap Sillon');
    const token = tokenFromLastMail();
    expect(sent[0].html).toContain(`https://sillon.test/api/guest-subscription/confirm/${token}`);
    expect(rows()[0].confirm_token_hash).toBe(sha(token));
  });

  it('gives the same shape for an existing email (no enumeration)', async () => {
    const first = await subscribe('dup@b.co');
    const second = await subscribe('dup@b.co');
    expect(second.status).toBe(202);
    expect(Object.keys(second.body)).toEqual(Object.keys(first.body));
    expect(second.body.id).not.toBe(first.body.id);
    expect(rows()).toHaveLength(2);
  });

  it('silently stops sending after 3 rows in 24h', async () => {
    for (let i = 0; i < 4; i += 1) {
      const res = await subscribe('cap@b.co');
      expect(res.status).toBe(202);
    }
    expect(sent).toHaveLength(3);
    expect(rows()).toHaveLength(3);
  });

  it('still answers 202 and leaks nothing when sending fails', async () => {
    failSend = true;
    const res = await subscribe();
    expect(res.status).toBe(202);
    expect(JSON.stringify(res.body)).not.toContain('boom');
  });

  it('accepts RFC-ish special characters in the local part', async () => {
    expect((await subscribe("o'neil+tag@sub.example.co")).status).toBe(202);
  });

  it('caps per normalized key (+tag, gmail dots, googlemail) without inserting or sending', async () => {
    expect(normalizeForCap('a.b.c+x@googlemail.com')).toBe('abc@gmail.com');
    expect(normalizeForCap('a.b+x@example.com')).toBe('a.b@example.com');
    const variants = ['john.doe@gmail.com', 'johndoe+1@gmail.com', 'j.o.h.n.d.o.e@googlemail.com', 'johndoe+2@gmail.com'];
    const bodies = [];
    for (const v of variants) {
      const res = await subscribe(v);
      expect(res.status).toBe(202);
      bodies.push(res.body);
    }
    expect(sent).toHaveLength(3);
    expect(rows()).toHaveLength(3);
    expect(Object.keys(bodies[3]).sort()).toEqual(['id', 'secret', 'status']);
    expect(rows().map((r) => r.id)).not.toContain(bodies[3].id);
    expect(rows()[0].email_key).toBe('johndoe@gmail.com');
  });

  it('keeps attempts after cancellation and expires them after a day', async () => {
    for (let i = 0; i < 3; i++) {
      const { id, secret } = (await subscribe()).body;
      await request(app).delete('/api/guest-subscription').set(auth(id, secret)).expect(204);
    }
    await subscribe();
    expect(sent).toHaveLength(3);
    expect(rows()).toHaveLength(0);
    db.prepare('UPDATE guest_confirmation_attempts SET created_at = ?')
      .run(new Date(Date.now() - 25 * 3600000).toISOString());
    await subscribe();
    expect(sent).toHaveLength(4);
  });

  it('keeps the global quota after confirmation removes duplicates', async () => {
    vi.stubEnv('GUEST_CONFIRM_DAILY_MAX', '2');
    try {
      await subscribe();
      await subscribe();
      await request(app).post('/api/guest-subscription/confirm/' + tokenFromLastMail()).expect(200);
      await subscribe('other@x.co');
      expect(sent).toHaveLength(2);
      expect(rows()).toHaveLength(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps distinct mailboxes sharing a quota key', async () => {
    for (const address of ['one@example.org', 'one+tag@example.org']) {
      await subscribe(address);
      await request(app).post('/api/guest-subscription/confirm/' + tokenFromLastMail()).expect(200);
    }
    expect(rows().filter((row) => row.status === 'active')).toHaveLength(2);
  });

  it('enforces the global daily budget', async () => {
    process.env.GUEST_CONFIRM_DAILY_MAX = '2';
    try {
      for (const e of ['a@x.co', 'b@x.co', 'c@x.co']) expect((await subscribe(e)).status).toBe(202);
      expect(sent).toHaveLength(2);
      expect(rows()).toHaveLength(2);
    } finally {
      delete process.env.GUEST_CONFIRM_DAILY_MAX;
    }
  });

  it('enforces the pending-rows cap', async () => {
    const insert = db.prepare(`INSERT INTO guest_subscriptions (id, email, email_key, secret_hash, status, created_at)
      VALUES (?, 'p@z.co', ?, 'x', 'pending', ?)`);
    const old = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
    db.transaction(() => {
      for (let i = 0; i < 50000; i += 1) insert.run(`p${i}`, `k${i}`, old);
    })();
    process.env.GUEST_CONFIRM_DAILY_MAX = '1000000';
    try {
      const res = await subscribe('new@x.co');
      expect(res.status).toBe(202);
      expect(sent).toHaveLength(0);
      expect(rows()).toHaveLength(50000);
    } finally {
      delete process.env.GUEST_CONFIRM_DAILY_MAX;
    }
  });

  it('does not wait for the mail to answer', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const original = sent.push;
    const slow = vi.spyOn(sent, 'push').mockImplementation(async function (...a) { await gate; return original.apply(this, a); });
    const res = await request(app).post('/api/guest-subscription').send({ email: 'slow@b.co', artistIds: [] });
    expect(res.status).toBe(202);
    slow.mockRestore();
    release();
  });

  it('logs only name/status when sending fails', async () => {
    failSend = true;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await subscribe('leak@b.co');
    const out = spy.mock.calls.flat().join(' ');
    spy.mockRestore();
    expect(out).toContain('Erreur envoi email de confirmation');
    expect(out).not.toContain('leak@b.co');
    expect(out).not.toContain('boom');
  });

  it('purges pending rows older than 48h', async () => {
    const old = new Date(Date.now() - 49 * 3600 * 1000).toISOString();
    db.prepare(`INSERT INTO guest_subscriptions (id, email, secret_hash, status, created_at)
      VALUES ('old-pending', 'o@b.co', 'x', 'pending', ?), ('old-active', 'p@b.co', 'x', 'active', ?)`).run(old, old);
    await subscribe();
    const ids = rows().map((r) => r.id);
    expect(ids).not.toContain('old-pending');
    expect(ids).toContain('old-active');
  });
});

describe('confirmation', () => {
  it('GET shows a form and does not mutate', async () => {
    await subscribe();
    const token = tokenFromLastMail();
    const res = await request(app).get(`/api/guest-subscription/confirm/${token}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Confirmer mon abonnement');
    expect(res.text).toContain(`action="/api/guest-subscription/confirm/${token}"`);
    expect(rows()[0].status).toBe('pending');
    expect(rows()[0].confirm_token_hash).not.toBeNull();
  });

  it('POST activates and removes other rows of the same email', async () => {
    await subscribe('same@b.co');
    await subscribe('other@b.co');
    await subscribe('same@b.co');
    const token = tokenFromLastMail();
    const keptId = rows().filter((r) => r.email === 'same@b.co').find((r) => r.confirm_token_hash === sha(token)).id;

    const res = await request(app).post(`/api/guest-subscription/confirm/${token}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Abonnement confirmé');
    expect(res.text).toContain('Tu recevras tes sorties chaque lundi.');

    const same = rows().filter((r) => r.email === 'same@b.co');
    expect(same).toHaveLength(1);
    expect(same[0]).toMatchObject({ id: keptId, status: 'active', confirm_token_hash: null, confirm_expires_at: null });
    expect(same[0].confirmed_at).toBeTruthy();
    expect(rows().filter((r) => r.email === 'other@b.co')).toHaveLength(1);

    // token is single use
    expect((await request(app).post(`/api/guest-subscription/confirm/${token}`)).status).toBe(400);
  });

  it('rejects unknown and expired tokens', async () => {
    expect((await request(app).get('/api/guest-subscription/confirm/nope')).status).toBe(400);
    expect((await request(app).post('/api/guest-subscription/confirm/nope')).text).toContain('Lien invalide ou expiré');

    await subscribe();
    const token = tokenFromLastMail();
    db.prepare('UPDATE guest_subscriptions SET confirm_expires_at = ?')
      .run(new Date(Date.now() - 1000).toISOString());
    expect((await request(app).get(`/api/guest-subscription/confirm/${token}`)).status).toBe(400);
    const res = await request(app).post(`/api/guest-subscription/confirm/${token}`);
    expect(res.status).toBe(400);
    expect(rows()[0].status).toBe('pending');
  });
});

describe('management (Bearer)', () => {
  let id;
  let secret;
  beforeEach(async () => {
    ({ id, secret } = (await subscribe()).body);
  });

  it('GET returns the status', async () => {
    const res = await request(app).get('/api/guest-subscription').set(auth(id, secret));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'pending' });
  });

  it('404 for unknown id, 401 for wrong secret or malformed header', async () => {
    const unknown = await request(app).get('/api/guest-subscription').set(auth(crypto.randomUUID(), secret));
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'Abonnement introuvable' });

    const wrong = await request(app).get('/api/guest-subscription').set(auth(id, 'x'.repeat(43)));
    expect(wrong.status).toBe(401);

    for (const header of [undefined, 'Bearer', 'Bearer abc', `Basic ${id}.${secret}`, `Bearer ${id}`, `Bearer ${id}.`]) {
      const req = request(app).get('/api/guest-subscription');
      const res = await (header ? req.set('Authorization', header) : req);
      expect(res.status).toBe(401);
    }
  });

  it('PUT updates artists and validates', async () => {
    const ok = await request(app).put('/api/guest-subscription/artists').set(auth(id, secret)).send({ artistIds: [A2] });
    expect(ok.status).toBe(204);
    expect(JSON.parse(rows()[0].artist_ids)).toEqual([A2]);

    const bad = await request(app).put('/api/guest-subscription/artists').set(auth(id, secret)).send({ artistIds: ['x'] });
    expect(bad.status).toBe(400);

    const noAuth = await request(app).put('/api/guest-subscription/artists').send({ artistIds: [A2] });
    expect(noAuth.status).toBe(401);
  });

  it('DELETE removes the row', async () => {
    expect((await request(app).delete('/api/guest-subscription').set(auth(id, 'y'.repeat(43)))).status).toBe(401);
    expect(rows()).toHaveLength(1);
    expect((await request(app).delete('/api/guest-subscription').set(auth(id, secret))).status).toBe(204);
    expect(rows()).toHaveLength(0);
    expect((await request(app).get('/api/guest-subscription').set(auth(id, secret))).status).toBe(404);
  });
});

describe('unsubscribe', () => {
  it('deletes the guest row for a g: token', async () => {
    const { id } = (await subscribe()).body;
    const token = generateUnsubscribeToken(`g:${id}`);
    expect((await request(app).get(`/api/unsubscribe/${token}`)).status).toBe(200);
    expect(rows()).toHaveLength(1);
    const res = await request(app).post(`/api/unsubscribe/${token}`);
    expect(res.status).toBe(200);
    expect(rows()).toHaveLength(0);
  });

  it('keeps the users path working', async () => {
    db.prepare('INSERT OR REPLACE INTO users (user_id, email, refresh_token, email_notifications) VALUES (?, ?, ?, 1)')
      .run('spotuser', 'u@b.co', 'enc');
    await subscribe();
    const res = await request(app).post(`/api/unsubscribe/${generateUnsubscribeToken('spotuser')}`);
    expect(res.status).toBe(200);
    expect(db.prepare('SELECT email_notifications FROM users WHERE user_id = ?').get('spotuser').email_notifications).toBe(0);
    expect(rows()).toHaveLength(1);
  });
});

describe('form pages keep the Origin header on their POST', () => {
  // Production runs helmet first, whose default Referrer-Policy (no-referrer) makes
  // browsers send `Origin: null` on the form POST, which CORS rejects.
  const helmet = require('helmet');
  const withHelmet = express();
  withHelmet.use(helmet());
  withHelmet.use(express.urlencoded({ extended: true }));
  withHelmet.use('/api', guestRouter);
  withHelmet.use('/api', emailRouter);

  it('confirm page uses Referrer-Policy same-origin', async () => {
    await subscribe();
    const token = tokenFromLastMail();
    const res = await request(withHelmet).get(`/api/guest-subscription/confirm/${token}`);
    expect(res.status).toBe(200);
    expect(res.headers['referrer-policy']).toBe('same-origin');
  });

  it('unsubscribe page uses Referrer-Policy same-origin', async () => {
    const { id } = (await subscribe()).body;
    const token = generateUnsubscribeToken(`g:${id}`);
    const res = await request(withHelmet).get(`/api/unsubscribe/${token}`);
    expect(res.status).toBe(200);
    expect(res.headers['referrer-policy']).toBe('same-origin');
  });

  it('other API routes keep no-referrer', async () => {
    const res = await request(withHelmet).get('/api/guest-subscription');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
});
