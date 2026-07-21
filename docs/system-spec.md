# Prize-Giving Console — System Specification (v2)

Engineering reference for contributors and for anyone re-implementing a
backend. The Google Apps Script backend (`gas/Code.gs`) is written directly
against §5–§6 of this document. All examples use the fictional sample cast
("Demo Secondary School", Chan Tai Man…). Battle-tested at production scale
(~180 students · ~220 stage presentations · 32 awards · 7 concurrent role
devices).

## 1. Architecture

```
┌────────────┐   parse/QA/edit    ┌─────────────┐
│ index.html │ ─────────────────▶ │ event DATA  │──▶ baked single file (local)
│  (starter) │   tools/derive.js  │  (JSON)     │──▶ POST ?api=events (hosted)
└────────────┘                    └─────────────┘
┌──────────────┐  GET events?active=1  ┌───────────────────────────┐
│ console.html │ ◀──────────────────── │ backend (Vercel OR GAS)   │
│  (7 roles)   │  poll GET state?r=1   │  events + per-event live  │
└──────────────┘  POST state {ops}     └───────────────────────────┘
```

- **No build step, no framework, no npm.** Two self-contained HTML pages plus
  one shared parser (`tools/derive.js`, UMD, dependency-free) and one
  vendored library (SheetJS, starter only).
- `console.html` is simultaneously the deployable page and the build
  template: two comment markers are replaced at build/serve time —
  `/*__DATA__*/null/*__DATA__*/` (the event JSON, local builds only) and
  `/*__CONFIG__*/{mode:'auto'}/*__CONFIG__*/` (deployment config:
  `{mode:'local'|'auto'|'gas', apiBase, pollMs, eventId}`). Unreplaced
  markers are valid JS, which is what the Vercel deployment serves.

## 2. Workbook schema (v2)

Sheets (names matched case/space-insensitively, EN + 繁中 aliases):
`Config` · `Awards` · `Roster` · `Photos` (optional). Every column is read by
**header name** through a tolerant matcher (trim, case-fold, `/`-split for
bilingual headers like `Class / 班別`, alias tables). Unknown columns, sheets
and Config keys are ignored (one collated warning) — that is the
forward-compatibility mechanism. A legacy `StaffAwards` sheet is auto-
converted; a v1 workbook (`LKT` sheet) is rejected with a guided message.

**Config** — `SCHEMA_VERSION` (must be 2) · `SCHOOL` · `EVENT` · `DATE` ·
`EVENT_ID` · `SEATS_PER_ROW` · `TOTAL_ROWS` (blank = derive from max seat) ·
`GATE_CODE` (blank = no gate).

**Awards** — one row per award, **row order = ceremony order**:

| Column | Notes |
|---|---|
| AwardID | optional unique label; blank auto-numbers. Dots only feed the Group default (`5.1`→group `5`) |
| Name | display name; bilingual in one cell is idiomatic |
| Group / GroupTitle | optional shared headings |
| Presenter | free text incl. title ("Principal Dr Chan 陳校長") |
| Teachers | comma-separated marshalling initials |
| PhotoStrategy | `single` (default) · `by-sub` · `by-form` · `batches` |
| ClassesPerPhoto | for `by-form`: classes per photo within each form |
| Reps | blank/`all` = every winner walks · `personal` = must attend in person · integer N = N delegates walk |

**Roster** — one row per recipient per award: `Award` (resolved as exact
AwardID → "id — name" dropdown combo → exact name → unique substring;
unresolvable = error with did-you-mean) · `Class` · `ClassNo` · `Name` ·
`EnglishName` · `StudentID` (optional stable key) · `Seat` · `Rep` ·
`Subcategory` · `Remark` · `Teacher` · `Order` (all-blank = auto-numbered).
Legacy consolidated-CSV headers (`Prize Category 1/2/3`, `Class No.`,
`Teacher in Charge`) are aliased so old exports upload unchanged.

**Recipient-kind inference** (no Type column): Class AND ClassNo filled →
student (full ops tracking); both blank → "others" recipient (read-out only:
MC reads the name, `Remark` as detail, no seat/attendance/photos); exactly
one filled → **error** (a typo, never intentional). An all-others award is a
read-out segment positioned by its rundown row; a mixed award tracks its
student members and warns.

