/**
 * Prize-Giving Console — Google Apps Script backend (full live sync).
 *
 * This file + one HTML file named "Console" (paste console.html into it) is
 * the ENTIRE deployment. Deploy as a Web app ("Execute as: Me" · "Who has
 * access: Anyone") and the /exec URL is both the console your staff open AND
 * the JSON API the pages talk to.
 *
 * HTTP contract (clones the Vercel api/ endpoints, addressed by ?api=):
 *   GET  {exec}?api=ping                    -> { ok, version, nEvents }
 *   GET  {exec}?api=state&r=1[&e=ID]        -> { rev, active }
 *   GET  {exec}?api=state[&e=ID]            -> { rev, active, shared }
 *   POST {exec}?api=state   {e, ops:[...]}  -> { rev }
 *   POST {exec}?api=state   {e, reset:1}    -> { rev }
 *   GET  {exec}?api=events                  -> { active, events:[meta...] }
 *   GET  {exec}?api=events&active=1         -> { id, meta, data } | { id:null }
 *   GET  {exec}?api=events&id=X             -> { id, meta, data }
 *   POST {exec}?api=events  {adminCode, id, meta, data, setActive?}
 *   POST {exec}?api=events  {adminCode, active:id}
 *   POST {exec}?api=events  {adminCode, id, setGateCode:'…'}   ('' clears it)
 *   POST {exec}?api=events  {adminCode, delete:id}
 *   GET  {exec}                             -> the console (HTML)
 *
 * POST bodies are JSON strings sent as text/plain (CORS-simple; no preflight,
 * which Apps Script cannot answer).
 *
 * Storage: a Google Spreadsheet ("Prize-Giving Console DB") is created
 * automatically on first write and remembered in Script Properties. Open it
 * any time to inspect or back up your data. CacheService sits in front for
 * fast polls; LockService serialises writes.
 */

// ======================= EDIT THIS ONE LINE =======================
// The admin code required for event writes (upload / switch / delete).
// The starter page asks you for it when you upload an event.
var ADMIN_CODE = 'change-me';
// ==================================================================

var DB_NAME = 'Prize-Giving Console DB';
var VERSION = '1';
var LIVE_MAPS = ['prep', 'status', 'signin', 'lined', 'photo', 'ack'];
var CHUNK = 45000;      // chars per data-sheet cell
var CACHE_TTL = 21600;  // 6 h
var CACHE_CHUNK = 90000;

/* ---------------- routing ---------------- */

