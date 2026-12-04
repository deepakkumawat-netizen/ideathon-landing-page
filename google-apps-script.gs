/**
 * Ideathon 2026 — Google Sheet receiver
 * ---------------------------------------------------------------
 * 1. Paste this whole file into Extensions > Apps Script of your Sheet.
 * 2. Save, then pick "setupSheet" in the function dropdown and press Run.
 *    -> your sheet instantly gets the Registrations tab with all headings.
 * 3. Deploy > New deployment > Web app
 *       Execute as     : Me
 *       Who has access : Anyone
 * 4. Copy the Web App URL into CONFIG.SHEET_URL inside app.js
 * ---------------------------------------------------------------
 */

var SHEET_NAME = 'Registrations';

var HEADERS = [
  'Timestamp',
  'Registration ID',
  'Participation',
  'Team Name',
  'Team Size',
  'Full Name',
  'Email ID',
  'Grade',
  'School Name',
  'City',
  'Contact Number',
  'Theme',
  'Role'
];

var WIDTHS = [160, 130, 120, 150, 90, 180, 230, 70, 250, 130, 140, 170, 90];


/* =============================================================
   RUN THIS ONCE  ->  builds the sheet so it is readable even
   before a single student registers.
   ============================================================= */
function setupSheet() {
  var sheet = getSheet_();
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Registrations sheet is ready. Headings added.', 'Ideathon 2026', 5);
  return sheet.getName();
}

/* Adds an "Ideathon 2026" menu inside the spreadsheet itself. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Ideathon 2026')
    .addItem('Set up / repair sheet', 'setupSheet')
    .addItem('Count registrations', 'countRegistrations')
    .addToUi();
}

function countRegistrations() {
  var sheet = getSheet_();
  var n = countRows_(sheet);
  SpreadsheetApp.getUi().alert('Ideathon 2026',
    n === 0 ? 'No registrations yet.' : n + ' registration(s) so far.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/* Row 1 = title bar, row 2 = headings, row 3 may hold the placeholder,
   so real entries only start at row 3. */
function countRows_(sheet) {
  var last = sheet.getLastRow();
  if (last < 3) return 0;
  if (String(sheet.getRange(3, 1).getValue()).indexOf('No registrations yet') === 0) return 0;
  return last - 2;
}


/* =============================================================
   Receives a registration from the website form
   ============================================================= */
function doPost(e) {
  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000); // stops two submissions writing to the same rows

    var data  = JSON.parse(e.postData.contents);
    var sheet = getSheet_();

    // ---- build the full list of students ----
    // the captain (or a lone individual) first, then any added members.
    // Each one becomes its own row, all sharing the Registration ID.
    var isTeam   = String(data.participation || '') === 'Team';
    var students = [{
      full_name : String(data.full_name || '').trim(),
      email     : String(data.email || '').trim(),
      grade     : data.grade || '',
      role      : isTeam ? 'Captain' : 'Individual'
    }];

    var members = Array.isArray(data.members) ? data.members : [];
    for (var i = 0; i < members.length; i++) {
      var m = members[i] || {};
      var mEmail = String(m.email || '').trim();
      if (!mEmail && !String(m.full_name || '').trim()) continue; // skip blanks
      students.push({
        full_name : String(m.full_name || '').trim(),
        email     : mEmail,
        grade     : m.grade || '',
        role      : 'Member'
      });
    }

    // ---- a team is 2 to 6 students ----
    // The form already blocks this, but the form runs on the student's
    // own browser, so the sheet checks it again for itself.
    if (isTeam && students.length < 2) {
      return json_({ result: 'error',
                     message: 'A team needs at least 2 students. ' +
                              'Register as an Individual innovator to take part alone.' });
    }
    if (students.length > 6) {
      return json_({ result: 'error',
                     message: 'A team can hold at most 6 students.' });
    }

    // ---- every student needs an email, and none may repeat ----
    var seen = {};
    for (var j = 0; j < students.length; j++) {
      var em = students[j].email;
      if (!em) {
        return json_({ result: 'error',
                       message: 'Every student needs an email address.' });
      }
      var key = em.toLowerCase();
      if (seen[key]) {
        return json_({ result: 'error',
                       message: 'The email ' + em + ' is used twice in this team.' });
      }
      seen[key] = true;
    }

    // ---- ONE REGISTRATION PER EMAIL, checked for all of them ----
    // Done before any writing, so a team is never half saved.
    for (var k = 0; k < students.length; k++) {
      var dupRow = findEmailRow_(sheet, students[k].email);
      if (dupRow > 0) {
        return json_({
          result  : 'duplicate',
          message : 'This email address is already registered for Ideathon 2026.',
          email   : students[k].email,
          reg_id  : sheet.getRange(dupRow, 2).getValue(),
          name    : sheet.getRange(dupRow, 6).getValue(),
          on      : sheet.getRange(dupRow, 1).getDisplayValue()
        });
      }
    }

    clearPlaceholder_(sheet);

    // ---- write every student as their own row, in one go ----
    var stamp = data.timestamp || new Date();
    var rows  = students.map(function (st) {
      return [
        stamp,
        data.reg_id || '',
        data.participation || '',
        data.team_name || '-',
        data.team_size || '-',
        st.full_name,
        st.email,
        st.grade,
        data.school || '',
        data.city || '',
        data.phone || '',
        data.theme || '',
        st.role
      ];
    });

    var start = sheet.getLastRow() + 1;
    sheet.getRange(start, 1, rows.length, HEADERS.length).setValues(rows);
    sheet.getRange(start, 1, rows.length, HEADERS.length)
         .setVerticalAlignment('middle')
         .setFontSize(10);
    sheet.getRange(start, 11, rows.length, 1).setNumberFormat('@'); // +91... stays text
    sheet.getRange(start, 5,  rows.length, 1).setNumberFormat('0');  // team size stays a number

    return json_({
      result  : 'success',
      row     : start,
      rows    : rows.length,
      reg_id  : data.reg_id
    });
  } catch (err) {
    return json_({ result: 'error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function doGet(e) {
  // the form calls this while the student types, to warn them early:
  //   ...../exec?email=someone@example.com   ->  { exists: true|false }
  var email = (e && e.parameter && e.parameter.email) ? e.parameter.email : '';
  if (email) {
    return json_({
      result : 'success',
      email  : email,
      exists : findEmailRow_(getSheet_(), email) > 0
    });
  }
  // open the Web App URL plain in a browser to check the endpoint is alive
  return json_({ result: 'success', message: 'Ideathon 2026 endpoint is live' });
}


/* =============================================================
   Returns the row number holding this email, or 0 if it is new.
   Case and spaces are ignored, so  Ravi@Gmail.com  and
   ravi@gmail.com  count as the same student.
   ============================================================= */
function findEmailRow_(sheet, email) {
  var last = sheet.getLastRow();
  if (last < 3) return 0;

  var target = String(email).trim().toLowerCase();
  var values = sheet.getRange(3, 7, last - 2, 1).getValues(); // column G = Email ID

  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim().toLowerCase() === target) {
      return i + 3;
    }
  }
  return 0;
}


