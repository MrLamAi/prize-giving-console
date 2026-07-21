# Prize-Giving Console — User Guide

**中文版(主檔)→ [user-guide.md](user-guide.md)**

## Before you start

If you are reading this, someone probably said: "you're running prize-giving
this year."

You don't need to write code and you don't need to install anything. You need
a computer with a browser, and the winner lists your teachers hand in.

There are two halves to the job. **Before the day**: get the names in, decide
who walks on stage, how photos are grouped, who sits where. **On the day**:
everyone opens the same link, the coordinator presses one button, and the
whole hall follows.

First time from scratch: about an hour. Every year after that: about twenty
minutes.

To see what it looks like first, press **Try the demo** at the top of the
starter page — 176 fictional students, nothing you press matters.

---

## 1. What you need

**You need:**
- A computer with a browser
- The winner lists from your teachers (Excel, Word, even handwritten — as long
  as you have them)

**You don't need:**
- Programming knowledge
- Paid software
- Any account at all (until you pick how to run it)

Open the starter page: use your school's deployed address if there is one, or
download the folder, run `py -m http.server` inside it, and open
`http://localhost:8000`.

---

## 2. Getting the names in

The system needs to know two things: **which awards there are, in what order,
presented by whom**, and **who won what**.

### 2.1 First, the award list

Two routes — pick one.

**If you are comfortable in Excel:** press *Download sample workbook*. Inside
is an `Instructions` sheet explaining every column. You mainly fill two sheets:

- `Config` — school name, ceremony date, how many seats per hall row
- `Awards` — one row per award, and **top-to-bottom is the ceremony order**

**If you'd rather not touch Excel:** press *Copy AI prompt* and paste it into
ChatGPT, Claude or Gemini. It will interview you — what awards, what order,
who presents, which ones must be received in person — and hand you back a
block of text. Paste that into the starter page.

> ⚠️ Whichever route you take, **do not paste real student names into an AI
> chat**. The name list goes in via 2.2 below and never leaves your computer.

### 2.2 Then, the winners

Three ways, and you can mix them.

**Method A — upload a file.**
If the list is already in Excel, save it with seven columns (award, class,
class no, name, English name, seat, subcategory) and drop it in. The award
column accepts either the award's id or its name.

**Method B — paste one award at a time.**
Pick an award in the page, then select those rows in Excel, copy, and paste.
The page shows a preview so you can check the columns landed correctly.
**You never need to know any award id.**

**Method C — drop every reply slip at once** (best for large ceremonies).
This mirrors how schools actually collect the data:

1. Download the reply-slip template and send it to every teacher-in-charge
2. They fill it in and send it back — possibly 20 separate files
3. **Drop all of them onto the page together**

The page reads the prize name, teacher and winners off each slip and matches
them to your award list. Anything ambiguous, it asks: "is this slip the
Good Student Award?" — or lets you add the award with one click.

### 2.3 The page checks your work

After every change it re-checks, and says one of two things:

**Red — you must fix this**, for example:
- One seat given to two different students
- Class filled in but class number missing (usually a slip of the finger)
- An award name that matches nothing (it suggests what you probably meant)

**Amber — worth a look, but carry on**, for example:
- Someone has no seat yet
- An award is mostly students but one row has no class (could be a teacher,
  could be a typo)

Every message names the sheet and the row, so you can go straight to it.

---

## 3. Deciding how the ceremony runs

Now the names are in, you can make the decisions that need the real list in
front of you.

### 3.1 Check the basics

School, event name, date, seats per row, number of rows — and the
**gate passcode**.

The passcode is worth thirty seconds of your attention:

It is **real protection**, not decoration. The list contains students' names
and classes, so the console must not be readable by anyone who happens to have
the link. The system deliberately has **no accounts to log into** — on the day
nobody has time for that — so the passcode is what replaces the login.

- Hosted: the roster is **encrypted in your browser before it is uploaded**, so
  the server only ever stores ciphertext — neither the hosting company nor
  anyone who reaches the database can read a single name