**Rep semantics**: if no Roster row carries a Rep value, every winner walks.
Otherwise only truthy rows (`Y/✓/1/是`) walk. Non-walking winners remain in
the data — student lookup shows "not on stage"; exports keep the full list.

**Identity**: `StudentID` if present, else `(Class, ClassNo)`. Seat is an
assignment, not identity. Errors: duplicate seat, one student ↔ two seats,
one (Class,ClassNo) ↔ two names (fix: StudentID), half-filled class, unknown
award, unknown PhotoStrategy, v1 file, schema version ahead of the console.

## 3. Derived DATA (what the console consumes)

`PGDerive.derive(sheets, overrides) → { data, qa:{errors[],warnings[],stats} }`

```jsonc
{
  "meta": { "school","event","date","gateCode","id","schemaVersion":2,
            "nStudents","nInstances","nItems","seatsPerRow","totalRows" },
  "items": [ {                       // rundown order
    "id","order","group","groupTitle","name","cat","presenter","teachers":[],
    "kind":"student|others|mixed", "repMode":"all|personal|delegate","repN",
    "photoStrategy","classesPerPhoto","nWinners","nReps","nSeated","photoCount",
    "members":[ { "seat","cls","no","name","eng","sub","remark","row","pos",
                  "order","rep","isOther","sid","teacher" } ],
    "photoBatches":[[member]]|null, "photoLabels":[]|null,
    "formGroups":[{"form","photos":[{"classes":[],"members":[]}]}]|null } ],
  "students": [ { "seat","cls","no","name","eng","row","pos","goCount",
    "awards":[{"item","cat","sub","remark","presenter","order","rep"}] } ]
}
```

`row = ⌈seat / seatsPerRow⌉`, `pos = ((seat−1) mod seatsPerRow)+1`. The
console's ops views (lineup, MC read list, photos, attendance, seat map) use
only rep student members; lookup and reports show everyone.

## 4. Starter algorithms (all deterministic, zero LLM)

- **Smart Suggest (representatives)** — lock every all-walk/personal award
  and every 📌 pin, tallying each student's stage appearances; then per
  delegated award in rundown order: group candidates by the distribution rule
  (none / one-per-form / one-per-class), rank by (fewest appearances →
  senior/junior priority → class+no), pick to quota, update the tally.
  Rejected members carry a reason ("already represents 3.2"). Manual edits
  mark the award and are never overwritten by a re-run.
- **Seat auto-assign** — representatives only, ceremony order, one seat per
  student, existing seats respected; map supports two-tap swap.
- **Photo planner** — strategy presets are generators; "custom" materialises
  the current batches into an explicit `Photos` sheet the user edits.
- The starter's working model **is** the v2 workbook: every UI edit rewrites
  canonical sheets and re-runs `derive`, so QA, preview, deployment payload
  and the "Download full workbook" archive can never disagree.

## 5. HTTP contract (identical on Vercel and GAS)

Addressing: Vercel `/{base}/api/{name}`; GAS `{exec}?api={name}`. All POST
bodies are JSON **strings sent as `text/plain`** (CORS-simple — Apps Script
cannot answer preflights). GET responses carry `cache-control: no-store`.

```
GET  state?r=1[&e=ID]      → { rev, active }              # cheap poll
GET  state[?e=ID]          → { rev, active, shared }
POST state {e, ops:[…]}    → { rev }
POST state {e, reset:1}    → { rev }
GET  events                → { active, events:[meta…] }            # passcodes stripped
GET  events?active=1[&code=] → { id, meta, data } | { id, locked:true, meta } | { id:null }
GET  events?id=X[&code=]   → { id, meta, data } | { id, locked:true, meta }
POST events {adminCode, id, meta, data, setActive?} → { ok, id }
POST events {adminCode, active:id}                  → { ok, active }
POST events {adminCode, id, setGateCode}            → { ok, locked }   # '' clears
POST events {adminCode, delete:id}                  → { ok }
GET  ping                  → { ok, version, nEvents }     # GAS only
```

`shared` = `{ now, started, prep{}, status{}, signin{}, lined{}, photo{},
ack{} }`. Ops: `{m:'now'|'started', v}` sets a scalar; `{m:<map>, k, v}` sets
a field, `v:null` deletes it. Every write bumps the per-event `rev`. The fast
poll returns `active` so all devices follow an event switch within one poll
(2.5 s Vercel / 5 s GAS). Missing `e` resolves to the active event.

## 6. Backends