/* =============================================================
   Creates + formats the Registrations tab if it is not there
   ============================================================= */
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
  }

  // --- title banner (row 1) ---
  if (sheet.getRange('A1').getValue() !== 'IDEATHON 2026 — STUDENT REGISTRATIONS') {
    sheet.getRange(1, 1, 1, HEADERS.length)
      .merge()
      .setValue('IDEATHON 2026 — STUDENT REGISTRATIONS')
      .setFontSize(14)
      .setFontWeight('bold')
      .setFontColor('#FFFFFF')
      .setBackground('#0B2A5B')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sheet.setRowHeight(1, 38);
  }

  // --- column headings (row 2) ---
  if (sheet.getRange('A2').getValue() !== HEADERS[0]) {
    sheet.getRange(2, 1, 1, HEADERS.length)
      .setValues([HEADERS])
      .setFontWeight('bold')
      .setFontSize(11)
      .setFontColor('#FFFFFF')
      .setBackground('#1C6EF2')
      .setHorizontalAlignment('left')
      .setVerticalAlignment('middle')
      .setWrap(true);
    sheet.setRowHeight(2, 34);

    for (var i = 0; i < WIDTHS.length; i++) {
      sheet.setColumnWidth(i + 1, WIDTHS[i]);
    }

    sheet.setFrozenRows(2);

    // helpful hover notes so a viewer knows what each column means
    sheet.getRange(2, 3).setNote('Individual innovator, or a team of 2-6 students');
    sheet.getRange(2, 4).setNote('Shows "-" for individual entries');
    sheet.getRange(2, 8).setNote('Student grade, 6 to 12');
    sheet.getRange(2, 12).setNote('Theme the student chose on the form (required)');
    sheet.getRange(2, 13).setNote('Captain, Member or Individual. A team writes one row per student, all sharing a Registration ID.');

    // a light placeholder line so the empty sheet does not look broken
    sheet.getRange(3, 1)
      .setValue('No registrations yet — new entries from the website will appear here automatically.')
      .setFontColor('#8A98AC')
      .setFontStyle('italic');
  }

  // --- upgrade an older sheet -------------------------------------
  // The heading block above only runs on a brand new sheet. A sheet that
  // was set up before teams wrote one row per student still has 12
  // columns, so add the Role heading on its own and widen the banner.
  if (sheet.getRange(2, 13).getValue() !== 'Role') {
    sheet.getRange(2, 13)
      .setValue('Role')
      .setFontWeight('bold').setFontSize(11)
      .setFontColor('#FFFFFF').setBackground('#1C6EF2')
      .setHorizontalAlignment('left').setVerticalAlignment('middle').setWrap(true)
      .setNote('Captain, Member or Individual. A team writes one row per student, all sharing a Registration ID.');
    sheet.setColumnWidth(13, 90);

    var banner = sheet.getRange(1, 1, 1, HEADERS.length);
    try {
      banner.breakApart();
      banner.merge()
        .setValue('IDEATHON 2026 — STUDENT REGISTRATIONS')
        .setFontSize(14).setFontWeight('bold')
        .setFontColor('#FFFFFF').setBackground('#0B2A5B')
        .setHorizontalAlignment('center').setVerticalAlignment('middle');
    } catch (ignore) {}
  }

  // delete any leftover default "Sheet1"
  var extra = ss.getSheetByName('Sheet1');
  if (extra && ss.getSheets().length > 1 && extra.getLastRow() === 0) {
    ss.deleteSheet(extra);
  }

  return sheet;
}

/* Removes the "No registrations yet" line the moment a real entry arrives,
   so the first student lands on row 3 and not row 4. */
function clearPlaceholder_(sheet) {
  var a3 = String(sheet.getRange(3, 1).getValue());
  if (a3.indexOf('No registrations yet') === 0) {
    sheet.getRange(3, 1, 1, HEADERS.length).clearContent().clearFormat();
  }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
