import { describe, it, expect } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const cors = require('cors');
const { corsDelegate } = require('../../utils/corsDelegate');

function createApp() {
  const app = express();
  app.use(cors(corsDelegate(['https://www.example.com'])));
  app.post('/api/form', (req, res) => res.status(200).send('ok'));
  // Mirrors the production error handler for CORS rejections.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => res.status(403).json({ error: 'Erreur serveur' }));
  return app;
}

describe('corsDelegate', () => {
  it('allows requests without an Origin header', async () => {
    await request(createApp()).post('/api/form').expect(200);
  });

  it('allows the configured front origin with credentials', async () => {
    const res = await request(createApp()).post('/api/form').set('Origin', 'https://www.example.com').expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://www.example.com');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows a same-origin form post (confirm and unsubscribe pages)', async () => {
    const app = createApp();
    const agent = request(app);
    // supertest targets 127.0.0.1:<port>; send a matching Host and Origin.
    await agent.post('/api/form').set('Host', 'api.example.com').set('Origin', 'http://api.example.com').expect(200);
  });

  it('rejects other origins', async () => {
    await request(createApp()).post('/api/form').set('Host', 'api.example.com').set('Origin', 'https://evil.example').expect(403);
  });

  it('rejects an origin that only matches the host on another scheme', async () => {
    await request(createApp()).post('/api/form').set('Host', 'api.example.com').set('Origin', 'https://api.example.com').expect(403);
  });
});
