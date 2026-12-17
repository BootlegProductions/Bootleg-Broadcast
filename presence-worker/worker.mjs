import { DurableObject } from 'cloudflare:workers';

const path = '/watching-now';
const sessionLifetimeMs = 125_000;
const maxSessions = 2000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

function reply(payload, status, origin) {
  return Response.json(payload, {
    status,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      'Vary': 'Origin'
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = env.SITE_ORIGIN;
    const deny = (status) => reply({ error: 'Viewer count unavailable' }, status, origin);
    if (new URL(request.url).pathname !== path) return deny(404);
    if (request.headers.get('Origin') !== origin) return deny(403);
    if (request.method !== 'POST') return deny(405);
    const length = request.headers.get('Content-Length');
    if ((length !== null && length !== '36')
        || !/^text\/plain(?:;|$)/i.test(request.headers.get('Content-Type') ?? '') || !request.body) return deny(400);

    // Cloudflare throttles requests by IP at the edge. Never send the IP or
    // request headers to the Durable Object or persist them ourselves.
    const key = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!(await env.HEARTBEAT_LIMIT.limit({ key })).success) return deny(429);
    const reader = request.body.getReader();
    const bytes = new Uint8Array(36);
    let offset = 0;
    while (offset <= bytes.length) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.length) {
        await reader.cancel();
        return deny(400);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    const session = new TextDecoder().decode(bytes);
    if (!uuid.test(session)) return deny(400);
    const counter = env.PRESENCE.get(env.PRESENCE.idFromName('broadcast'));
    try {
      return reply({ viewers: await counter.ping(session) }, 200, origin);
    } catch {
      return deny(503);
    }
  }
};

export class BroadcastPresence extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (session TEXT PRIMARY KEY, expiry INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expiry)');
  }

  async ping(session) {
    if (!uuid.test(session)) throw new Error('Invalid session');
    const now = Date.now();
    // Alarm scheduling runs before the row is written so a new heartbeat
    // never leaves a row behind without future cleanup.
    if ((await this.storage.getAlarm()) === null) {
      await this.storage.setAlarm(now + sessionLifetimeMs);
    }

    this.sql.exec('DELETE FROM sessions WHERE expiry <= ?', now);
    // Enforce the cap without a read/await/write race.
    this.sql.exec(
      `INSERT INTO sessions (session, expiry)
       SELECT ?, ? WHERE (SELECT COUNT(*) FROM sessions) < ?
                     OR EXISTS (SELECT 1 FROM sessions WHERE session = ?)
       ON CONFLICT(session) DO UPDATE SET expiry = excluded.expiry`,
      session, now + sessionLifetimeMs, maxSessions, session
    );
    const viewers = this.sql.exec('SELECT COUNT(*) AS viewers FROM sessions').one().viewers;
    if (viewers >= maxSessions) throw new Error('Capacity reached');
    return viewers;
  }

  async alarm() {
    this.sql.exec('DELETE FROM sessions WHERE expiry <= ?', Date.now());
    const { next } = this.sql.exec('SELECT MIN(expiry) AS next FROM sessions').one();
    if (next !== null) await this.storage.setAlarm(next);
  }
}