function doGet(e) {
  var api = e && e.parameter && e.parameter.api;
  try {
    if (api === 'ping') return json_(ping_());
    if (api === 'state') return json_(stateGet_(e.parameter));
    if (api === 'events') return json_(eventsGet_(e.parameter));
    return serveConsole_();
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var api = e && e.parameter && e.parameter.api;
  var body = {};
  try { body = JSON.parse(e.postData && e.postData.contents || '{}'); } catch (err) {}
  try {
    if (api === 'state') return json_(statePost_(body));
    if (api === 'events') return json_(eventsPost_(body));
    return json_({ error: 'unknown api' });
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function serveConsole_() {
  var html;
  try {
    html = HtmlService.createHtmlOutputFromFile('Console').getContent();
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<h2>Console file missing</h2><p>In the Apps Script editor press <b>+</b> → HTML, ' +
      'name the file <b>Console</b>, and paste the whole of console.html into it. 請於編輯器加入名為 Console 的 HTML 檔並貼上 console.html 全文。</p>');
  }
  var cfg = JSON.stringify({ mode: 'gas', apiBase: ScriptApp.getService().getUrl(), pollMs: 5000 });
  html = html.replace(/\/\*__CONFIG__\*\/[\s\S]*?\/\*__CONFIG__\*\//, '/*__CONFIG__*/' + cfg + '/*__CONFIG__*/');
  return HtmlService.createHtmlOutput(html)
    .setTitle('Prize-Giving Console')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

function ping_() {
  return { ok: true, version: VERSION, nEvents: listEvents_().length };
}

/* ---------------- storage plumbing ---------------- */

function db_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('DB_ID');
  var ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(DB_NAME);
    props.setProperty('DB_ID', ss.getId());
  }
  ['events', 'data', 'live', 'config'].forEach(function (n) {
    if (!ss.getSheetByName(n)) ss.insertSheet(n);
  });
  var first = ss.getSheetByName('Sheet1'); // the default empty sheet
  if (first && ss.getSheets().length > 4) ss.deleteSheet(first);
  return ss;
}

function sheet_(name) { return db_().getSheetByName(name); }

function rows_(sh) {
  var lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 1 || lc < 1) return [];
  return sh.getRange(1, 1, lr, lc).getValues();
}

function slug_(v) {
  return String(v == null ? '' : v).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

var cache_ = CacheService.getScriptCache();

function cacheGetChunked_(key) {
  var n = cache_.get(key + ':#');
  if (n == null) return null;
  var parts = [];
  for (var i = 0; i < Number(n); i++) {
    var p = cache_.get(key + ':' + i);
    if (p == null) return null;
    parts.push(p);
  }
  return parts.join('');
}

function cachePutChunked_(key, str) {
  var kv = {};
  var n = Math.ceil(str.length / CACHE_CHUNK) || 1;
  kv[key + ':#'] = String(n);
  for (var i = 0; i < n; i++) kv[key + ':' + i] = str.substr(i * CACHE_CHUNK, CACHE_CHUNK);
  cache_.putAll(kv, CACHE_TTL);
}

function cacheDropChunked_(key) {
  var n = cache_.get(key + ':#');
  var keys = [key + ':#'];
  for (var i = 0; i < Number(n || 0); i++) keys.push(key + ':' + i);
  cache_.removeAll(keys);
}

/* ---------------- events ---------------- */

function listEvents_() {
  var out = [];
  rows_(sheet_('events')).forEach(function (r) {
    if (!r[0]) return;
    try { out.push(JSON.parse(r[1])); } catch (err) { out.push({ id: String(r[0]) }); }
  });
  out.sort(function (a, b) { return String(b.id).localeCompare(String(a.id)); });
  return out;
}

function getActive_() {
  var v = cache_.get('active');
  if (v != null) return v || null;
  var found = '';
  rows_(sheet_('config')).forEach(function (r) { if (r[0] === 'active') found = String(r[1] || ''); });
  cache_.put('active', found, CACHE_TTL);
  return found || null;
}

function setActive_(id) {
  var sh = sheet_('config');
  var vals = rows_(sh);
  for (var i = 0; i < vals.length; i++) {
    if (vals[i][0] === 'active') { sh.getRange(i + 1, 2).setValue(id); cache_.put('active', id, CACHE_TTL); return; }
  }
  sh.appendRow(['active', id]);
  cache_.put('active', id, CACHE_TTL);
}

function readEventData_(id) {
  var cached = cacheGetChunked_('boot:' + id);
  if (cached != null) { try { return JSON.parse(cached); } catch (err) {} }
  var meta = null;
  rows_(sheet_('events')).forEach(function (r) {
    if (String(r[0]) === id) { try { meta = JSON.parse(r[1]); } catch (err) { meta = { id: id }; } }
  });
  if (!meta) return null;
  var chunks = [];
  rows_(sheet_('data')).forEach(function (r) {
    if (String(r[0]) === id) chunks.push([Number(r[1]) || 0, String(r[2] || '')]);
  });
  chunks.sort(function (a, b) { return a[0] - b[0]; });
  var dataStr = chunks.map(function (c) { return c[1]; }).join('');
  var data = null;
  try { data = JSON.parse(dataStr); } catch (err) {}
  var payload = { id: id, meta: meta, data: data };
  cachePutChunked_('boot:' + id, JSON.stringify(payload));
  return payload;
}

function writeEventData_(id, meta, data) {
  var evSh = sheet_('events');
  var vals = rows_(evSh);
  var metaStr = JSON.stringify(meta);
  var found = false;
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === id) { evSh.getRange(i + 1, 2, 1, 2).setValues([[metaStr, new Date()]]); found = true; break; }
  }
  if (!found) evSh.appendRow([id, metaStr, new Date()]);
  var dataSh = sheet_('data');
  deleteRowsWhere_(dataSh, function (r) { return String(r[0]) === id; });
  var str = JSON.stringify(data);
  var rowsOut = [];
  for (var j = 0, seq = 0; j < str.length; j += CHUNK, seq++) rowsOut.push([id, seq, str.substr(j, CHUNK)]);
  if (rowsOut.length) dataSh.getRange(dataSh.getLastRow() + 1, 1, rowsOut.length, 3).setValues(rowsOut);
  cachePutChunked_('boot:' + id, JSON.stringify({ id: id, meta: meta, data: data }));
}