- Single file: the whole file is **encrypted** with it and won't open without it

Both mean the same thing: **a lost passcode cannot be recovered**. Press
*Download full workbook* when you finish setting up, and keep it. To change the
passcode later, re-upload with the new one.

So use **eight characters or more**. Four digits only stops idle curiosity.
To change it later, there's a button in *Manage events* at the bottom of the
starter page — no need to re-upload anything.

### 3.2 Put the awards in order

A simple list with ↑↓ buttons. If the slips came back one at a time the order
will be a mess; tidy it here.

### 3.3 Decide who walks on stage

This is where the system earns its keep, because the reality is:

> 176 students win something, 223 awards in total. If everyone walks for every
> award you'll still be there at sunset. Worse, some students walk three times
> while others never get a turn at all.

The system breaks it into four steps:

**Step 1 — tick the awards where everyone walks.** Small awards, or ones where
you want every winner up there in person.

**Step 2 — for crowded awards, send representatives.** Set how many walk, and
optionally a rule:
- one per form (one each from S1–S6)
- one per class
- seniors first / juniors first

**Step 3 — pin anyone who must walk.** Some awards already have a chosen
representative (the team captain, say). Press 📌 next to that student.

**Step 4 — press Smart Suggest.** It fills in every remaining delegated award,
**giving priority to students who haven't been on stage at all** — a student
with three awards steps aside for a student with one.

The picking is plain arithmetic, not AI: the same list always gives the same
answer, and every student who wasn't picked shows the reason ("already
representing award 3.2", "class already has a representative").

Don't like the result? Just change the ticks — **awards you edit by hand are
never overwritten** by a re-run.

> Winners who don't walk don't disappear. They still appear in the student
> lookup, the summary report and the exported list, marked "not on stage" — so
> the programme booklet is still complete.

### 3.4 Assign seats

Press **Auto-assign** and every representative gets a seat in ceremony order;
a student with several awards still gets exactly one. Tap two squares on the
map to swap them.

The map draws the whole hall, so a wrong seats-per-row is obvious at a glance.

### 3.5 Plan the photos

Per award, choose one:

- **One group photo** — simplest; use it whenever the group is small
- **By subcategory** — e.g. Good Student Award splits into Junior and Senior,
  so you get two photos automatically
- **By form** — for the big awards; you can set two classes per photo
- **Custom** — arrange it however you like: move students between photos and
  name each one

You see the result immediately: "Photo 1: 1A+1B, 8 people", "Photo 2: 1C+1D,
6 people"… and that is exactly what the photographer's screen shows on the day.

### 3.6 Final check

The page gives you two lists to check against:

- **Headcount per award** — take it to each teacher-in-charge; a missing row
  shows up straight away
- **Students walking twice or more** — tell your MC and lineup team, they need
  to plan for it

---

## 4. Choosing how to run it

The data is ready. Now decide how the day itself works.

### One device only: a single file

Press **Build my console**, download one HTML file, copy it to the machine
you'll use on the day, and **double-click it**.

No internet required, ever, and nothing to disconnect. The catch: only that
one machine sees it, so other roles work by shouting. Fine for a small
ceremony or a one-person operation.

If you set a passcode, the data inside is encrypted and the passcode opens it.
**Keep it safe — a lost passcode cannot be recovered; you'd rebuild the file
from your roster.**

### Several devices in sync: Google Apps Script (recommended)

Free, uses your Google account, about ten minutes, no command line.

Roughly: open script.google.com, start a project, paste in two files (the
starter page has *Copy* buttons), press Deploy, get a URL, and paste that URL
back into the starter to upload your event.

That URL *is* your console. Send it to the team and everyone follows the
coordinator automatically.

Full steps — including how to get past Google's "unverified app" screen — are
in [gas/README.md](../gas/README.md).

### If you're technical: Vercel + Upstash

