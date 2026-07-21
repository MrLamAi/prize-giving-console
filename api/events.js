// Event store for the reusable Prize-Giving console.
// Backed by the same Vercel KV / Upstash Redis (REST) store as api/state.js.
//
//   GET  /api/events            -> { active, events:[meta,...] }   (list, no data blobs)
//   GET  /api/events?active=1   -> { id, meta, data } | { id:null } (the active event)
//   GET  /api/events?id=X       -> { id, meta, data }               (one event)
//   POST /api/events {id,meta,data} -> { ok, id }   (upsert event + its DATA blob)
//   POST /api/events {active:id}    -> { ok, active }
//   POST /api/events {id, setGateCode:'…'} -> { ok, locked }  ('' clears the gate)
//   POST /api/events {delete:id}    -> { ok }        (event + data + its live-state keys)
//
// Keys:  events (hash id->meta json) · event:{id}:data (string DATA json) · active (string)
// Live-state keys for an event are prefixed with `{id}:` by api/state.js.
// Optional hardening: set env ADMIN_TOKEN to require it on every POST, either
// as an `x-admin-token` header or as an `adminCode` field in the JSON body
// (the body form is what the console/starter use — it survives text/plain
// CORS-simple requests, which is also how the GAS backend takes it).
function envEndingWith(...suffixes) {
  for (const k of Object.keys(process.env)) {
    for (const s of suffixes) if (k.endsWith(s) && process.env[k]) return process.env[k];
  }
}
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || envEndingWith('REST_API_URL', 'REDIS_REST_URL');
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || envEndingWith('REST_API_TOKEN', 'REDIS_REST_TOKEN');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

// live-state field keys (must match api/state.js MAPS + scalars) for cleanup on delete
const LIVE_KEYS = ['now', 'started', 'prep', 'status', 'signin', 'lined', 'photo', 'ack', 'rev'];

