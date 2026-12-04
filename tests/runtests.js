const fs = require('fs');
const { sheets } = require('./mocksheet');

/* load the real script, unchanged */
const src = fs.readFileSync('C:/ideathon/apps-script.gs', 'utf8');
eval(src);

function post (payload) {
  const out = doPost({ postData: { contents: JSON.stringify(payload) } });
  return JSON.parse(out.getContent());
}

function dump (title) {
  const s = sheets['Registrations'];
  const last = s.getLastRow();
  console.log('\n   ' + title);
  console.log('   ' + '-'.repeat(96));
  console.log('   ' + ['row', 'Reg ID', 'Part.', 'Team Name', 'Sz', 'Full Name', 'Email', 'Gr', 'Role']
    .map((h, i) => h.padEnd([5, 13, 11, 14, 3, 20, 26, 3, 10][i])).join(''));
  for (let r = 3; r <= last; r++) {
    const g = c => String(s.getRange(r, c).getValue());
    console.log('   ' + [String(r), g(2), g(3), g(4), g(5), g(6), g(7), g(8), g(13)]
      .map((v, i) => v.padEnd([5, 13, 11, 14, 3, 20, 26, 3, 10][i])).join(''));
  }
}

let pass = 0, fail = 0;
function check (label, got, want) {
  const ok = String(got) === String(want);
  console.log('   ' + (ok ? 'PASS  ' : 'FAIL  ') + label.padEnd(58) +
              (ok ? got : 'got ' + got + ', expected ' + want));
  ok ? pass++ : fail++;
}

console.log('\n================================================================');
console.log(' IDEATHON 2026 - APPS SCRIPT TEST RUN');
console.log(' Real doPost, real buildSummary, simulated Google Sheet');
console.log('================================================================');

/* ---------------------------------------------------------------- */
console.log('\n[1] Set up a brand new, empty sheet');
setupAll();
check('Registrations tab created', !!sheets['Registrations'], 'true');
check('Summary tab created',       !!sheets['Summary'],       'true');
check('Role heading in column M',
      sheets['Registrations'].getRange(2, 13).getValue(), 'Role');
check('13 column headings',
      sheets['Registrations'].getRange(2, 1, 1, 13).getValues()[0].filter(Boolean).length, 13);

/* ---------------------------------------------------------------- */
console.log('\n[2] A TEAM OF 5  - the case that was losing students');
const five = post({
  reg_id: 'IDE26-TEAM5', participation: 'Team',
  team_name: 'Rocket Squad', team_size: '5',
  full_name: 'Ravi Sharma',  email: 'ravi@example.com',  grade: '10',
  school: 'Delhi Public School', city: 'Jaipur',
  phone: '+919876500001', theme: 'Healthcare',
  members: [
    { full_name: 'Priya Nair',  email: 'priya@example.com',  grade: '9'  },
    { full_name: 'Aman Verma',  email: 'aman@example.com',   grade: '11' },
    { full_name: 'Neha Gupta',  email: 'neha@example.com',   grade: '8'  },
    { full_name: 'Kabir Singh', email: 'kabir@example.com',  grade: '12' }
  ]
});
check('result',                 five.result, 'success');
check('rows written',           five.rows,   5);
check('first row',              five.row,    3);
dump('What landed in the sheet');

const S = sheets['Registrations'];
check('all 5 share one Registration ID',
      [3, 4, 5, 6, 7].every(r => S.getRange(r, 2).getValue() === 'IDE26-TEAM5'), 'true');
check('all 5 share the team name',
      [3, 4, 5, 6, 7].every(r => S.getRange(r, 4).getValue() === 'Rocket Squad'), 'true');
check('roles read Captain then 4 Members',
      [3, 4, 5, 6, 7].map(r => S.getRange(r, 13).getValue()).join(','),
      'Captain,Member,Member,Member,Member');
check('every student keeps their own grade',
      [3, 4, 5, 6, 7].map(r => S.getRange(r, 8).getValue()).join(','), '10,9,11,8,12');

/* ---------------------------------------------------------------- */
console.log('\n[3] A LONE STUDENT through the Individual chip');
const solo = post({
  reg_id: 'IDE26-SOLO1', participation: 'Individual',
  team_name: '', team_size: '',
  full_name: 'Anjali Rao', email: 'anjali@example.com', grade: '7',
  school: 'St Xavier', city: 'Jaipur', phone: '+919876500002',
  theme: 'Education', members: []
});
check('result',           solo.result, 'success');
check('rows written',     solo.rows,   1);
check('Role = Individual', S.getRange(8, 13).getValue(), 'Individual');
check('Team Name shows a dash', S.getRange(8, 4).getValue(), '-');
check('Team Size shows a dash too', S.getRange(8, 5).getValue(), '-');

