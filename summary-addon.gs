/**
 * Ideathon 2026 — Summary dashboard  (ADD-ON FILE)
 * ---------------------------------------------------------------
 * This is a SECOND file. Do NOT paste it over your existing code.
 *
 * In the Apps Script editor:
 *    Files  >  +  >  Script   ->  name it:  Summary
 *    Delete the sample line, paste this whole file in, Ctrl+S
 *
 * Then pick  buildSummary  in the function dropdown and press Run.
 * You only ever need to run it once — every number on the tab is a
 * live formula, so it updates by itself as students register.
 * (Running it again is safe: it rebuilds the tab from scratch.)
 * ---------------------------------------------------------------
 */

var SUMMARY_NAME = 'Summary';
var DATA = 'Registrations';

/* column widths  A   B    C   D    E   F    G  */
var COL_W = [40, 200, 90, 200, 90, 200, 90];


function buildSummary() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SUMMARY_NAME);

  if (s) {
    // break every merge FIRST — clear() leaves merges behind and the
    // rebuild would then fail on overlapping merged ranges
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).breakApart();
    s.clear();
    s.clearNotes();
    s.getCharts().forEach(function (c) { s.removeChart(c); });
  } else {
    s = ss.insertSheet(SUMMARY_NAME, 1);
  }

  s.setHiddenGridlines(true);
  for (var i = 0; i < COL_W.length; i++) {
    s.setColumnWidth(i + 1, COL_W[i]);
  }

  // ---------- title ----------
  s.getRange('B2:G2').merge()
    .setValue('IDEATHON 2026 — REGISTRATION SUMMARY')
    .setFontSize(16).setFontWeight('bold')
    .setFontColor('#FFFFFF').setBackground('#0B2A5B')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  s.setRowHeight(2, 42);

  s.getRange('B3:G3').merge()
    .setFormula('="Updates by itself as students register.   Opened: "&TEXT(NOW(),"d mmm yyyy, h:mm am/pm")')
    .setFontSize(10).setFontColor('#7A8AA3').setHorizontalAlignment('center');

  // ---------- headline tiles (each spans 2 columns, all equal width) ----------
  // every student now has their own row, so column G counts students
  tile_(s, 5, 2, 'TOTAL STUDENTS', '=COUNTA(' + DATA + '!G3:G)', '#1C6EF2');
  // A student joining alone can arrive two ways: the "Individual innovator"
  // chip, or the "We are a team" chip (the default) left at size 1. Both are
  // one student, so both count as solo; a team only counts from 2 upward.
  tile_(s, 5, 4, 'SOLO STUDENTS',
        '=COUNTIF(' + DATA + '!C3:C,"Individual")+COUNTIFS(' + DATA + '!C3:C,"Team",' + DATA + '!E3:E,1)',
        '#F6821F');
  // only the Captain row is counted, so a team of four counts once
  tile_(s, 5, 6, 'TEAMS (2+)',
        '=COUNTIFS(' + DATA + '!C3:C,"Team",' + DATA + '!E3:E,">=2",' + DATA + '!M3:M,"Captain")',
        '#35A353');

  // ---------- row of three blocks ----------
  head_(s, 9, 2, 'STUDENTS BY GRADE');
  head_(s, 9, 4, 'INTEREST BY THEME');
  head_(s, 9, 6, 'TOP CITIES');

  var gradeRows = [];
  for (var g = 6; g <= 12; g++) {
    gradeRows.push(['Grade ' + g, '=COUNTIF(' + DATA + '!H3:H,' + g + ')']);
  }
  writeBlock_(s, 10, 2, gradeRows);

  var themes = ['Healthcare', 'Rural Development', 'Education',
                'Sustainability', 'Innovation for Good', 'Not sure yet'];
  // the theme belongs to the whole entry, so skip the Member rows or a
  // team of four would count its theme four times
  writeBlock_(s, 10, 4, themes.map(function (t) {
    return [t, '=COUNTIFS(' + DATA + '!L3:L,"' + t + '",' + DATA + '!M3:M,"<>Member")'];
  }));

  // city column is J on the Registrations tab.
  // "label count(J) ''" kills the stray "count" header QUERY adds to
  // every aggregate, and the IF keeps it quiet until data arrives.
  s.getRange(10, 6).setFormula(
    '=IF(COUNTA(' + DATA + '!J3:J)=0,"No registrations yet",IFERROR(QUERY(' + DATA + '!J3:J,' +
    '"select J, count(J) where J is not null group by J order by count(J) desc limit 10 label count(J) \'\'",0),' +
    '"No registrations yet"))');

  // ---------- bottom row ----------
  head_(s, 21, 2, 'TOP SCHOOLS');
  head_(s, 21, 4, 'LAST 10 REGISTRATIONS');  // captains and individuals only
  s.getRange(21, 4, 1, 4).setNote(
    'Name, Grade, School and City of the ten most recent entries.');

  // school column is I
  s.getRange(22, 2).setFormula(
    '=IF(COUNTA(' + DATA + '!I3:I)=0,"No registrations yet",IFERROR(QUERY(' + DATA + '!I3:I,' +
    '"select I, count(I) where I is not null group by I order by count(I) desc limit 10 label count(I) \'\'",0),' +
    '"No registrations yet"))');

  // F=Full Name, H=Grade, I=School, J=City — ordered by A (Timestamp)
  s.getRange(22, 4).setFormula(
    '=IF(COUNTA(' + DATA + '!F3:F)=0,"No registrations yet",IFERROR(QUERY(' + DATA + '!A3:M,' +
    '"select F, H, I, J where F is not null and M <> ' + "'Member'" + ' order by A desc limit 10",0),' +
    '"No registrations yet"))');

  s.setActiveSelection('B2');
  ss.toast('Summary built. It refreshes by itself from now on.', 'Ideathon 2026', 6);
}


/* ---------- little helpers ---------- */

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
