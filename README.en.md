# Prize-Giving Console 頒獎典禮系統

**中文版(主檔)→ [README.md](README.md)**

A free, open-source operations console for school prize-giving ceremonies.
Seven live-synced roles — coordinator, MC, awards prep, lineup, registration,
photographer, student kiosk — running from anything between **a single offline
HTML file** and a **multi-device cloud deployment**. Built by a school that ran
its own ceremony on it (~180 students, ~220 award presentations, 32 awards),
then rebuilt for any school to use.

## What it does

| Role | On ceremony day |
|---|---|
| **Coordinator 總控** | One button advances the whole ceremony; every device follows within seconds |
| **MC 司儀** | Read-aloud name lists per award, absentee skip-warnings, presenter invites |
| **Awards Prep 頒獎組** | Per-award prep checklist (certificates, trophies, presenter) |
| **Lineup 列隊組** | Who queues next, seat/row positions, multi-award "hold at stage side" alerts |
| **Registration 簽到** | Tick students as they arrive; coordinator confirms present/absent |
| **Photo / Slides 攝影** | Shot list per award photo, missed-photo tracking |
| **Student Lookup 學生查詢** | Self-service kiosk: my seat, my awards, how many times I walk |

Before the day, the **starter page** does the setup work that used to live in
fragile spreadsheets: import winners (from a workbook, per-award paste, or a
stack of reply-slip files), pick **stage representatives** with a deterministic
Smart Suggest (students who never walked get priority — no AI involved), plan
**photo batches** visually, auto-assign **seats**, and QA everything (duplicate
seats, half-filled rows, unknown awards) before it can bite you on stage.

## Try it now (demo data included)

Two entirely **fictional** datasets ship with the repo — upload either as-is:

| File | Size | For |
|---|---|---|
| `samples/PrizeGiving_SAMPLE.xlsx` | 26 students · 8 awards | learning the format — every column documented bilingually |
| `samples/PrizeGiving_DEMO_LARGE.xlsx` | **176 students · 223 presentations · 27 awards · 45 photos** | trying it at real ceremony scale: multi-award students, by-subcategory and by-form photo splits, staff read-out awards |

**Fastest — open the console itself:** browse to **`console.html?demo=1`** on a
served copy (the starter page has a *▶ Try the demo* button top-right). No
backend, no setup: a full 176-student ceremony with all seven roles.

**The full flow:**

1. Open the starter page (a deployed copy, or serve this folder locally:
   `py -m http.server` → `http://localhost:8000`).
2. Upload one of the demo files in Step 2.
3. With all checks green, try representative picking, photo batches and seat
   assignment, then press **Build my console** for an offline console.
   Demo passcodes: `demo1234` (small) and `demo2027` (large) — the gate screen
   shows a hint too.

All names, classes, award titles and presenters are invented and refer to no
real school or person.

## Quick start for your own ceremony (~10 minutes)

1. Open the starter page.
2. Build the award structure — two routes:
   - **AI assist**: press *Copy AI prompt*, paste it into ChatGPT / Claude /
     Gemini, answer its questions, paste its reply back. (Never give real
     student names to a chatbot — the name list stays in Excel.)
   - **Excel**: download `samples/PrizeGiving_SAMPLE.xlsx` (bilingual
     instructions inside) and fill it in.
3. Load the winners list: upload the workbook / a roster CSV, paste one
   award's winners at a time, or drop all the reply-slip files your teachers
   returned — merged and QA-checked in your browser.
4. Set up photos, representatives and seats on the page.
5. Pick a deployment mode:

| Mode | Devices | Internet | Setup | Best for |
|---|---|---|---|---|
| **Single file** | 1 | never needed | 1 click | one operator, zero accounts |
| **Google Apps Script** ⭐ | many, live sync | on the day | ~10 min, no command line | most schools — free Google hosting |
| **Vercel + Upstash** | many, fastest sync | on the day | ~20 min | technical users, multi-event admin |

> Don't want to read anything? Paste [`docs/ai-setup-prompt.md`](docs/ai-setup-prompt.md)
> into any AI chat and it will walk you through the whole process step by step.

Per-mode details: [gas/README.md](gas/README.md) ·
[user guide](docs/guide.html?doc=en) · spec: [docs/system-spec.md](docs/system-spec.md)

## Yearly reuse

After setup, press **Download full workbook** — everything you configured
(photos, representatives, seats) is written into one xlsx. Next year: update
the roster in that file, upload, done. Hosted modes store multiple events; the
coordinator switches the active one from inside the console.

## Privacy & security

- All parsing happens **in your browser** — student data never touches any
  server except the backend **you** deploy and control.
- No telemetry, no third-party calls (the one vendored library is served
  locally).
- **The gate passcode is real protection, not a UI curtain:**
  - **Hosted (GAS / Vercel)**: the roster is **encrypted in your browser before
    upload**, so the backend only ever holds ciphertext and a verifier hash —
    it can read neither the names nor the passcode. A database leak, a stolen
    token or a misconfigured deployment yields nothing but noise. The server
    also refuses to hand over even the ciphertext until the passcode checks
    out.
  - **Local single file**: the payload is **AES-GCM encrypted** with a key
    derived from the passcode (PBKDF2-SHA256, 250,000 iterations). The file
    contains ciphertext only; the gate *is* the decryption step.
  - So use a **long passcode (8+ characters)**: an offline file can be
    brute-forced, and a 4-digit code only deters casual snooping.
  - No passcode = no gate; the data is then plainly readable (the build step
    says so explicitly).
- The console is deliberately **login-free** so any staff device can join with
  just a link — the passcode is what replaces the login, and the gate screen
  explains this to whoever opens it.
- The AI prompts are designed so that **real student names are never pasted
  into a chatbot**.

## Repo map

```
index.html        the starter / setup wizard (this is the page you open first)
console.html      the ceremony console (7 roles) — also the build template
api/              Vercel serverless functions (Upstash Redis REST)
gas/Code.gs       Google Apps Script backend (same HTTP contract)
tools/derive.js   workbook parser + QA (schema v2), shared by the starter
tools/make_sample.py  regenerates samples/ (dev tool, Python + openpyxl)
samples/          sample workbook · roster CSV · reply-slip template · AI prompts
docs/             user guides (中/EN) · AI setup prompt · system spec
vendor/           SheetJS Community Edition (Apache-2.0)
```

## Contributing

Issues and pull requests are welcome. One hard rule: **never include real
student or staff data** in issues, PRs, screenshots or commits — reproduce
problems with `samples/PrizeGiving_SAMPLE.xlsx`.

## Third-party

[SheetJS Community Edition](https://sheetjs.com) (Apache-2.0), vendored in
`vendor/`.

## License

[MIT](LICENSE) © 2026 MrLamAi
