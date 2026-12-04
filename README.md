# Ideathon 2026 — landing page

MIIC × Codevidhya Ideathon 2026 registration site.
Last worked on: **3 December 2026**

---

## Files

| File | What it is |
|---|---|
| `index.html` | The landing page + registration popup |
| `terms.html` | Terms & Conditions / privacy notice (18 sections) |
| `style.css` | All styling for both pages |
| `app.js` | Popup logic, validation, sends data to the Google Sheet |
| `assets/how-to-apply.mp4` | The "how to register" video in the hero |
| `assets/favicon-mark.png` | Browser tab icon |
| `google-apps-script.gs` | Reference copy of the code running in the Sheet |
| `summary-addon.gs` | Reference copy of the Summary dashboard code |
| `SETUP-GOOGLE-SHEET.txt` | How the Sheet connection was set up |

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

## STILL TO DO

1. **Delete the test registrations** from the Sheet (rows added while testing).
2. **Put the site online.** It currently only exists on this laptop, so students
   cannot reach it. Free options: Netlify (drag this folder onto their site),
   Vercel, or GitHub Pages. Nothing in the code needs to change — the Sheet
   connection works from any domain.
3. **Decide on `ALLOW_CLOSE`.** Currently the popup can be dismissed. Setting it
   to `false` forces registration before seeing the page — raises sign-ups from
   people already interested, but loses visitors who wanted to read what the
   Ideathon is first.
4. **Optional: spam protection.** The Web App URL is visible in `app.js` (normal
   for a static site). Anyone who views source could append junk rows. A shared
   secret key checked by the Apps Script would stop that.
5. **Optional:** replace the reproduced favicon with an official logo file, and
   check the Terms text against the original wording (it was transcribed from a
   screenshot).

---

## When editing

The `?v=NN` on the `style.css` and `app.js` links in both HTML files is a
cache-buster. **Bump the number** after changing CSS or JS, or browsers will
keep serving the old file. Currently at `v=11`.