async function pipe(cmds) {
  const r = await fetch(URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('kv ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

function slug(v) {
  return String(v == null ? '' : v).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}
function parseJSON(v, dflt) { try { return JSON.parse(v); } catch (e) { return dflt; } }

// The gate is enforced HERE, on the server, and the server holds as little as
// possible to do it:
//   * an END-TO-END ENCRYPTED event arrives as {enc}, so the names never reach
//     this machine at all — only the browser that knows the passcode can read
//     them. `meta.verifier` is a PBKDF2 hash under a published salt, enough to
//     reject a wrong passcode but useless for decrypting anything.
//   * a legacy plaintext event still carries meta.gateCode, compared directly.
// Neither is ever echoed back to a client.
function publicMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  const out = Object.assign({}, meta);
  out.locked = !!(out.gateCode || out.verifier);
  delete out.gateCode;
  delete out.verifier;
  return out;
}
function gateOk(meta, code, verifier) {
  if (meta && meta.verifier) return String(verifier || '') === String(meta.verifier);
  const want = String((meta && meta.gateCode) || '');
  return !want || String(code || '') === want;
}
function lockedReply(id, meta) {
  // Enough to render the gate screen (event name + hint) and nothing more.
  return { id, locked: true, meta: { event: (meta && meta.event) || '', school: (meta && meta.school) || '', locked: true } };
}
// an encrypted event answers as { enc: … }; a plaintext one as { data: … }
function withPayload(reply, blob) {
  if (blob && blob.ct && blob.salt) reply.enc = blob;   // ciphertext envelope
  else reply.data = publicData(blob);
  return reply;
}
// belt-and-braces: never let a stored passcode ride back out inside the blob
function publicData(data) {
  if (data && data.meta && data.meta.gateCode !== undefined) delete data.meta.gateCode;
  return data;
}

module.exports = async (req, res) => {
  try {
    if (!URL || !TOKEN) { res.status(503).json({ error: 'Redis not configured — connect an Upstash Redis store to this project in Vercel Storage, then redeploy' }); return; }

    if (req.method === 'GET') {
      res.setHeader('cache-control', 'no-store');
      const q = req.query || {};
      if (q.active === '1' || q.active === 1) {
        const o = await pipe([['GET', 'active']]);
        const id = o[0] && o[0].result;
        if (!id) { res.status(200).json({ id: null }); return; }
        const d = await pipe([['HGET', 'events', id], ['GET', 'event:' + id + ':data']]);
        const meta = parseJSON(d[0] && d[0].result, null);
        if (!gateOk(meta, q.code, q.v)) { res.status(200).json(lockedReply(id, meta)); return; }
        res.status(200).json(withPayload({ id, meta: publicMeta(meta) }, parseJSON(d[1] && d[1].result, null)));
        return;
      }
      if (q.id) {
        const id = slug(q.id);
        const d = await pipe([['HGET', 'events', id], ['GET', 'event:' + id + ':data']]);
        if (!(d[0] && d[0].result)) { res.status(404).json({ error: 'no such event: ' + id }); return; }
        const meta = parseJSON(d[0].result, null);
        if (!gateOk(meta, q.code, q.v)) { res.status(200).json(lockedReply(id, meta)); return; }
        res.status(200).json(withPayload({ id, meta: publicMeta(meta) }, parseJSON(d[1] && d[1].result, null)));
        return;
      }
      // list metas + active pointer (no heavy data blobs, no passcodes)
      const o = await pipe([['HGETALL', 'events'], ['GET', 'active']]);
      const raw = o[0] && o[0].result;
      const events = [];
      if (Array.isArray(raw)) { for (let i = 0; i < raw.length; i += 2) events.push(parseJSON(raw[i + 1], { id: raw[i] })); }
      else if (raw && typeof raw === 'object') { for (const k in raw) events.push(parseJSON(raw[k], { id: k })); }
      events.sort((a, b) => String(b.id).localeCompare(String(a.id)));
      res.status(200).json({ active: (o[1] && o[1].result) || null, events: events.map(publicMeta) });
      return;
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      if (ADMIN_TOKEN && (req.headers['x-admin-token'] || '') !== ADMIN_TOKEN && String(body.adminCode || '') !== ADMIN_TOKEN) { res.status(401).json({ error: 'bad admin code' }); return; }

      if (body.delete) {
        const id = slug(body.delete);
        const cmds = [['HDEL', 'events', id], ['DEL', 'event:' + id + ':data', ...LIVE_KEYS.map((k) => id + ':' + k)]];
        // if the deleted event was active, clear the pointer
        const cur = await pipe([['GET', 'active']]);
        if ((cur[0] && cur[0].result) === id) cmds.push(['DEL', 'active']);
        await pipe(cmds);
        res.status(200).json({ ok: true, id });
        return;
      }

      // change (or clear) an event's gate passcode without re-uploading it
      if (body.setGateCode !== undefined) {
        const id = slug(body.id || '');
        if (!id) { res.status(400).json({ error: 'missing event id' }); return; }
        const cur = await pipe([['HGET', 'events', id]]);
        const meta = parseJSON(cur[0] && cur[0].result, null);
        if (!meta) { res.status(404).json({ error: 'no such event: ' + id }); return; }
        // An encrypted event's passcode IS its decryption key, and the server
        // has no plaintext to re-encrypt — the starter must re-upload.
        if (meta.enc || meta.verifier) {
          res.status(409).json({ error: '此活動已加密,更改密碼需在系統首頁以新密碼重新上載 · encrypted event: re-upload from the starter with the new passcode' });
          return;
        }
        const code = String(body.setGateCode || '');
        if (code) meta.gateCode = code; else delete meta.gateCode;
        await pipe([['HSET', 'events', id, JSON.stringify(meta)]]);
        res.status(200).json({ ok: true, id, locked: !!code });
        return;
      }

      if (body.active !== undefined) {
        const id = slug(body.active);
        // only allow switching to an event that exists
        const ex = await pipe([['HEXISTS', 'events', id]]);
        if (!(ex[0] && ex[0].result)) { res.status(404).json({ error: 'no such event: ' + id }); return; }
        await pipe([['SET', 'active', id]]);
        res.status(200).json({ ok: true, active: id });
        return;
      }

      // upsert
      const id = slug(body.id || (body.meta && (body.meta.id || body.meta.event)) || '');
      if (!id) { res.status(400).json({ error: 'missing event id' }); return; }
      const blob = body.enc || body.data;
      if (!blob || typeof blob !== 'object') { res.status(400).json({ error: 'missing data payload' }); return; }
      const meta = Object.assign({}, body.meta || {}, { id });
      const cmds = [
        ['HSET', 'events', id, JSON.stringify(meta)],
        ['SET', 'event:' + id + ':data', JSON.stringify(blob)],
      ];
      if (body.setActive) cmds.push(['SET', 'active', id]);
      await pipe(cmds);
      res.status(200).json({ ok: true, id, active: body.setActive ? id : undefined });
      return;
    }

    res.status(405).end();
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