function deleteRowsWhere_(sh, pred) {
  var vals = rows_(sh);
  for (var i = vals.length - 1; i >= 0; i--) {
    if (vals[i][0] !== '' && pred(vals[i])) sh.deleteRow(i + 1);
  }
}

// The gate is enforced HERE, on the server, holding as little as possible:
//   * an END-TO-END ENCRYPTED event arrives as {enc}, so student names never
//     reach this script or its spreadsheet — only a browser with the passcode
//     can read them. meta.verifier is a PBKDF2 hash under a published salt:
//     enough to reject a wrong passcode, useless for decryption.
//   * a legacy plaintext event still carries meta.gateCode.
// Neither is ever echoed back to a client.
function publicMeta_(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  var out = {};
  for (var k in meta) if (k !== 'gateCode' && k !== 'verifier') out[k] = meta[k];
  out.locked = !!(meta.gateCode || meta.verifier);
  return out;
}
function gateOk_(meta, code, verifier) {
  if (meta && meta.verifier) return String(verifier || '') === String(meta.verifier);
  var want = String((meta && meta.gateCode) || '');
  return !want || String(code || '') === want;
}
// an encrypted event answers as { enc: … }; a plaintext one as { data: … }
function withPayload_(reply, blob) {
  if (blob && blob.ct && blob.salt) reply.enc = blob;
  else reply.data = publicData_(blob);
  return reply;
}
function lockedReply_(id, meta) {
  return { id: id, locked: true, meta: {
    event: (meta && meta.event) || '', school: (meta && meta.school) || '',
    locked: true } };
}
// belt-and-braces: never let a stored passcode ride back out inside the blob
function publicData_(data) {
  if (data && data.meta && data.meta.gateCode !== undefined) delete data.meta.gateCode;
  return data;
}

function eventsGet_(q) {
  q = q || {};
  if (q.active === '1' || q.active === 1) {
    var id = getActive_();
    if (!id) return { id: null };
    var ev = readEventData_(id);
    if (!ev) return { id: null };
    if (!gateOk_(ev.meta, q.code, q.v)) return lockedReply_(id, ev.meta);
    return withPayload_({ id: ev.id, meta: publicMeta_(ev.meta) }, ev.data);
  }
  if (q.id) {
    var one = readEventData_(slug_(q.id));
    if (!one) return { error: 'no such event: ' + slug_(q.id) };
    if (!gateOk_(one.meta, q.code, q.v)) return lockedReply_(one.id, one.meta);
    return withPayload_({ id: one.id, meta: publicMeta_(one.meta) }, one.data);
  }
  var list = listEvents_();
  for (var i = 0; i < list.length; i++) list[i] = publicMeta_(list[i]);
  return { active: getActive_(), events: list };
}

function eventsPost_(body) {
  if (String(body.adminCode || '') !== ADMIN_CODE) return { error: 'bad admin code' };
  return withLock_(function () {
    if (body['delete']) {
      var id = slug_(body['delete']);
      deleteRowsWhere_(sheet_('events'), function (r) { return String(r[0]) === id; });
      deleteRowsWhere_(sheet_('data'), function (r) { return String(r[0]) === id; });
      deleteRowsWhere_(sheet_('live'), function (r) { return String(r[0]) === id; });
      cacheDropChunked_('boot:' + id);
      cache_.removeAll(['live:' + id, 'rev:' + id]);
      if (getActive_() === id) setActive_('');
      return { ok: true, id: id };
    }
    // change (or clear) an event's gate passcode without re-uploading it
    if (body.setGateCode !== undefined) {
      var gid = slug_(body.id || '');
      if (!gid) return { error: 'missing event id' };
      var ev2 = readEventData_(gid);
      if (!ev2) return { error: 'no such event: ' + gid };
      var m2 = ev2.meta || {};
      if (m2.enc || m2.verifier) {
        return { error: '此活動已加密,更改密碼需在系統首頁以新密碼重新上載 · encrypted event: re-upload from the starter with the new passcode' };
      }
      var code = String(body.setGateCode || '');
      if (code) m2.gateCode = code; else delete m2.gateCode;
      writeEventData_(gid, m2, ev2.data);
      return { ok: true, id: gid, locked: !!code };
    }

    if (body.active !== undefined) {
      var aid = slug_(body.active);
      var exists = listEvents_().some(function (m) { return String(m.id) === aid; });
      if (!exists) return { error: 'no such event: ' + aid };
      setActive_(aid);
      return { ok: true, active: aid };
    }
    var uid = slug_(body.id || (body.meta && (body.meta.id || body.meta.event)) || '');
    if (!uid) return { error: 'missing event id' };
    var blob = body.enc || body.data;
    if (!blob || typeof blob !== 'object') return { error: 'missing data payload' };
    var meta = body.meta || {};
    meta.id = uid;
    writeEventData_(uid, meta, blob);
    if (body.setActive) setActive_(uid);
    return { ok: true, id: uid, active: body.setActive ? uid : undefined };
  });
}

