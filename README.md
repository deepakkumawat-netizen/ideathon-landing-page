# Ideathon 2026 — landing page

**Live:** https://ideathon-2026-1r5s.onrender.com

MIIC × Codevidhya Ideathon 2026 registration site.
Last worked on: **4 December 2026** · Sheet connection verified live

---

## Files

| File | What it is |
|---|---|
| `index.html` | The landing page + registration popup |
| `terms.html` | Terms & Conditions / privacy notice (18 sections) |
| `style.css` | All styling for both pages |
| `app.js` | Popup logic, validation, sends data to the Google Sheet |
| `assets/ideathon-stage-720/1024/1440.{webp,jpg}` | Hero photo — a student pitching on stage beside the Ideathon 2026 banner (3:2, shown uncropped; three sizes, WebP + JPEG fallback) |
| `assets/favicon-mark.png` | Browser tab icon |
| `apps-script.gs` | **The whole Sheet script, one file.** Source of truth |
| `COMPLETE-APPS-SCRIPT.txt` | The same code with paste-and-deploy instructions on top |
| `tests/runtests.js` | 31 checks on `apps-script.gs`, run with `node runtests.js` |
| `tests/mocksheet.js` | A stand-in for Google's Sheet API, so the tests need no network |
| `SETUP-GOOGLE-SHEET.txt` | How the Sheet connection was set up |
| `render.yaml` | Render blueprint — hosting is configured from here, not the dashboard |

---

## How registrations are saved

```
student fills popup  ->  app.js POSTs to the Apps Script Web App
                     ->  Apps Script appends a row to the "Registrations" tab
```

The Web App URL lives in `app.js`, line 9 (`CONFIG.SHEET_URL`).
The Apps Script is **bound to the Sheet**, so it can only ever touch that one
spreadsheet — it cannot reach anything else in Google Drive.

**One registration per email** is enforced inside the Apps Script, so it cannot
be bypassed by clearing the browser or switching device.

**How a team is stored:** one row per student, all sharing the same Registration
ID, Team Name and Theme. Column M (`Role`) reads `Captain`, `Member` or
`Individual`. A team is **2 to 6 students**; anyone taking part alone uses the
*Individual innovator* chip. Both the form and the Apps Script enforce that
range, so the rule holds even if someone posts to the URL directly.

### Testing the Apps Script without touching the real Sheet

```
cd C:\ideathon\tests
node runtests.js
```

`mocksheet.js` stands in for Google's Sheet API, so `apps-script.gs` runs
unchanged in Node and the tests show exactly which rows it would write — teams
of 1/2/5/7, a lone student, missing emails, repeated emails, and the Summary
formulas. Run this after any change to the script, **before** deploying.

### The Google Sheet has two tabs
- **Registrations** — row 1 title bar, row 2 headings, data from row 3
- **Summary** — live dashboard (totals, by grade, by theme, top cities/schools,
  last 10). Built once with `buildSummary`; every figure is a formula so it
  updates by itself.

---

## Popup behaviour

Set at the top of `app.js`:

```js
AUTO_OPEN          : true,   // opens by itself
AUTO_OPEN_DELAY    : 600,    // 0.6s after the page loads
AUTO_OPEN_ONCE     : false,  // false = every page load
SKIP_IF_REGISTERED : false,  // false = shows even to past registrants
ALLOW_CLOSE        : true    // false = student cannot dismiss it
```

Testing helpers:
- `index.html?popup=1` forces the popup open
- `index.html?popup=0` stops it opening
- `resetIdeathonPopup()` in the browser console clears local test data

---

## Verified live — 4 December 2026, 16:00

The one-file script is deployed and the whole path from the form to the Sheet
was tested against the real Web App:

| Test | Result |
|---|---|
| Team of 2 through the real form | `{"result":"success","rows":2}` — both students in the Sheet |
| Team of 5 through the real form | `{"result":"success","rows":5}` — all five in, each with their own grade |
| Team of 1 | refused: *"A team needs at least 2 students…"* |
| Team of 7 | refused: *"A team can hold at most 6 students."* |
| Member with no email | refused |
| Email already registered | refused, and it read the existing name and timestamp back out of the Sheet |
| Control email never sent | correctly reported as not present |

Fingerprint of the live endpoint (open the `/exec` URL in a browser):

```json
{"result":"success","message":"Ideathon 2026 endpoint is live",
 "teams":"2 to 6 students","columns":13}
```

If `teams` and `columns` ever disappear from that reply, the deployment has
been rolled back to an older version — republish with
Deploy → *Manage deployments* → pencil → Version: **New version** → Deploy.

---

The Sheet is clean: every test email used during that run was checked
afterwards through the live `?email=` lookup and all nine came back **gone**.
No `ZZTEST` rows remain.

---

## STILL TO DO

1. **Decide on `ALLOW_CLOSE`.** Currently the popup can be dismissed. Setting it
   to `false` forces registration before seeing the page — raises sign-ups from
   people already interested, but loses visitors who wanted to read what the
   Ideathon is first.
2. **Optional: spam protection.** The Web App URL is visible in `app.js` (normal
   for a static site). Anyone who views source could append junk rows. A shared
   secret key checked by the Apps Script would stop that.
3. **Optional:** replace the reproduced favicon with an official logo file, and
   check the Terms text against the original wording (it was transcribed from a
   screenshot).

---

## Hosting

Live at **https://ideathon-2026-1r5s.onrender.com** (Render added the `-1r5s`
suffix because `ideathon-2026` was already taken platform-wide).

Render reads `render.yaml`, so the service is configured from the repo rather
than by hand. The build copies only the five visitor-facing files into `dist/`:

```
index.html  terms.html  style.css  app.js  assets/
```

The Apps Script, the test suite and these notes stay in the repo but are **not
served**. `dist/` is a build artifact and is gitignored — Render rebuilds it on
every deploy.

Checked locally by running Render's exact build command, serving `dist/` over
HTTP and loading the page: all five files 200, hero image rendered, popup built
its two student cards, no console errors, no sideways scroll.

---

## When editing

The `?v=NN` on the `style.css` and `app.js` links in both HTML files is a
cache-buster. **Bump the number** after changing CSS or JS, or browsers will
keep serving the old file. Currently at `v=19`.