**Vercel + Upstash Redis (REST)** — `api/state.js`, `api/events.js`; zero
dependencies, env vars auto-detected (`KV_REST_API_URL/TOKEN` or
`UPSTASH_REDIS_REST_URL/TOKEN`). Keys: `events` (hash id→meta JSON),
`event:{id}:data` (string), `active` (string), and per event `{id}:now`,
`{id}:started`, `{id}:rev` + hashes `{id}:prep|status|signin|lined|photo|ack`.
Deleting an event removes exactly this key set.

**Google Apps Script** — a spreadsheet ("Prize-Giving Console DB",
auto-created, id in Script Properties) is durable truth: sheets
`events(id,meta_json,updatedAt)` · `data(id,seq,chunk)` (45 k-char chunks) ·
`live(id,key,value_json)` · `config(active)`. CacheService (6 h, 90 k-char
chunking) fronts reads; LockService serialises writes; per-event rev counter.
`doGet` without `api` serves the `Console` HTML file with the CONFIG marker
replaced (`mode:'gas'`, `apiBase` = its own exec URL) — users never type a
URL into the console.

## 7. Console runtime

- **Boot**: baked DATA → local mode (sync off). Otherwise fetch
  `events?active=1`; cache the payload in `localStorage['pg:cache']`; on
  network failure boot from the cache with an offline banner; "no active
  event" and error screens have Retry.
- **Sync**: push local diffs as field-level ops, then poll `state?r=1`; on
  rev change pull the full shared state. Field-level ops mean two roles
  writing different maps never conflict. All local state keys are namespaced
  per event id (`pg:{id}:s` etc.).
- **Gate**: hosted → the server refuses data until `?code=` matches, and the
  console re-fetches with the code the user types (cached at `pg:code`).
  Local → `CONFIG.enc` present means the payload is encrypted and the gate
  performs the decryption (`decryptPayload`). Empty passcode = no gate.
- **Roles**: any device may preview ±N cues without moving LIVE; a
  coordinator advance snaps everyone back. Registration staging commits
  explicitly so polling never clobbers half-entered ticks.

## 8. Security model

| Layer | Mechanism |
|---|---|
| **Reading event data (hosted)** | **server-enforced gate**: `GET events` requires `?code=`; without it the reply is `{locked:true, meta:{event,school}}` — no data. The code is stored in the event meta and stripped from *every* response (`publicMeta`/`publicData`) |
| **Reading event data (local file)** | **AES-GCM-256** payload, key = PBKDF2-SHA256(passcode, random 16-byte salt, 250k iters); the file holds `{salt, iv, ct}` only, `DATA` is `null` until the gate decrypts it |
| Live-state writes | unauthenticated (the console URL is the perimeter) — a device that passed the gate is trusted for the ceremony's duration |
| Event writes (upload/switch/delete) | `adminCode` in body — GAS: `ADMIN_CODE` constant; Vercel: `ADMIN_TOKEN` env (also accepted as `x-admin-token` header) |
| PII in transit | only to the school's own backend; all parsing is client-side |

Known limits, stated plainly:

- An offline encrypted file is **brute-forceable**: 250k PBKDF2 iterations make
  each guess ≈0.1 s, so a 4-digit code falls in minutes. The UI recommends 8+
  characters and warns when a shorter one is used.
- The hosted gate has **no rate limiting** in v1 — brute force is network-bound
  but not throttled. Put the deployment behind Vercel password protection or a
  Workspace domain restriction if that matters.
- A device that has unlocked caches the decrypted payload in `localStorage`
  (`pg:cache`) so the console survives a mid-ceremony network drop. That is a
  deliberate availability trade-off; clear site data to remove it.
- `console.html` is served with `noindex,nofollow,noarchive`. The file itself
  carries no data, but a deployed console renders the school's roster once an
  event loads, and search engines execute JavaScript — on a deployment with no
  passcode a crawler would otherwise index real names. `robots.txt` allows
  crawling deliberately, so that the noindex can be read at all.
- The gate protects **data**, not writes: anyone holding the console URL and
  the gate code can advance the ceremony. That is the intended staff trust model.

## 9. Compatibility policy

Additive changes (new optional column/sheet/config key) never bump
`SCHEMA_VERSION`; parsers must keep ignoring unknowns. Breaking changes bump
the major and must keep the guided rejection message for older files. The
derived DATA shape follows the same rule for the console.