Fastest sync, stores past years, switchable from inside the console. About
twenty minutes: fork the repo, import it in Vercel, add Upstash Redis,
redeploy, then upload the event from your own starter page.

### Whichever you choose, do this last

Press **Download full workbook**.

That file holds everything you just set up — photo groupings, representatives,
seat assignments. Next year you only replace the names and upload it again;
nothing else needs redoing.

---

## 5. On the day

Everyone opens the same link, enters the passcode, picks their role. That's it.

Any device can page back and forth with ‹ › to see what's coming
**without affecting the live position**; the moment the coordinator presses
*Advance*, everyone snaps back to live.

**Coordinator** — you are the remote control. Press *Advance* and every device
follows within seconds. You also confirm attendance, switch events, reset, and
read the summary report.

**Registration** — tick students off as they arrive, class by class, then
press *Commit sign-ins*. Signing in doesn't change anyone's status by itself;
the coordinator confirms — which stops a fast finger from causing chaos.

**Lineup** — shows who this award needs and where they're sitting. Tick them
as they queue. If a student has another award coming shortly, the screen
flashes to tell you to **keep them at the side of the stage**. Absent students
are struck through — a representative collects for them.

**MC** — the invite line, the read-aloud list, absentees marked *skip*, and an
advance warning of how many are missing from the next award.

**Awards Prep** — tick each award *Prepped* and *Done*; trophies and notes are
listed on the card.

**Photo / Slides** — each photo shows exactly who should be in it; tick when
taken. Anything missed floats to the top so nothing is forgotten.

**Student Lookup** — leave a device outside the hall and students answer their
own questions: where do I sit, what did I win, how many times do I go up?

> **What if the network drops?** Every device carries on from its last known
> state and catches up when the connection returns. Hosted mode also keeps an
> offline copy, so even if the Wi-Fi dies the ceremony finishes.

---

## 6. Reset after the rehearsal

Run a full rehearsal, then press **Reset live state** on the coordinator
screen.

All progress clears — position, sign-ins, lineup, photos — while the event
data stays exactly as it was.

---

## 7. Next year

Open the starter page, upload last year's *full workbook*, swap in the new
names, deploy.

Hosted modes keep past events and the coordinator can switch between them.

---

## 8. When something goes wrong

**Just want to look at the console?**
Open `console.html?demo=1` (or *Try the demo* on the starter page). Fictional
data loads instantly — no backend, no passcode.

**Opened the console and got "No backend yet"?**
You opened the ceremony page before creating an event. That screen has a
*Try the demo* button and a link back to the starter. On Vercel, a 503 means
Upstash Redis isn't connected yet (Storage → Marketplace → Upstash Redis →
connect → redeploy).

**"This looks like a v1 workbook"?**
An old-format file — copy your data into the current sample workbook.

**Console says "No active event"?**
Tick *set as the active event* when you upload.

**Devices not syncing?**
Check everyone is on the same URL. Single-file builds never sync by design.
On Apps Script, code changes need *Manage deployments → Edit → New version*.

**Google says "this app isn't verified"?**
Press *Advanced → Go to … (unsafe)*. It's your own script; Google shows this
for every personal script.

**The same student appears at two different seats?**
That's a blocking error. One student, one seat — fix the duplicate row.

**Forgotten or want to change the passcode?**
The passcode is the decryption key, so it **cannot be recovered or changed in
place** — hosted or local. To change it: reopen the starter, upload the *full
workbook* you archived, set the new passcode, and upload/build again. (An
event that has no passcode yet can still be given one from *Manage events*.)

**Can I skip the passcode?**
Yes (leave it blank), but then anyone with the file or the link sees every
student's details. The page warns you once when you build.

**Where is my data kept?**
Single file: inside that HTML file (encrypted if you set a passcode).
Apps Script: a spreadsheet called "Prize-Giving Console DB" in your Drive.
Vercel: your own Upstash Redis.

**Still stuck?**
Open an issue on GitHub. Please reproduce it with the sample demo data —
**never upload a real student list**.
