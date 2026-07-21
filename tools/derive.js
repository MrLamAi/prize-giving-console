/* derive.js — parse + derive the Prize-Giving console DATA from spreadsheet sheets.
 *
 * Schema v2. Dependency-free. Usable in the browser (window.PGDerive) and in
 * Node (module.exports).
 *
 * Input `sheets`: a map of sheetName -> array-of-rows, where each row is an
 * array of cell values (row 0 = header). This matches SheetJS
 * `sheet_to_json(ws, {header:1})`. Sheet names are matched tolerantly
 * (case/space-insensitive, EN + 繁中 aliases):
 *   Config 設定 · Awards 獎項 · Roster 名單 (also: Recipients) · Photos 相片
 * Unknown sheets and unknown columns are ignored — that is the
 * forward-compatibility mechanism. A legacy `StaffAwards` sheet is
 * auto-converted into read-out awards + Roster rows. A v1 workbook (sheet
 * "LKT", no SCHEMA_VERSION) is rejected with a guided migration error.
 *
 * Every column is read by HEADER NAME with tolerant matching — never by
 * position. See ALIASES below for the exact contract.
 *
 * Recipient kind is inferred per Roster row:
 *   Class AND ClassNo filled  -> student (full ops tracking)
 *   Class AND ClassNo blank   -> "others" recipient (read-out only)
 *   exactly one filled        -> error (almost certainly a typo)
 *
 * `overrides` (admin/starter form values that win over Config):
 *   { id, school, event, date, seatsPerRow, totalRows, gateCode }
 *
 * Returns { data, qa }:
 *   data = the console DATA shape { meta, items[], students[] }
 *   qa   = { errors: [string], warnings: [string], stats: {} }
 * Errors block saving; warnings are advisory.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PGDerive = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SCHEMA_MAJOR = 2;

  // ---------- tiny helpers ----------
  function s(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) return String(Math.trunc(v));
    return String(v).trim();
  }
  function toInt(v) {
    if (typeof v === 'number' && isFinite(v)) return Math.trunc(v);
    if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Math.trunc(Number(v));
    return null;
  }
  function rows(sheet) { return Array.isArray(sheet) ? sheet : []; }
  function cell(r, i) { return (r && i !== undefined && i !== -1 && i < r.length) ? r[i] : undefined; }
  function normKey(v) { return s(v).toLowerCase().replace(/[\s._\-:]+/g, ''); }
  function normHeader(v) {
    return s(v).toLowerCase().replace(/[.:：]+$/g, '').replace(/\s+/g, ' ').trim();
  }
  function normEnum(v) { return s(v).toLowerCase().replace(/[^a-z0-9一-鿿]+/g, ''); }
  function truthy(v) {
    var t = normEnum(v);
    return t === 'y' || t === 'yes' || t === '1' || t === 'true' || t === '是' || t === '✓' || s(v) === '✓' || s(v) === '√';
  }

  // ---------- sheet name resolution ----------
  var SHEET_ALIASES = {
    Config: ['config', '設定', 'settings'],
    Awards: ['awards', 'award', '獎項', 'rundown'],
    Roster: ['roster', 'recipients', 'namelist', 'names', '名單', '得獎名單'],
    Photos: ['photos', 'photobatches', 'photo', '相片', '拍照'],
    StaffAwards: ['staffawards', 'staff', '教職員'],
  };
  function resolveSheets(sheets) {
    var out = {}, rawNames = Object.keys(sheets || {});
    rawNames.forEach(function (name) {
      var k = normKey(name);
      Object.keys(SHEET_ALIASES).forEach(function (canon) {
        if (out[canon] !== undefined) return;
        if (SHEET_ALIASES[canon].indexOf(k) >= 0) out[canon] = sheets[name];
      });
    });
    out._hasLKT = rawNames.some(function (n) { return normKey(n) === 'lkt'; });
    if (out._hasLKT && out.Roster === undefined) out._lktRows = sheets[rawNames.filter(function (n) { return normKey(n) === 'lkt'; })[0]];
    return out;
  }

  // ---------- column resolution (header-name based, never positional) ----------
  // Aliases are matched against normHeader(cell); a header like
  // "Class / 班別" also matches per '/'-separated segment.
  var ALIASES = {
    Roster: {
      award: ['award', 'awardid', 'award id', 'item', 'id', '獎項', '獎項編號', 'prize'],
      cls: ['class', '班別', '班'],
      no: ['classno', 'class no', 'no', 'student no', 'class number', '學號'],
      name: ['name', 'student name', 'full name', '姓名', '中文姓名'],
      eng: ['englishname', 'english name', 'eng name', 'english', '英文姓名'],
      sid: ['studentid', 'student id', 'strn', '學生編號'],
      seat: ['seat', 'seat no', 'seat number', '座位', '座位編號'],
      rep: ['rep', 'onstage', 'on stage', '上台', '代表', 'representative'],
      sub: ['subcategory', 'sub-category', 'sub category', 'sub', 'award sub-category', '組別', '細項', 'prize category 2'],
      remark: ['remark', 'remarks', 'award remark', 'detail', '備註', 'years', 'years of service', '年資', 'prize category 3'],
      teacher: ['teacher', 'teacher-in-charge', 'teacher in charge', '負責老師', '老師'],
      order: ['order', '次序', 'seq', 'sequence'],
      awardname: ['awardname', 'award name', 'award category', 'category', '獎項名稱', 'prize category 1'],
      presenter: ['presenter', 'presented by', 'presentedby', '頒獎嘉賓'],
    },
    Awards: {
      id: ['awardid', 'award id', 'item', 'id', '編號', '獎項編號'],
      name: ['name', 'award', 'displayname', 'display name', 'award name', '獎項名稱', '名稱', '獎項'],
      group: ['group', '組'],
      groupTitle: ['grouptitle', 'group title', '組別標題'],
      presenter: ['presenter', 'presented by', 'presentedby', '頒獎嘉賓'],
      teachers: ['teachers', 'teacher', 'teacher-in-charge', 'teacher in charge', '負責老師'],
      photoStrategy: ['photostrategy', 'photo strategy', 'photos', '拍照方式', '拍照'],
      classesPerPhoto: ['classesperphoto', 'classes per photo', '每張相班數'],
      reps: ['reps', 'rep mode', '上台人數', '上台', 'representatives'],
    },
    Photos: {
      award: ['award', 'awardid', 'award id', 'item', 'id', '獎項', '獎項編號'],
      photo: ['photo', 'photo no', 'photo #', '相片', '第幾張相'],
      cls: ['class', '班別'],
      no: ['classno', 'class no', 'no', '學號'],
      label: ['label', '標籤', 'caption'],
    },
  };

  function mapCols(headerRow, table, sheetLabel, qa) {
    var aliases = ALIASES[table];
    var col = {}, seen = {}, unknown = [];
    (headerRow || []).forEach(function (h, idx) {
      var raw = normHeader(h);
      if (!raw) return;
      var candidates = [raw].concat(raw.split('/').map(function (p) { return p.trim(); }).filter(Boolean));
      var matched = null;
      Object.keys(aliases).some(function (canon) {
        var hit = candidates.some(function (c) { return aliases[canon].indexOf(c) >= 0; });
        if (hit) { matched = canon; return true; }
        return false;
      });
      if (matched) {
        if (col[matched] !== undefined) {
          if (!seen[matched]) { qa.warnings.push(sheetLabel + ': duplicate column "' + s(h) + '" — the first occurrence is used.'); seen[matched] = 1; }
        } else col[matched] = idx;
      } else unknown.push(s(h));
    });
    return { col: col, unknown: unknown };
  }

  // sort helper: (order nulls-last, then original row index)
  function byOrder(rs) {
    return rs.slice().sort(function (a, b) {
      var an = a.order == null, bn = b.order == null;
      if (an !== bn) return an ? 1 : -1;
      if (!an && a.order !== b.order) return a.order - b.order;
      return (a._idx || 0) - (b._idx || 0);
    });
  }

  function formOf(cls) {
    var m = String(cls || '').match(/^\d+/);
    if (m) return m[0];
    return String(cls || '').charAt(0);
  }

  // simple did-you-mean: awards whose id or name contains / is contained by the value
  function suggest(val, awards) {
    var v = normEnum(val);
    var hits = [];
    awards.forEach(function (a) {
      var idn = normEnum(a.id), nmn = normEnum(a.name);
      if (!v) return;
      if (idn.indexOf(v) >= 0 || v.indexOf(idn) >= 0 || nmn.indexOf(v) >= 0 || v.indexOf(nmn) >= 0) hits.push(a);
    });
    if (!hits.length) hits = awards.slice(0, 3);
    return hits.slice(0, 3).map(function (a) { return '"' + a.name + '" (' + a.id + ')'; }).join(', ');
  }

  // =========================================================================
  function derive(sheetsIn, overrides) {
    overrides = overrides || {};
    var qa = { errors: [], warnings: [], stats: {} };
    var err = function (m) { qa.errors.push(m); };
    var warn = function (m) { qa.warnings.push(m); };

    var sh = resolveSheets(sheetsIn || {});

    // ---------- v1 fingerprint ----------
    if (sh.Roster === undefined && sh._hasLKT) {
      err('This looks like a v1 workbook (sheet "LKT" found). The v2 layout is different — download the current sample workbook, copy your data into its Roster/Awards sheets, and upload that instead.');
      return { data: null, qa: qa };
    }

    // ---------- Config ----------
    var KNOWN_KEYS = { SCHEMA_VERSION: 1, SCHOOL: 1, EVENT: 1, DATE: 1, EVENT_ID: 1, SEATS_PER_ROW: 1, TOTAL_ROWS: 1, GATE_CODE: 1 };
    var INT_KEYS = { SEATS_PER_ROW: 1, TOTAL_ROWS: 1 };
    var cfgRows = rows(sh.Config);
    var cfg = {}, unknownCfg = [];
    for (var i = 1; i < cfgRows.length; i++) {
      var k = s(cell(cfgRows[i], 0)).toUpperCase().replace(/\s+/g, '_');
      if (!k) continue;
      if (!(k in KNOWN_KEYS)) { if (unknownCfg.indexOf(k) < 0) unknownCfg.push(k); continue; }
      if (cfg[k] !== undefined) warn('Config: key ' + k + ' appears twice — the last value wins.');
      cfg[k] = cell(cfgRows[i], 1);
      if (INT_KEYS[k] && s(cfg[k]) !== '' && toInt(cfg[k]) === null) err('Config ' + k + ' must be a number — got "' + s(cfg[k]) + '".');
    }
    if (unknownCfg.length) warn('Config: unknown key(s) ignored: ' + unknownCfg.join(', ') + '.');

    var rosterRaw = rows(sh.Roster !== undefined ? sh.Roster : sh._lktRows);
    var awardsRaw = rows(sh.Awards);
    var csvMode = (sh.Config === undefined && sh.Awards === undefined && rosterRaw.length > 1);

    // ---------- schema version ----------
    var verRaw = s(cfg.SCHEMA_VERSION);
    var schemaVersion = SCHEMA_MAJOR;
    if (verRaw) {
      var vm = verRaw.match(/^v?(\d+)/i);
      var major = vm ? Number(vm[1]) : NaN;
      if (!vm || isNaN(major)) err('Config SCHEMA_VERSION "' + verRaw + '" is not understood — expected ' + SCHEMA_MAJOR + '.');
      else if (major > SCHEMA_MAJOR) { err('This workbook is schema version ' + major + ' but this console reads version ' + SCHEMA_MAJOR + ' — update the console, or re-export the workbook.'); return { data: null, qa: qa }; }
      else schemaVersion = major;
    } else if (!csvMode && sh.Config !== undefined) {
      warn('Config has no SCHEMA_VERSION — assuming ' + SCHEMA_MAJOR + '.');
    }
    if (sh.Config === undefined && !csvMode) warn('No Config sheet found — using form settings / defaults.');

    var pick = function (ovKey, cfgKey, dflt) {
      if (overrides[ovKey] !== undefined && overrides[ovKey] !== null && overrides[ovKey] !== '') return overrides[ovKey];
      if (cfg[cfgKey] !== undefined && cfg[cfgKey] !== null && s(cfg[cfgKey]) !== '') return cfg[cfgKey];
      return dflt;
    };
    var seatsPerRow = toInt(pick('seatsPerRow', 'SEATS_PER_ROW', 18)) || 18;
    var totalRowsCfg = toInt(pick('totalRows', 'TOTAL_ROWS', 0)) || 0;
    var school = s(pick('school', 'SCHOOL', ''));
    var event = s(pick('event', 'EVENT', ''));
    var date = s(pick('date', 'DATE', ''));
    var gateCode = s(pick('gateCode', 'GATE_CODE', ''));
    var eventId = s(pick('id', 'EVENT_ID', ''));
    if (!school && !csvMode) warn('Config SCHOOL is blank — the console header will have no school name.');

    // ---------- Awards (the ceremony rundown) ----------
    // Each award: { id, name, group, groupTitle, presenter, teachers[], strategy,
    //   classesPerPhoto, repMode:'all'|'personal'|'delegate', repN, rowNum }
    var awards = [];          // rundown order
    var awardById = {};       // normEnum(id) -> award
    var awardByName = {};     // normEnum(name) -> award
    var VALID_STRATEGIES = { single: 'single', bysub: 'by-sub', bysubcategory: 'by-sub', byform: 'by-form', batches: 'batches', explicit: 'batches', custom: 'batches' };

    function addAward(a) {
      var kid = normEnum(a.id), knm = normEnum(a.name);
      if (kid && awardById[kid]) { err('Awards: AwardID "' + a.id + '" is defined twice (rows ' + awardById[kid].rowNum + ' and ' + a.rowNum + ').'); return awardById[kid]; }
      awards.push(a);
      if (kid) awardById[kid] = a;
      if (knm && !awardByName[knm]) awardByName[knm] = a;
      return a;
    }

    if (awardsRaw.length > 1) {
      var am = mapCols(awardsRaw[0], 'Awards', 'Awards', qa);
      var ac = am.col;
      if (ac.name === undefined && ac.id === undefined) err('Awards sheet is missing both an "AwardID" and a "Name" column — at least one is required (accepted names: AwardID/Item/Id, Name/Award/獎項名稱).');
      for (var ar = 1; ar < awardsRaw.length; ar++) {
        var arow = awardsRaw[ar];
        var aid = s(cell(arow, ac.id));
        var anm = s(cell(arow, ac.name));
        if (!aid && !anm) continue; // blank row
        if (!aid) aid = String(awards.length + 1);
        if (awardById[normEnum(aid)] && !s(cell(arow, ac.id))) aid = 'A' + (awards.length + 1);
        if (!anm) anm = aid;
        var stratRaw = s(cell(arow, ac.photoStrategy));
        var strat = 'single';
        if (stratRaw) {
          var sk = normEnum(stratRaw);
          if (VALID_STRATEGIES[sk]) strat = VALID_STRATEGIES[sk];
          else err('Awards row ' + (ar + 1) + ' ("' + anm + '"): unknown PhotoStrategy "' + stratRaw + '". Use single, by-sub, by-form or batches.');
        }
        var repsRaw = s(cell(arow, ac.reps));
        var repMode = 'all', repN = null;
        if (repsRaw) {
          var rk = normEnum(repsRaw);
          if (rk === 'all' || rk === '全部' || rk === '全體' || rk === '全體上台') repMode = 'all';
          else if (rk === 'personal' || rk === '本人' || rk === '必須本人') repMode = 'personal';
          else if (toInt(repsRaw) !== null && toInt(repsRaw) > 0) { repMode = 'delegate'; repN = toInt(repsRaw); }
          else warn('Awards row ' + (ar + 1) + ' ("' + anm + '"): Reps value "' + repsRaw + '" not understood — treating as "all walk". Use all, personal, or a number.');
        }
        var teachers = s(cell(arow, ac.teachers)).split(/[,;、]+/).map(function (t) { return t.trim(); }).filter(Boolean);
        var grp = s(cell(arow, ac.group)) || (aid.indexOf('.') > 0 ? aid.split('.')[0] : aid);
        addAward({
          id: aid, name: anm, group: grp,
          groupTitle: s(cell(arow, ac.groupTitle)),
          presenter: s(cell(arow, ac.presenter)),
          teachers: teachers, strategy: strat,
          classesPerPhoto: toInt(cell(arow, ac.classesPerPhoto)),
          repMode: repMode, repN: repN, rowNum: ar + 1,
        });
      }
    } else if (!csvMode) {
      warn('No Awards sheet — awards are created from the Roster\'s award names, in first-appearance order.');
    }

    // group titles: first non-blank per group wins
    var groupTitles = {};
    awards.forEach(function (a) { if (a.groupTitle && !groupTitles[a.group]) groupTitles[a.group] = a.groupTitle; });

    // ---------- legacy StaffAwards sheet: auto-convert ----------
    var staffRosterRows = []; // synthetic others-rows appended to the roster
    var staffRaw = rows(sh.StaffAwards);
    if (staffRaw.length > 1) {
      warn('StaffAwards sheet found — schema v2 has no StaffAwards sheet. It was converted automatically: each Segment became a read-out award and each Recipient became a Roster row with no class. Next time put staff straight into Roster.');
      var lastSeg = null;
      for (var sr = 1; sr < staffRaw.length; sr++) {
        var srow = staffRaw[sr];
        var seg = s(cell(srow, 0)).split(/\s+/)[0];
        var awardNm = s(cell(srow, 1)), pres = s(cell(srow, 2)), title = s(cell(srow, 3));
        var recip = s(cell(srow, 5)) || s(cell(srow, 4));
        var years = s(cell(srow, 6));
        if (!seg && !recip) continue;
        seg = seg || lastSeg; lastSeg = seg;
        if (seg && !awardById[normEnum(seg)]) {
          addAward({
            id: seg, name: awardNm || seg, group: seg, groupTitle: '',
            presenter: pres + (title ? ' (' + title + ')' : ''), teachers: [],
            strategy: 'single', classesPerPhoto: null, repMode: 'all', repN: null, rowNum: 'StaffAwards',
          });
        }
        if (recip) staffRosterRows.push({ award: seg, name: recip, remark: years ? years + ' years' : '' });
      }
    }

    // ---------- Roster ----------
    if (rosterRaw.length < 2 && !staffRosterRows.length) {
      err('Roster sheet is missing or has no data rows. One row per recipient per award is required.');
      return { data: null, qa: qa };
    }
    var rm = mapCols(rosterRaw[0] || [], 'Roster', 'Roster', qa);
    var rc = rm.col;
    if (rosterRaw.length > 1) {
      if (rc.award === undefined && rc.awardname === undefined) err('Roster is missing the required "Award" column (accepted names: ' + ALIASES.Roster.award.slice(0, 4).join(', ') + ' …).');
      if (rc.name === undefined) err('Roster is missing the required "Name" column (accepted names: ' + ALIASES.Roster.name.slice(0, 4).join(', ') + ' …).');
    }
    if (qa.errors.length) return { data: null, qa: qa };

    // Resolve an Award reference: exact id -> "id — name" combo -> exact name.
    var badRefs = {};
    function resolveAward(val, rowNum, fallbackName) {
      var v = s(val);
      if (!v && fallbackName) v = fallbackName;
      if (!v) return null;
      var kv = normEnum(v);
      if (awardById[kv]) return awardById[kv];
      // combo "id — name" / "id - name": leading token is the id
      var m = v.match(/^(\S+)\s*[—–-]\s*(.+)$/);
      if (m && awardById[normEnum(m[1])]) {
        var a2 = awardById[normEnum(m[1])];
        if (normEnum(m[2]) !== normEnum(a2.name) && !badRefs['combo:' + v]) {
          warn('Roster row ' + rowNum + ': "' + v + '" — the id ' + a2.id + ' matched, but the text after the dash does not equal that award\'s name ("' + a2.name + '"). Check it is the right award.');
          badRefs['combo:' + v] = 1;
        }
        return a2;
      }
      if (awardByName[kv]) return awardByName[kv];
      // unique substring match: typing just "好學生獎" or "Good Student"
      // resolves when exactly one award name contains it. Only when a real
      // Awards sheet exists (synthesized ids like "1" would over-match), and
      // never against very short names.
      if (kv.length >= 2 && awardsRaw.length > 1) {
        var subHits = awards.filter(function (a3) {
          var nn = normEnum(a3.name);
          return (nn.length >= 2 && nn.indexOf(kv) >= 0) || (nn.length >= 4 && kv.indexOf(nn) >= 0);
        });
        if (subHits.length === 1) return subHits[0];
        if (subHits.length > 1) {
          if (!badRefs[kv]) {
            err('Roster row ' + rowNum + ': award "' + v + '" matches more than one award (' + subHits.slice(0, 3).map(function (a4) { return '"' + a4.name + '" (' + a4.id + ')'; }).join(', ') + ') — use the AwardID or the full name.');
            badRefs[kv] = 1;
          }
          return null;
        }
      }
      // csv / no-Awards-sheet: synthesize in first-appearance order
      if (csvMode || !awards.length || awardsRaw.length <= 1) {
        return addAward({
          id: String(awards.length + 1), name: v, group: String(awards.length + 1), groupTitle: '',
          presenter: '', teachers: [], strategy: 'single', classesPerPhoto: null,
          repMode: 'all', repN: null, rowNum: '(from Roster)',
        });
      }
      if (!badRefs[kv]) {
        err('Roster row ' + rowNum + ': award "' + v + '" is not on the Awards sheet. Did you mean: ' + suggest(v, awards) + '?');
        badRefs[kv] = 1;
      }
      return null;
    }

    var recs = [];        // every roster row (students + others)
    var repColumnUsed = false;
    for (var r = 1; r < rosterRaw.length; r++) {
      var row = rosterRaw[r];
      if (!row || row.every(function (c) { return s(c) === ''; })) continue;
      var rowNum = r + 1;
      var cls = s(cell(row, rc.cls));
      var no = s(cell(row, rc.no));
      var nm = s(cell(row, rc.name));
      var awardRef = cell(row, rc.award);
      var fallbackName = s(cell(row, rc.awardname));
      if (!nm) { warn('Roster row ' + rowNum + ': no Name — row skipped.'); continue; }
      var award = resolveAward(awardRef, rowNum, fallbackName);
      if (!award) { if (s(awardRef) === '' && !fallbackName) warn('Roster row ' + rowNum + ' ("' + nm + '"): no Award — row skipped.'); continue; }

      var isOther = false;
      if (cls && no) isOther = false;
      else if (!cls && !no) isOther = true;
      else { err('Roster row ' + rowNum + ' ("' + nm + '"): only one of Class/ClassNo is filled (Class="' + cls + '", ClassNo="' + no + '"). Fill both for a student, or leave both blank for a staff/guest recipient.'); continue; }

      var repRaw = s(cell(row, rc.rep));
      if (repRaw !== '') repColumnUsed = true;

      recs.push({
        _idx: r, rowNum: rowNum, award: award, isOther: isOther,
        cls: cls, no: no, name: nm,
        eng: s(cell(row, rc.eng)),
        sid: s(cell(row, rc.sid)),
        seat: isOther ? null : toInt(cell(row, rc.seat)),
        seatRaw: cell(row, rc.seat),
        repRaw: repRaw,
        sub: s(cell(row, rc.sub)),
        remark: s(cell(row, rc.remark)),
        teacher: s(cell(row, rc.teacher)),
        order: toInt(cell(row, rc.order)),
        presenterFallback: s(cell(row, rc.presenter)),
      });
      if (isOther && s(cell(row, rc.seat)) !== '') warn('Roster row ' + rowNum + ' ("' + nm + '"): Seat is ignored for a recipient with no class.');
      if (!isOther && s(cell(row, rc.seat)) !== '' && toInt(cell(row, rc.seat)) === null) warn('Roster row ' + rowNum + ' ("' + nm + '"): Seat "' + s(cell(row, rc.seat)) + '" is not a number — treated as no seat.');
    }
    staffRosterRows.forEach(function (x, xi) {
      var award = awardById[normEnum(x.award)];
      if (!award) return;
      recs.push({ _idx: rosterRaw.length + xi, rowNum: 'StaffAwards', award: award, isOther: true, cls: '', no: '', name: x.name, eng: '', sid: '', seat: null, repRaw: '', sub: '', remark: x.remark, teacher: '', order: null, presenterFallback: '' });
    });
    if (!recs.length) { err('Roster has no usable rows.'); return { data: null, qa: qa }; }

    // ---------- rep flags ----------
    // No Rep value anywhere -> everyone walks. Any Rep value -> explicit mode.
    recs.forEach(function (rr) { rr.rep = repColumnUsed ? truthy(rr.repRaw) : true; });
    if (repColumnUsed) {
      var nRep = recs.filter(function (x) { return x.rep; }).length;
      qa.stats.repMode = 'explicit';
      if (!nRep) warn('A Rep/上台 column is used but NO row is marked — nobody would walk. Mark representatives, or clear the column to make everyone walk.');
    } else qa.stats.repMode = 'all';

    // ---------- identity + seat integrity (students only) ----------
    var maxSeat = seatsPerRow * (totalRowsCfg || 0);
    var byIdentity = {}, seatOwner = {}, seatOut = 0;
    recs.filter(function (x) { return !x.isOther; }).forEach(function (rr) {
      var idKey = rr.sid ? ('sid:' + normEnum(rr.sid)) : ('cn:' + normEnum(rr.cls) + '|' + normEnum(rr.no));
      rr.idKey = idKey;
      var st = byIdentity[idKey];
      if (!st) { byIdentity[idKey] = { cls: rr.cls, no: rr.no, name: rr.name, eng: rr.eng, sid: rr.sid, seat: rr.seat, rows: [rr] }; return; }
      st.rows.push(rr);
      if (!rr.sid && normEnum(st.name) !== normEnum(rr.name)) {
        err('Class ' + rr.cls + ' No ' + rr.no + ' appears with two different names ("' + st.name + '" row ' + st.rows[0].rowNum + ', "' + rr.name + '" row ' + rr.rowNum + ') — fix the typo, or add a StudentID column to tell two students apart.');
      }
      if (rr.seat != null && st.seat != null && rr.seat !== st.seat) {
        err('Student ' + rr.cls + ' ' + rr.no + ' ' + rr.name + ' has two different seats: ' + st.seat + ' and ' + rr.seat + '. One student = one seat.');
      }
      if (rr.seat != null && st.seat == null) st.seat = rr.seat;
      if (rr.eng && !st.eng) st.eng = rr.eng;
      else if (rr.eng && st.eng && normEnum(rr.eng) !== normEnum(st.eng)) warn('Student ' + rr.cls + ' ' + rr.no + ': two English names ("' + st.eng + '", "' + rr.eng + '") — the first is used.');
    });
    Object.keys(byIdentity).forEach(function (k) {
      var st = byIdentity[k];
      if (st.seat != null) {
        if (st.seat < 1 || (maxSeat && st.seat > maxSeat)) seatOut++;
        var ok = String(st.seat);
        if (seatOwner[ok] && seatOwner[ok] !== k) {
          var o = byIdentity[seatOwner[ok]];
          err('Seat ' + st.seat + ' is assigned to two different students (' + o.cls + ' ' + o.no + ' ' + o.name + ' and ' + st.cls + ' ' + st.no + ' ' + st.name + ').');
        }
        seatOwner[ok] = k;
      }
    });
    if (seatOut) warn(seatOut + ' seat number(s) fall outside 1..' + (maxSeat || '?') + ' (seats-per-row × total-rows).');

    // seats propagate to every row of the same student; hall row/pos computed
    recs.forEach(function (rr) {
      if (rr.isOther) { rr.row = null; rr.pos = null; return; }
      var st = byIdentity[rr.idKey];
      rr.seat = st.seat;
      rr.name = st.name; rr.eng = st.eng;
      rr.row = rr.seat ? (Math.floor((rr.seat - 1) / seatsPerRow) + 1) : null;
      rr.pos = rr.seat ? (((rr.seat - 1) % seatsPerRow) + 1) : null;
    });
    var noSeatReps = [];
    Object.keys(byIdentity).forEach(function (k) {
      var st = byIdentity[k];
      if (st.seat == null && st.rows.some(function (x) { return x.rep; })) noSeatReps.push(st.cls + ' ' + st.no + ' ' + st.name);
    });
    if (noSeatReps.length) warn(noSeatReps.length + ' on-stage student(s) have no Seat — they appear in lists but not on the seat map: ' + noSeatReps.slice(0, 5).join(', ') + (noSeatReps.length > 5 ? ' …' : '') + '.');
    recs.forEach(function (rr) {
      if (!rr.isOther && !rr.rep && rr.seat != null && repColumnUsed) {
        if (!qa._repSeatWarned) { warn('Some students have a Seat but are not marked as representatives — only representatives need seats.'); qa._repSeatWarned = 1; }
      }
    });

    // ---------- order resolution ----------
    var awardPos = {}; awards.forEach(function (a, ai) { awardPos[a.id] = ai; });
    var withOrder = recs.filter(function (x) { return x.order != null; }).length;
    var orderMode = withOrder === 0 ? 'auto' : (withOrder === recs.length ? 'explicit' : 'mixed');
    if (orderMode === 'mixed') warn((recs.length - withOrder) + ' Roster row(s) have no Order value — they sort after the numbered rows of the same award.');
    if (orderMode === 'explicit') {
      var seenOrd = {}, dups = [];
      recs.forEach(function (x) { if (seenOrd[x.order]) dups.push(x.order); seenOrd[x.order] = 1; });
      if (dups.length) warn('Duplicate Order value(s): ' + dups.slice(0, 8).join(', ') + (dups.length > 8 ? ' …' : '') + ' — ties keep their sheet order.');
    }
    // global stage sequence: award rundown position, then explicit order, then sheet row
    var seq = recs.slice().sort(function (a, b) {
      var ap = awardPos[a.award.id] - awardPos[b.award.id];
      if (ap) return ap;
      var an = a.order == null, bn = b.order == null;
      if (an !== bn) return an ? 1 : -1;
      if (!an && a.order !== b.order) return a.order - b.order;
      return a._idx - b._idx;
    });
    if (orderMode === 'auto') seq.forEach(function (x, i) { x.order = i + 1; });
    qa.stats.orderMode = orderMode;

    // ---------- Photos sheet (explicit batches) ----------
    var photosRaw = rows(sh.Photos);
    var batches = {}; // awardId -> photoNo -> [{cls,no,label,rowNum}]
    if (photosRaw.length > 1) {
      var pm = mapCols(photosRaw[0], 'Photos', 'Photos', qa);
      var pc = pm.col;
      for (var p = 1; p < photosRaw.length; p++) {
        var prow = photosRaw[p];
        if (!prow || prow.every(function (c) { return s(c) === ''; })) continue;
        var pAward = resolveAward(cell(prow, pc.award), 'Photos row ' + (p + 1), '');
        if (!pAward) continue;
        var pno = toInt(cell(prow, pc.photo));
        if (pno == null || pno < 1) { warn('Photos row ' + (p + 1) + ': Photo "' + s(cell(prow, pc.photo)) + '" is not a positive number — row skipped.'); continue; }
        var b = batches[pAward.id] = batches[pAward.id] || {};
        (b[pno] = b[pno] || []).push({ cls: s(cell(prow, pc.cls)), no: s(cell(prow, pc.no)), label: s(cell(prow, pc.label)), rowNum: p + 1 });
      }
    }

    // ---------- build items ----------
    function mem(rr) {
      return {
        seat: rr.seat, cls: rr.cls, no: rr.no, name: rr.name, eng: rr.eng,
        sub: rr.sub, remark: rr.remark, row: rr.row, pos: rr.pos, order: rr.order,
        rep: !!rr.rep, isOther: !!rr.isOther,
        sid: rr.sid || '', teacher: rr.teacher || '',
      };
    }
    var items = [];
    var stratCounts = { single: 0, 'by-sub': 0, 'by-form': 0, batches: 0 };
    var nPhotosTotal = 0;
    awards.forEach(function (a, ai) {
      var rr = byOrder(recs.filter(function (x) { return x.award === a; }));
      if (!rr.length) { warn('Award "' + a.name + '" (' + a.id + ') has no recipients — it is left out of the rundown.'); return; }
      var repRows = rr.filter(function (x) { return x.rep; });
      var repStud = repRows.filter(function (x) { return !x.isOther; });
      var others = rr.filter(function (x) { return x.isOther; });
      var kind = others.length === rr.length ? 'others' : (others.length ? 'mixed' : 'student');
      // All-others = an intentional read-out award (the Step-3 badge shows it).
      // MIXED is the suspicious shape — usually one row with a forgotten class.
      if (kind === 'mixed') warn('Award "' + a.name + '": ' + others.length + ' of ' + rr.length + ' recipient(s) have no class — they are treated as read-out-only (no seat/attendance). Check this is intended.');

      var presenter = a.presenter || (function () { for (var j = 0; j < rr.length; j++) if (rr[j].presenterFallback) return rr[j].presenterFallback; return ''; })();
      var teachSet = {};
      a.teachers.forEach(function (t) { teachSet[t] = 1; });
      rr.forEach(function (x) { if (x.teacher) teachSet[x.teacher] = 1; });
      var teachers = Object.keys(teachSet).sort();

      // --- photos (rep students only) ---
      var strat = a.strategy;
      var pb = null, plabels = null, fg = null, photoCount = 0;
      if (kind !== 'others' && repStud.length) {
        if (strat === 'batches' && !batches[a.id]) { warn('Award "' + a.name + '": PhotoStrategy is batches but the Photos sheet has no rows for it — falling back to one group photo.'); strat = 'single'; }
        if (strat !== 'batches' && batches[a.id]) warn('Award "' + a.name + '": Photos-sheet rows exist but PhotoStrategy is ' + strat + ' — those rows are ignored.');
        if (strat === 'single') {
          photoCount = 1;
        } else if (strat === 'by-sub') {
          var subGroups = {}, subOrder = [];
          repStud.forEach(function (x) { if (!(x.sub in subGroups)) { subGroups[x.sub] = []; subOrder.push(x.sub); } subGroups[x.sub].push(x); });
          if (subOrder.indexOf('') >= 0) warn('Award "' + a.name + '": some recipients have a blank Subcategory — they are grouped into one unlabelled photo.');
          pb = subOrder.map(function (k2) { return subGroups[k2].map(mem); });
          plabels = subOrder.map(function (k2) { return k2 || ''; });
          photoCount = pb.length;
        } else if (strat === 'by-form') {
          var byform = {};
          repStud.forEach(function (x) { var f = formOf(x.cls); (byform[f] = byform[f] || []).push(x); });
          fg = [];
          Object.keys(byform).sort().forEach(function (f) {
            var clsSet = {}; byform[f].forEach(function (x) { clsSet[x.cls] = 1; });
            var classes = Object.keys(clsSet).sort();
            var per = a.classesPerPhoto || classes.length;
            var photos = [];
            for (var j = 0; j < classes.length; j += per) {
              var cs = classes.slice(j, j + per);
              photos.push({ classes: cs, members: byform[f].filter(function (x) { return cs.indexOf(x.cls) >= 0; }).map(mem) });
            }
            fg.push({ form: 'F.' + f, photos: photos });
          });
          photoCount = fg.reduce(function (acc, x) { return acc + x.photos.length; }, 0);
        } else if (strat === 'batches') {
          var covered = {};
          pb = []; plabels = [];
          Object.keys(batches[a.id]).map(Number).sort(function (x, y) { return x - y; }).forEach(function (pno) {
            var g = [], label = '';
            batches[a.id][pno].forEach(function (ref) {
              if (ref.label && !label) label = ref.label;
              var m = null;
              for (var k3 = 0; k3 < repStud.length; k3++) if (normEnum(repStud[k3].cls) === normEnum(ref.cls) && normEnum(repStud[k3].no) === normEnum(ref.no)) { m = repStud[k3]; break; }
              if (m) { g.push(mem(m)); covered[m.idKey] = 1; }
              else warn('Photos row ' + ref.rowNum + ' (award "' + a.name + '", photo ' + pno + '): ' + ref.cls + ' ' + ref.no + ' is not an on-stage recipient of that award.');
            });
            pb.push(g); plabels.push(label || ('Photo ' + pno));
          });
          var uncovered = [];
          repStud.forEach(function (x) { if (!covered[x.idKey] && uncovered.indexOf(x.cls + ' ' + x.no + ' ' + x.name) < 0) uncovered.push(x.cls + ' ' + x.no + ' ' + x.name); });
          if (uncovered.length) warn('Award "' + a.name + '": ' + uncovered.length + ' on-stage recipient(s) appear in no photo: ' + uncovered.slice(0, 5).join(', ') + (uncovered.length > 5 ? ' …' : '') + '.');
          photoCount = pb.length;
        }
        stratCounts[strat] = (stratCounts[strat] || 0) + 1;
        nPhotosTotal += photoCount;
      }

      items.push({
        id: a.id, order: items.length, group: a.group,
        groupTitle: groupTitles[a.group] || a.group,
        name: a.name, cat: a.name, presenter: presenter, teachers: teachers,
        kind: kind, repMode: a.repMode, repN: a.repN, repCriteria: null,
        photoStrategy: (kind !== 'others' && repStud.length) ? strat : 'single',
        classesPerPhoto: a.classesPerPhoto || null,
        nWinners: rr.length, nReps: repRows.length, nSeated: repStud.length,
        photoCount: photoCount,
        members: rr.map(mem), photoBatches: pb, photoLabels: plabels, formGroups: fg,
      });
    });
    if (!items.length) { err('No award has any recipients — nothing to build.'); return { data: null, qa: qa }; }

    // ---------- students index (all student winners, rep or not) ----------
    var students = Object.keys(byIdentity).map(function (k) {
      var st = byIdentity[k];
      var rowsSt = byOrder(st.rows);
      var first = rowsSt[0];
      var stu = {
        seat: st.seat, cls: st.cls, no: st.no, name: st.name, eng: st.eng,
        row: st.seat ? (Math.floor((st.seat - 1) / seatsPerRow) + 1) : null,
        pos: st.seat ? (((st.seat - 1) % seatsPerRow) + 1) : null,
        awards: rowsSt.map(function (x) {
          return { item: x.award.id, cat: x.award.name, sub: x.sub, remark: x.remark, presenter: x.award.presenter || x.presenterFallback, order: x.order, rep: !!x.rep };
        }),
      };
      stu.goCount = stu.awards.filter(function (x) { return x.rep; }).length;
      return stu;
    }).sort(function (a, b) {
      var av = a.seat == null ? 999999 : a.seat, bv = b.seat == null ? 999999 : b.seat;
      if (av !== bv) return av - bv;
      return (a.cls + '|' + a.no) < (b.cls + '|' + b.no) ? -1 : 1;
    });

    var repInstances = recs.filter(function (x) { return x.rep; }).length;
    var totalRows = totalRowsCfg || (students.reduce(function (acc, st) { return Math.max(acc, st.row || 0); }, 0)) || 0;
    var nOthers = recs.filter(function (x) { return x.isOther; }).length;

    var data = {
      meta: {
        school: school, event: event, date: date, gateCode: gateCode,
        id: eventId || undefined,
        schemaVersion: schemaVersion,
        nStudents: students.length, nInstances: repInstances, nItems: items.length,
        seatsPerRow: seatsPerRow, totalRows: totalRows,
      },
      items: items, students: students,
    };
    qa.stats = {
      mode: csvMode ? 'csv-roster' : 'xlsx-v2',
      schemaVersion: schemaVersion,
      orderMode: orderMode, repMode: qa.stats.repMode,
      nStudents: students.length, nWinners: recs.length, nInstances: repInstances,
      nItems: items.length, nOthers: nOthers, nPhotos: nPhotosTotal,
      photoStrategies: stratCounts,
      seatsPerRow: seatsPerRow, totalRows: totalRows,
      unknownColumns: rm.unknown, unknownConfigKeys: unknownCfg,
    };
    delete qa._repSeatWarned;
    return { data: data, qa: qa };
  }

  /* Parse the text "event block" an AI chat produces from the workbook prompt
   * (### PG-IMPORT v2). Sections start with a heading line — `# Config`,
   * `## Awards`, or `=== Roster ===` all work. Inside a section, markdown
   * table rows (| a | b |) become sheet rows; in Config, `KEY: value` lines
   * also work. Legacy section names (Recipients, StaffAwards, PhotoBatches)
   * map onto their v2 sheets. Returns a `sheets` object for derive(). */
  function parseMd(text) {
    var SECT = {
      config: 'Config', awards: 'Awards',
      roster: 'Roster', recipients: 'Roster', namelist: 'Roster', lkt: 'Roster',
      photos: 'Photos', photobatches: 'Photos',
      staffawards: 'StaffAwards',
    };
    var sheets = { Config: [['Key', 'Value']] };
    var cur = null;
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var h = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/) || line.match(/^\s*={2,}\s*(.+?)\s*={2,}\s*$/);
      if (h) {
        var key = h[1].toLowerCase().replace(/[^a-z]/g, '');
        if (key.indexOf('pgimport') === 0) continue; // the block header itself
        cur = SECT[key] || null;
        if (cur && !sheets[cur]) sheets[cur] = [];
        continue;
      }
      if (!cur) continue;
      var t = line.trim().replace(/\*\*/g, ''); // tolerate AI-added bold
      if (!t) continue;
      if (t.indexOf('|') >= 0) {
        var cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|')
          .map(function (c) { return c.trim(); });
        var sep = cells.every(function (c) { return /^:?-{2,}:?$/.test(c) || c === ''; });
        if (sep) continue;
        if (cur === 'Config') {
          if (cells.length >= 2 && cells[0] && !/^key$/i.test(cells[0])) sheets.Config.push([cells[0], cells[1]]);
        } else {
          sheets[cur].push(cells);
        }
        continue;
      }
      if (cur === 'Config') {
        var kv = t.match(/^[-*\s]*([A-Za-z_][A-Za-z0-9_ ]*?)\s*[:=]\s*(.*)$/);
        if (kv) sheets.Config.push([kv[1].trim(), kv[2].trim()]);
      }
    }
    return sheets;
  }

  return { derive: derive, parseMd: parseMd, _s: s, _normEnum: normEnum, _formOf: formOf };
});
