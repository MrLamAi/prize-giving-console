// Shared live-state store for the Prize-Giving console — per-event namespaced.
// Backed by Vercel KV / Upstash Redis (REST). Field-level ops => no write races.
//
//   GET  /api/state?r=1 [&e=ID]  -> { rev, active }          (cheap poll)
//   GET  /api/state [?e=ID]      -> { rev, active, shared }
//   POST /api/state {e, ops:[]}  -> { rev }   (apply granular ops, bump rev)
//   POST /api/state {e, reset:1} -> { rev }   (clear that event's live state)
//
// Every live key is prefixed with the event id: `{id}:now`, `{id}:rev`,
// `{id}:prep`, ... (api/events.js deletes exactly these on event delete).
// When no `e` is given the ACTIVE event id is used (key `active`), falling
// back to "default" so a bare deployment still works.
//
// Storage: Upstash Redis — Vercel dashboard -> Storage -> Marketplace -> Redis
// (Upstash), connected to this project. Uses the Upstash REST API over HTTPS,
// so there are no npm dependencies. Reads whichever REST env vars the
// integration adds — commonly one of:
//   KV_REST_API_URL / KV_REST_API_TOKEN   or   UPSTASH_REDIS_REST_URL / _TOKEN
function envEndingWith(...suffixes) {
  for (const k of Object.keys(process.env)) {
    for (const s of suffixes) if (k.endsWith(s) && process.env[k]) return process.env[k];
  }
}
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || envEndingWith('REST_API_URL', 'REDIS_REST_URL');
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || envEndingWith('REST_API_TOKEN', 'REDIS_REST_TOKEN');

const MAPS = ['prep', 'status', 'signin', 'lined', 'photo', 'ack'];

async function pipe(cmds) {
  const r = await fetch(URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('kv ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json(); // -> [{ result }, ...]
}

function slug(v) {
  return String(v == null ? '' : v).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}

function hToObj(v, parse) {
  const o = {};
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i += 2) o[v[i]] = parse ? parse(v[i + 1]) : v[i + 1];
  } else if (v && typeof v === 'object') {
    for (const k in v) o[k] = parse ? parse(v[k]) : v[k];
  }
  return o;
}

// resolve the event id: explicit ?e= / body.e wins; else the active pointer.
// Returns { id, active } (active = the current pointer, echoed to clients so
// every device notices an event switch within one poll).
async function resolveEvent(explicit) {
  const o = await pipe([['GET', 'active']]);
  const active = (o[0] && o[0].result) || null;
  const id = slug(explicit) || active || 'default';
  return { id, active };
}

module.exports = async (req, res) => {
  try {
    if (!URL || !TOKEN) { res.status(503).json({ error: 'Redis not configured — connect an Upstash Redis store to this project in Vercel Storage, then redeploy' }); return; }

    if (req.method === 'GET') {
      const q = req.query || {};
      const { id, active } = await resolveEvent(q.e);
      const K = (k) => id + ':' + k;
      res.setHeader('cache-control', 'no-store');
      // lightweight poll: revision counter + active pointer
      if (q.r === '1' || q.r === 1) {
        const o = await pipe([['GET', K('rev')]]);
        res.status(200).json({ rev: Number(o[0] && o[0].result) || 0, active });
        return;
      }
      const out = await pipe([
        ['GET', K('rev')], ['GET', K('now')], ['GET', K('started')],
        ['HGETALL', K('prep')], ['HGETALL', K('status')], ['HGETALL', K('signin')],
        ['HGETALL', K('lined')], ['HGETALL', K('photo')], ['HGETALL', K('ack')],
      ]);
      const g = (i) => out[i] && out[i].result;
      const shared = {
        now: Number(g(1)) || 0,
        started: g(2) ? Number(g(2)) : null,
        prep: hToObj(g(3), (v) => { try { return JSON.parse(v); } catch (e) { return {}; } }),
        status: hToObj(g(4)),
        signin: hToObj(g(5), (v) => Number(v)),
        lined: hToObj(g(6), () => true),
        photo: hToObj(g(7), () => true),
        ack: hToObj(g(8), () => true),
      };
      res.status(200).json({ rev: Number(g(0)) || 0, active, shared });
      return;
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const { id } = await resolveEvent(body.e);
      const K = (k) => id + ':' + k;
      const cmds = [];
      if (body.reset) cmds.push(['DEL', K('now'), K('started'), ...MAPS.map(K)]);
      for (const op of (Array.isArray(body.ops) ? body.ops : [])) {
        if (op.m === 'now') cmds.push(['SET', K('now'), String(op.v == null ? 0 : op.v)]);
        else if (op.m === 'started') cmds.push(op.v == null ? ['DEL', K('started')] : ['SET', K('started'), String(op.v)]);
        else if (MAPS.includes(op.m)) {
          if (op.v == null) cmds.push(['HDEL', K(op.m), String(op.k)]);
          else cmds.push(['HSET', K(op.m), String(op.k), typeof op.v === 'object' ? JSON.stringify(op.v) : String(op.v)]);
        }
      }
      cmds.push(['INCR', K('rev')]);
      const out = await pipe(cmds);
      const rev = out[out.length - 1] && out[out.length - 1].result;
      res.status(200).json({ rev: Number(rev) || 0 });
      return;
    }

    res.status(405).end();
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
