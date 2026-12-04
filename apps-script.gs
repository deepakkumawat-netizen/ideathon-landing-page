/**
 * ===================================================================
 *  IDEATHON 2026  -  COMPLETE GOOGLE SHEET SCRIPT
 *  MIIC x Codevidhya  .  4 December 2026
 * ===================================================================
 *
 *  ONE file does everything. There is no second file any more.
 *
 *    - receives registrations from the website
 *    - writes ONE ROW PER STUDENT, so a team of five makes five rows
 *      that share one Registration ID
 *    - refuses a duplicate email, and refuses a team outside 2 to 6
 *    - builds and rebuilds the Summary dashboard
 *
 *  HOW A TEAM IS STORED
 *  --------------------
 *  Registration ID  Team Name     Full Name    Grade  Role
 *  IDE26-AB12C      Rocket Squad  Ravi Sharma  9      Captain
 *  IDE26-AB12C      Rocket Squad  Priya Nair   8      Member
 *  IDE26-AB12C      Rocket Squad  Aman Verma   10     Member
 *
 *  A student taking part alone comes in through the "Individual
 *  innovator" chip and makes a single row with Role = Individual.
 * ===================================================================
 */

var SHEET_NAME   = 'Registrations';
var SUMMARY_NAME = 'Summary';

/* A team is 2 to 6 students. Alone is not a team - that is the
   "Individual innovator" chip on the form. */
var MIN_TEAM = 2;
var MAX_TEAM = 6;

var HEADERS = [
  'Timestamp',        /* A */
  'Registration ID',  /* B */
  'Participation',    /* C */
  'Team Name',        /* D */
  'Team Size',        /* E */
  'Full Name',        /* F */
  'Email ID',         /* G */
  'Grade',            /* H */
  'School Name',      /* I */
  'City',             /* J */
  'Contact Number',   /* K */
  'Theme',            /* L */
  'Role'              /* M */
];

var WIDTHS = [160, 130, 120, 150, 90, 180, 230, 70, 250, 130, 140, 170, 90];

/* A single quote, kept out of the formula strings further down so the
   QUERY formulas stay readable instead of a thicket of escapes. */
var Q = String.fromCharCode(39);


/* ===================================================================
   MENU  -  appears inside the spreadsheet after one reload
   =================================================================== */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Ideathon 2026')
    .addItem('Set up / repair everything', 'setupAll')
    .addItem('Rebuild the Summary tab', 'buildSummary')
    .addItem('Count registrations', 'countRegistrations')
    .addToUi();
}

/* ===================================================================
   RUN THIS ONCE after pasting. Does both jobs, so there is only one
   function to remember. Safe to run again at any time - it never
   deletes a registration.
   =================================================================== */
function setupAll() {
  getSheet_();
  buildSummary();
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Registrations tab ready and Summary rebuilt.', 'Ideathon 2026', 6);
}

/* kept so an older habit still works */
function setupSheet() {
  getSheet_();
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Registrations tab is ready.', 'Ideathon 2026', 5);
}