/* ---------------- live state ---------------- */

function liveDefaults_() {
  return { now: 0, started: null, prep: {}, status: {}, signin: {}, lined: {}, photo: {}, ack: {} };
}

function readLive_(id) {
  var cached = cache_.get('live:' + id);
  if (cached != null) { try { return JSON.parse(cached); } catch (err) {} }
  var shared = liveDefaults_();
  rows_(sheet_('live')).forEach(function (r) {
    if (String(r[0]) !== id) return;
    var k = String(r[1]);
    var v = null;
    try { v = JSON.parse(String(r[2])); } catch (err) { v = r[2]; }
    if (k === 'now') shared.now = Number(v) || 0;
    else if (k === 'started') shared.started = v == null ? null : Number(v);
    else if (LIVE_MAPS.indexOf(k) >= 0) shared[k] = (v && typeof v === 'object') ? v : {};
  });
  cache_.put('live:' + id, JSON.stringify(shared), CACHE_TTL);
  return shared;
}

function revOf_(id) {
  var v = cache_.get('rev:' + id);
  if (v != null) return Number(v) || 0;
  var rev = 0;
  rows_(sheet_('live')).forEach(function (r) { if (String(r[0]) === id && String(r[1]) === 'rev') rev = Number(r[2]) || 0; });
  cache_.put('rev:' + id, String(rev), CACHE_TTL);
  return rev;
}

function writeLiveRows_(id, entries) { // entries: {key: jsonString}
  var sh = sheet_('live');
  var vals = rows_(sh);
  var pos = {}; // key -> row index (1-based)
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === id) pos[String(vals[i][1])] = i + 1;
  }
  Object.keys(entries).forEach(function (k) {
    if (pos[k]) sh.getRange(pos[k], 3).setValue(entries[k]);
    else sh.appendRow([id, k, entries[k]]);
  });
}

function resolveId_(explicit) {
  return slug_(explicit) || getActive_() || 'default';
}

function stateGet_(q) {
  q = q || {};
  var id = resolveId_(q.e);
  var active = getActive_();
  if (q.r === '1' || q.r === 1) return { rev: revOf_(id), active: active };
  return { rev: revOf_(id), active: active, shared: readLive_(id) };
}

function statePost_(body) {
  var id = resolveId_(body.e);
  return withLock_(function () {
    var shared = readLive_(id);
    if (body.reset) shared = liveDefaults_();
    var ops = Array.isArray(body.ops) ? body.ops : [];
    ops.forEach(function (op) {
      if (op.m === 'now') shared.now = Number(op.v) || 0;
      else if (op.m === 'started') shared.started = op.v == null ? null : Number(op.v);
      else if (LIVE_MAPS.indexOf(op.m) >= 0) {
        if (op.v == null) delete shared[op.m][String(op.k)];
        else shared[op.m][String(op.k)] = op.v;
      }
    });
    var rev = revOf_(id) + 1;
    var entries = { now: JSON.stringify(shared.now), started: JSON.stringify(shared.started), rev: String(rev) };
    LIVE_MAPS.forEach(function (m) { entries[m] = JSON.stringify(shared[m]); });
    writeLiveRows_(id, entries);
    cache_.put('live:' + id, JSON.stringify(shared), CACHE_TTL);
    cache_.put('rev:' + id, String(rev), CACHE_TTL);
    return { rev: rev };
  });
}