/* ---------------------------------------------------------------- */
console.log('\n[4] A TEAM OF 2  - the smallest team allowed');
const two = post({
  reg_id: 'IDE26-TEAM2', participation: 'Team',
  team_name: 'Duo', team_size: '2',
  full_name: 'Isha Jain', email: 'isha@example.com', grade: '9',
  school: 'MNIT School', city: 'Kota', phone: '+919876500003',
  theme: 'Sustainability',
  members: [{ full_name: 'Rohan Das', email: 'rohan@example.com', grade: '9' }]
});
check('result',       two.result, 'success');
check('rows written', two.rows,   2);

/* ---------------------------------------------------------------- */
console.log('\n[5] THE RULES  - every one of these must be refused');

const teamOfOne = post({
  reg_id: 'X1', participation: 'Team', team_name: 'Lonely', team_size: '1',
  full_name: 'Solo Team', email: 'lonely@example.com', grade: '9', members: []
});
check('team of 1 refused', teamOfOne.result, 'error');
console.log('         -> ' + teamOfOne.message);

const tooBig = post({
  reg_id: 'X2', participation: 'Team', team_name: 'Crowd', team_size: '7',
  full_name: 'Cap', email: 'c0@example.com', grade: '9',
  members: [1, 2, 3, 4, 5, 6].map(i => ({ full_name: 'M' + i, email: 'c' + i + '@example.com', grade: '9' }))
});
check('team of 7 refused', tooBig.result, 'error');
console.log('         -> ' + tooBig.message);

const noEmail = post({
  reg_id: 'X3', participation: 'Team', team_name: 'Gap', team_size: '2',
  full_name: 'Cap', email: 'cap3@example.com', grade: '9',
  members: [{ full_name: 'No Email Student', email: '', grade: '9' }]
});
check('member with no email refused', noEmail.result, 'error');
console.log('         -> ' + noEmail.message);

const sameTwice = post({
  reg_id: 'X4', participation: 'Team', team_name: 'Echo', team_size: '2',
  full_name: 'Cap', email: 'echo@example.com', grade: '9',
  members: [{ full_name: 'Clone', email: 'ECHO@example.com', grade: '9' }]
});
check('same email twice in one team refused', sameTwice.result, 'error');
console.log('         -> ' + sameTwice.message);

const already = post({
  reg_id: 'X5', participation: 'Team', team_name: 'Again', team_size: '2',
  full_name: 'New Person', email: 'new@example.com', grade: '9',
  members: [{ full_name: 'Priya Nair', email: 'PRIYA@example.com', grade: '9' }]
});
check('already-registered email refused', already.result, 'duplicate');
console.log('         -> ' + already.message + '  (first registered as ' + already.reg_id + ')');

const rowsNow = S.getLastRow();
check('NOTHING was half-written by the 5 refusals', rowsNow, 10);

/* ---------------------------------------------------------------- */
console.log('\n[6] An individual who somehow sends team mates');
const sneaky = post({
  reg_id: 'IDE26-SNEAK', participation: 'Individual',
  full_name: 'Just Me', email: 'justme@example.com', grade: '10',
  school: 'A School', city: 'Jaipur', phone: '+919876500009', theme: 'Education',
  members: [{ full_name: 'Ghost', email: 'ghost@example.com', grade: '9' }]
});
check('saved as one row, team mates ignored', sneaky.rows, 1);

/* ---------------------------------------------------------------- */
console.log('\n[7] The live email check the form uses while typing');
const known = JSON.parse(doGet({ parameter: { email: 'ravi@example.com' } }).getContent());
const fresh = JSON.parse(doGet({ parameter: { email: 'nobody@example.com' } }).getContent());
check('known email reported as taken', known.exists, 'true');
check('new email reported as free',    fresh.exists, 'false');

/* ---------------------------------------------------------------- */
console.log('\n[8] The Summary dashboard');
buildSummary();
const F = sheets['Summary']._formulas;
const at = (r, c) => F[r + ',' + c] || '(none)';
check('TOTAL STUDENTS tile has a formula', at(6, 2).indexOf('COUNTA') > -1, 'true');
check('SOLO STUDENTS tile has a formula',  at(6, 4).indexOf('COUNTIF') > -1, 'true');
check('TEAMS tile counts Captain rows',    at(6, 6).indexOf('"Captain"') > -1, 'true');
check('LAST 10 leaves Members out',        at(22, 4).indexOf("M <> 'Member'") > -1, 'true');
console.log('\n   TOTAL STUDENTS : ' + at(6, 2));
console.log('   SOLO STUDENTS  : ' + at(6, 4));
console.log('   TEAMS          : ' + at(6, 6));

dump('FINAL STATE OF THE SHEET');

console.log('\n================================================================');
console.log(' ' + pass + ' passed, ' + fail + ' failed');
console.log('================================================================\n');
process.exit(fail ? 1 : 0);