function countRegistrations() {
  var n = countRows_(getSheet_());
  SpreadsheetApp.getUi().alert('Ideathon 2026',
    n === 0 ? 'No registrations yet.' : n + ' student row(s) so far.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}


/* ===================================================================
   THE WEB APP  -  this is what the website talks to
   =================================================================== */
function doPost(e) {
  var lock = LockService.getScriptLock();

  try {
    /* stops two students submitting at the same instant from being
       handed the same rows */
    lock.waitLock(30000);

    if (!e || !e.postData || !e.postData.contents) {
      return json_({ result: 'error', message: 'No registration data arrived.' });
    }

    var data  = JSON.parse(e.postData.contents);
    var sheet = getSheet_();

    var isTeam   = String(data.participation || '') === 'Team';
    var students = collectStudents_(data, isTeam);

    /* ---- a team is 2 to 6 students ---------------------------------
       The form blocks this already, but the form runs on the student's
       own browser, so the sheet checks it again for itself. */
    if (isTeam && students.length < MIN_TEAM) {
      return json_({ result: 'error',
        message: 'A team needs at least ' + MIN_TEAM + ' students. ' +
                 'Register as an Individual innovator to take part alone.' });
    }
    if (students.length > MAX_TEAM) {
      return json_({ result: 'error',
        message: 'A team can hold at most ' + MAX_TEAM + ' students.' });
    }

    /* ---- every student needs an email, and none may repeat ---- */
    var seen = {};
    for (var i = 0; i < students.length; i++) {
      var em = students[i].email;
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

    /* ---- one registration per email, checked for ALL of them -------
       Done before anything is written, so a team is never half saved. */
    for (var j = 0; j < students.length; j++) {
      var dup = findEmailRow_(sheet, students[j].email);
      if (dup > 0) {
        return json_({
          result  : 'duplicate',
          message : 'This email address is already registered for Ideathon 2026.',
          email   : students[j].email,
          reg_id  : sheet.getRange(dup, 2).getValue(),
          name    : sheet.getRange(dup, 6).getValue(),
          on      : sheet.getRange(dup, 1).getDisplayValue()
        });
      }
    }

    clearPlaceholder_(sheet);

    /* ---- build every row, then write them in ONE go ---- */
    var stamp = new Date();
    var rows  = students.map(function (st) {
      return [
        stamp,
        data.reg_id        || '',
        data.participation || '',
        data.team_name     || '-',
        /* a dash, not a 1, for someone taking part on their own - the
           Summary counts teams from column M, so a stray 1 here would
           read as a one-person team that cannot exist */
        isTeam ? (data.team_size || students.length) : '-',
        st.full_name,
        st.email,
        st.grade,
        data.school        || '',
        data.city          || '',
        data.phone         || '',
        data.theme         || 'Not sure yet',
        st.role
      ];
    });

    var start = sheet.getLastRow() + 1;
    sheet.getRange(start, 1, rows.length, HEADERS.length).setValues(rows);
    sheet.getRange(start, 1, rows.length, HEADERS.length)
         .setVerticalAlignment('middle')
         .setFontSize(10);
    sheet.getRange(start, 11, rows.length, 1).setNumberFormat('@');  /* +91... stays text */
    sheet.getRange(start,  5, rows.length, 1).setNumberFormat('0');  /* size stays a number */

    return json_({
      result : 'success',
      row    : start,
      rows   : rows.length,
      reg_id : data.reg_id
    });

  } catch (err) {
    return json_({ result: 'error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}


function doGet(e) {
  /* the form calls this while the student types, to warn them early:
     .../exec?email=someone@example.com   ->   { exists: true|false } */
  var email = (e && e.parameter && e.parameter.email) ? e.parameter.email : '';
  if (email) {
    return json_({
      result : 'success',
      email  : email,
      exists : findEmailRow_(getSheet_(), email) > 0
    });
  }
  /* open the /exec URL plain in a browser to check the endpoint is alive */
  return json_({
    result  : 'success',
    message : 'Ideathon 2026 endpoint is live',
    teams   : MIN_TEAM + ' to ' + MAX_TEAM + ' students',
    columns : HEADERS.length
  });
}


/* ===================================================================
   Turns one submission into a list of students.
   The captain (or a lone individual) is always first.
   =================================================================== */
function collectStudents_(data, isTeam) {
  var students = [{
    full_name : String(data.full_name || '').trim(),
    email     : String(data.email || '').trim(),
    grade     : data.grade || '',
    role      : isTeam ? 'Captain' : 'Individual'
  }];

  /* An individual has no team mates, so anything sent in members is
     ignored rather than quietly saved against the wrong chip. */
  if (!isTeam) return students;

  var members = Array.isArray(data.members) ? data.members : [];
  for (var i = 0; i < members.length; i++) {
    var m = members[i] || {};
    var name  = String(m.full_name || '').trim();
    var email = String(m.email || '').trim();
    if (!name && !email) continue;          /* an empty card is not a student */
    students.push({
      full_name : name,
      email     : email,
      grade     : m.grade || '',
      role      : 'Member'
    });
  }
  return students;
}


/* ===================================================================
   Row number holding this email, or 0 if it is new.
   Case and spaces are ignored, so Ravi@Gmail.com and ravi@gmail.com
   count as the same student.
   =================================================================== */
function findEmailRow_(sheet, email) {
  var last = sheet.getLastRow();
  if (last < 3) return 0;

  var target = String(email).trim().toLowerCase();
  if (!target) return 0;

  var values = sheet.getRange(3, 7, last - 2, 1).getValues();   /* column G */
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim().toLowerCase() === target) return i + 3;
  }
  return 0;
}


/* ===================================================================
   Creates and formats the Registrations tab if it is not there,
   and upgrades an older 12-column sheet to 13 without losing data.
   =================================================================== */
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME, 0);

  var TITLE = 'IDEATHON 2026 - STUDENT REGISTRATIONS';

  /* --- title banner (row 1) --- */
  if (sheet.getRange('A1').getValue() !== TITLE) {
    sheet.getRange(1, 1, 1, HEADERS.length).merge()
      .setValue(TITLE)
      .setFontSize(14).setFontWeight('bold')
      .setFontColor('#FFFFFF').setBackground('#0B2A5B')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    sheet.setRowHeight(1, 38);
  }

  /* --- column headings (row 2) --- */
  if (sheet.getRange('A2').getValue() !== HEADERS[0]) {
    sheet.getRange(2, 1, 1, HEADERS.length)
      .setValues([HEADERS])
      .setFontWeight('bold').setFontSize(11)
      .setFontColor('#FFFFFF').setBackground('#1C6EF2')
      .setHorizontalAlignment('left').setVerticalAlignment('middle')
      .setWrap(true);
    sheet.setRowHeight(2, 34);

    for (var i = 0; i < WIDTHS.length; i++) sheet.setColumnWidth(i + 1, WIDTHS[i]);
    sheet.setFrozenRows(2);

    sheet.getRange(3, 1)
      .setValue('No registrations yet - new entries from the website will appear here automatically.')
      .setFontColor('#8A98AC').setFontStyle('italic');
  }

  /* --- the Role column, added to a sheet set up before teams -------
     The block above only runs on a brand new sheet, so an existing
     sheet would never gain the 13th heading on its own. */
  if (sheet.getRange(2, 13).getValue() !== 'Role') {
    sheet.getRange(2, 13).setValue('Role')
      .setFontWeight('bold').setFontSize(11)
      .setFontColor('#FFFFFF').setBackground('#1C6EF2')
      .setHorizontalAlignment('left').setVerticalAlignment('middle').setWrap(true);
    sheet.setColumnWidth(13, 90);

    try {
      var banner = sheet.getRange(1, 1, 1, HEADERS.length);
      banner.breakApart();
      banner.merge()
        .setValue(TITLE)
        .setFontSize(14).setFontWeight('bold')
        .setFontColor('#FFFFFF').setBackground('#0B2A5B')
        .setHorizontalAlignment('center').setVerticalAlignment('middle');
    } catch (ignore) {}
  }

  /* --- hover notes, refreshed every time so they stay truthful --- */
  sheet.getRange(2,  3).setNote('Individual innovator, or a team of ' + MIN_TEAM + '-' + MAX_TEAM + ' students');
  sheet.getRange(2,  4).setNote('Shows a dash for individual entries');
  sheet.getRange(2,  5).setNote('How many students are in this team. A dash for an individual.');
  sheet.getRange(2,  8).setNote('Student grade, 6 to 12');
  sheet.getRange(2, 12).setNote('Theme chosen on the form. Defaults to "Not sure yet".');
  sheet.getRange(2, 13).setNote('Captain, Member or Individual. A team writes one row per student, all sharing a Registration ID.');

  /* delete any leftover empty default "Sheet1" */
  var extra = ss.getSheetByName('Sheet1');
  if (extra && ss.getSheets().length > 1 && extra.getLastRow() === 0) ss.deleteSheet(extra);

  return sheet;
}


/* Removes the "No registrations yet" line the moment a real entry
   arrives, so the first student lands on row 3 and not row 4. */
function clearPlaceholder_(sheet) {
  var a3 = String(sheet.getRange(3, 1).getValue());
  if (a3.indexOf('No registrations yet') === 0) {
    sheet.getRange(3, 1, 1, HEADERS.length).clearContent().clearFormat();
  }
}

/* Row 1 is the title bar, row 2 the headings, so data starts at row 3. */
function countRows_(sheet) {
  var last = sheet.getLastRow();
  if (last < 3) return 0;
  if (String(sheet.getRange(3, 1).getValue()).indexOf('No registrations yet') === 0) return 0;
  return last - 2;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


/* ===================================================================
   THE SUMMARY DASHBOARD
   Every figure is a live formula, so it keeps itself up to date as
   students register. Running this again just rebuilds the tab.
   =================================================================== */
var COL_W = [40, 200, 90, 200, 90, 200, 90];

function buildSummary() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s  = ss.getSheetByName(SUMMARY_NAME);
  var D  = SHEET_NAME;

  if (s) {
    /* break every merge FIRST - clear() leaves merges behind and the
       rebuild would then fail on overlapping merged ranges */
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).breakApart();
    s.clear();
    s.clearNotes();
    s.getCharts().forEach(function (c) { s.removeChart(c); });
  } else {
    s = ss.insertSheet(SUMMARY_NAME, 1);
  }

  s.setHiddenGridlines(true);
  for (var i = 0; i < COL_W.length; i++) s.setColumnWidth(i + 1, COL_W[i]);

  /* ---------- title ---------- */
  s.getRange('B2:G2').merge()
    .setValue('IDEATHON 2026 - REGISTRATION SUMMARY')
    .setFontSize(16).setFontWeight('bold')
    .setFontColor('#FFFFFF').setBackground('#0B2A5B')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  s.setRowHeight(2, 42);

  s.getRange('B3:G3').merge()
    .setFormula('="Updates by itself as students register.   Opened: "&TEXT(NOW(),"d mmm yyyy, h:mm am/pm")')
    .setFontSize(10).setFontColor('#7A8AA3').setHorizontalAlignment('center');

  /* ---------- headline tiles ---------- */
  /* every student has their own row, so column G counts students */
  tile_(s, 5, 2, 'TOTAL STUDENTS', '=COUNTA(' + D + '!G3:G)', '#1C6EF2');

  /* a team is 2 to 6 now, so anyone alone came through the Individual
     chip. The second term only catches size-1 rows saved before that
     rule came in, and costs nothing once there are none. */
  tile_(s, 5, 4, 'SOLO STUDENTS',
        '=COUNTIF(' + D + '!C3:C,"Individual")+COUNTIFS(' + D + '!C3:C,"Team",' + D + '!E3:E,1)',
        '#F6821F');

  /* only the Captain row counts, so a team of four counts once */
  tile_(s, 5, 6, 'TEAMS',
        '=COUNTIFS(' + D + '!C3:C,"Team",' + D + '!M3:M,"Captain")',
        '#35A353');

  /* ---------- three blocks ---------- */
  head_(s, 9, 2, 'STUDENTS BY GRADE');
  head_(s, 9, 4, 'INTEREST BY THEME');
  head_(s, 9, 6, 'TOP CITIES');

  var gradeRows = [];
  for (var g = 6; g <= 12; g++) {
    gradeRows.push(['Grade ' + g, '=COUNTIF(' + D + '!H3:H,' + g + ')']);
  }
  writeBlock_(s, 10, 2, gradeRows);

  /* the theme belongs to the whole entry, so Member rows are skipped
     or a team of four would count its theme four times */
  var themes = ['Healthcare', 'Rural Development', 'Education',
                'Sustainability', 'Innovation for Good', 'Not sure yet'];
  writeBlock_(s, 10, 4, themes.map(function (t) {
    return [t, '=COUNTIFS(' + D + '!L3:L,"' + t + '",' + D + '!M3:M,"<>Member")'];
  }));

  /* label count(J) with an empty name kills the stray "count" header
     QUERY adds to every aggregate; the IF keeps it quiet until data
     arrives */
  s.getRange(10, 6).setFormula(
    '=IF(COUNTA(' + D + '!J3:J)=0,"No registrations yet",IFERROR(QUERY(' + D + '!J3:J,' +
    '"select J, count(J) where J is not null group by J order by count(J) desc limit 10 label count(J) ' +
    Q + Q + '",0),"No registrations yet"))');

  /* ---------- bottom row ---------- */
  head_(s, 21, 2, 'TOP SCHOOLS');
  head_(s, 21, 4, 'LAST 10 REGISTRATIONS');
  s.getRange(21, 4, 1, 4).setNote(
    'Name, Grade, School and City of the ten most recent entries. ' +
    'Team mates are left out so each team appears once.');

  s.getRange(22, 2).setFormula(
    '=IF(COUNTA(' + D + '!I3:I)=0,"No registrations yet",IFERROR(QUERY(' + D + '!I3:I,' +
    '"select I, count(I) where I is not null group by I order by count(I) desc limit 10 label count(I) ' +
    Q + Q + '",0),"No registrations yet"))');

  /* F=Full Name, H=Grade, I=School, J=City - newest first by A */
  s.getRange(22, 4).setFormula(
    '=IF(COUNTA(' + D + '!F3:F)=0,"No registrations yet",IFERROR(QUERY(' + D + '!A3:M,' +
    '"select F, H, I, J where F is not null and M <> ' + Q + 'Member' + Q +
    ' order by A desc limit 10",0),"No registrations yet"))');

  s.setActiveSelection('B2');
}


/* ---------- small building blocks for the dashboard ---------- */

/* a big coloured number tile spanning two columns */
function tile_(sheet, row, col, label, formula, colour) {
  sheet.getRange(row, col, 1, 2).merge()
    .setValue(label)
    .setFontSize(9).setFontWeight('bold').setFontColor('#FFFFFF')
    .setBackground(colour)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(row, 26);

  sheet.getRange(row + 1, col, 1, 2).merge()
    .setFormula(formula)
    .setFontSize(30).setFontWeight('bold').setFontColor('#0B2A5B')
    .setBackground('#F5F9FF')
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setBorder(true, true, true, true, false, false, '#E3EAF5',
               SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(row + 1, 62);
}

/* a blue section heading spanning two columns */
function head_(sheet, row, col, text) {
  sheet.getRange(row, col, 1, 2).merge()
    .setValue(text)
    .setFontSize(11).setFontWeight('bold').setFontColor('#FFFFFF')
    .setBackground('#1C6EF2')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(row, 28);
}

/* label + live count, row after row */
function writeBlock_(sheet, row, col, rows) {
  for (var i = 0; i < rows.length; i++) {
    sheet.getRange(row + i, col).setValue(rows[i][0]).setFontSize(11);
    sheet.getRange(row + i, col + 1).setFormula(rows[i][1])
      .setFontSize(11).setFontWeight('bold').setFontColor('#1C6EF2')
      .setHorizontalAlignment('center');
  }
  sheet.getRange(row, col, rows.length, 2)
    .setBorder(true, true, true, true, true, true, '#E3EAF5',
               SpreadsheetApp.BorderStyle.SOLID);
}
