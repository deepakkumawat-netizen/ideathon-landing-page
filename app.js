/* ============================================================
   Ideathon 2026 — registration popup + Google Sheet storage
   ------------------------------------------------------------
   STEP 1: Follow SETUP-GOOGLE-SHEET.txt to deploy the Apps
           Script and copy the Web App URL.
   STEP 2: Paste that URL between the quotes below.
   ============================================================ */
const CONFIG = {
  SHEET_URL: "https://script.google.com/macros/s/AKfycbyGC7dETAoCY59JfmvlJNUw5x1eswOM7rspPnD381t3StzBNFTkq94LjjC96X_fSvfMqg/exec",

  /* --- the popup opening by itself --- */
  AUTO_OPEN          : true,   // false = only opens when a button is clicked
  AUTO_OPEN_DELAY    : 600,    // milliseconds to wait before it appears
  AUTO_OPEN_ONCE     : false,  // true = only once per browsing session
  SKIP_IF_REGISTERED : false,  // true = don't show it to someone already registered
  ALLOW_CLOSE        : true    // false = the student cannot dismiss it (no X, no Esc)
};

/* ---------- modal open / close ---------- */
const modal      = document.getElementById('regModal');
const form       = document.getElementById('regForm');
const successBox = document.getElementById('successBox');
const statusEl   = document.getElementById('formStatus');
const submitBtn  = document.getElementById('submitBtn');

function openForm () {
  // if the last student finished on the success screen, start a clean form
  // (a teacher registering one student after another needs this)
  if (!successBox.hidden) {
    successBox.hidden = true;
    form.hidden = false;
    document.querySelector('.modal-head').hidden = false;
    clearForm();
  }
  resetButton();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('locked');
  // Only jump to the first field with a mouse. On a phone focusing it would
  // pop the keyboard and scroll past the heading and the team/solo choice.
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    setTimeout(() => document.getElementById('fullName').focus({ preventScroll: true }), 220);
  }
}

/* wipes every field back to its starting state */
function clearForm () {
  form.reset();
  document.querySelectorAll('.grade').forEach(x => x.classList.remove('on'));
  gradeInput.value = '';
  teamOnly.hidden = false;   // first chip is "We are a team", so these stay visible
  const choices = document.querySelectorAll('.choice');
  choices.forEach((c, i) => c.classList.toggle('selected', i === 0));
  if (choices[0]) choices[0].querySelector('input').checked = true;
  removeAllMembers();
  applyMode();
  clearErrors();
  clearDraft();
}
function closeForm () {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('locked');
}
document.querySelectorAll('.js-open-form').forEach(b => b.addEventListener('click', openForm));
document.querySelectorAll('.js-close-form').forEach(b => b.addEventListener('click', closeForm));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal.classList.contains('open')) closeForm();
});

/* ALLOW_CLOSE:false hides the X and ignores Esc / clicks outside, so the
   student has to register before reaching the page. The success screen's
   own button still works, so they are never truly trapped. */
if (!CONFIG.ALLOW_CLOSE) {
  document.body.classList.add('no-close');
  document.querySelectorAll('.modal-close, .modal-backdrop').forEach(el => {
    el.classList.remove('js-close-form');
    const clone = el.cloneNode(true);
    el.parentNode.replaceChild(clone, el);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);
}

/* ---------- individual / team toggle ---------- */
const teamOnly = document.getElementById('teamOnly');
document.querySelectorAll('.choice').forEach(choice => {
  choice.addEventListener('click', () => {
    document.querySelectorAll('.choice').forEach(c => c.classList.remove('selected'));
    choice.classList.add('selected');
    choice.querySelector('input').checked = true;
    applyMode();
    saveDraft();
  });
});

function isTeamMode () {
  const picked = document.querySelector('input[name=participation]:checked');
  return !!picked && picked.value === 'Team';
}

/* show or hide everything that only makes sense for a team */
function applyMode () {
  const team = isTeamMode();
  teamOnly.hidden = !team;
  addMemberWrap.hidden = !team;
  captainCard.querySelector('.cap-badge').hidden = !team;
  if (!team) removeAllMembers();
  /* picking "We are a team" means at least two students, so the second
     card is there from the start instead of making them hunt for it */
  if (team) {
    while (studentCount() < MIN_TEAM) addMember(true);
    /* Swapping to Individual and back used to leave the dropdown on its
       old number while the cards had been rebuilt, and the form then
       refused to submit. The dropdown always follows the cards. */
    syncSizeToCards();
  }
  renumberStudents();
}

/* ============================================================
   TEAM MEMBERS  (students 2 to 6)
   Each one gets their own card, and every card ends up as its
   own row in the sheet. The Team Size dropdown and the number
   of cards are kept in step with each other, in both
   directions, so the two can never disagree.
   ============================================================ */
const MAX_STUDENTS   = 6;
const MIN_TEAM       = 2;   // a team is 2 students or more; alone = Individual chip
const studentsWrap   = document.getElementById('studentsWrap');
const captainCard    = document.getElementById('captainCard');
const addMemberWrap  = document.getElementById('addMemberWrap');
const addMemberBtn   = document.getElementById('addMemberBtn');
const memberTpl      = document.getElementById('memberTpl');
const teamSizeEl     = document.getElementById('teamSize');

function memberCards ()  { return Array.from(studentsWrap.querySelectorAll('.member-card')); }
function studentCount () { return 1 + memberCards().length; }

/* "Student 1 / Student 2 ..." and the count on the button */
function renumberStudents () {
  const team = isTeamMode();
  captainCard.querySelector('.stu-n').textContent = team ? 'Student 1' : 'Your details';
  memberCards().forEach((c, i) => {
    c.querySelector('.stu-n').textContent = 'Student ' + (i + 2);
  });
  const n = studentCount();
  document.getElementById('memCount').textContent = n;
  addMemberBtn.disabled = n >= MAX_STUDENTS;

  /* A team may not shrink below two students, so the X is taken away
     from the last remaining member rather than letting them click it
     and then be told off. Someone joining alone uses the other chip. */
  memberCards().forEach(c => {
    const x = c.querySelector('.rm-member');
    if (x) x.hidden = team && n <= MIN_TEAM;
  });
}

function addMember (silent) {
  if (studentCount() >= MAX_STUDENTS) return null;
  const card = memberTpl.content.firstElementChild.cloneNode(true);
  studentsWrap.appendChild(card);
  renumberStudents();
  if (!silent) { syncSizeToCards(); saveDraft(); }
  return card;
}

function removeMember (card, silent) {
  card.remove();
  renumberStudents();
  if (!silent) { syncSizeToCards(); saveDraft(); }
}

function removeAllMembers () {
  memberCards().forEach(c => c.remove());
}

/* card count -> dropdown */
function syncSizeToCards () {
  if (teamSizeEl) teamSizeEl.value = String(studentCount());
  document.getElementById('memberErr').textContent = '';
}

/* dropdown -> card count */
function syncCardsToSize () {
  var want = parseInt(teamSizeEl.value, 10);
  if (!want) return;
  if (isTeamMode() && want < MIN_TEAM) want = MIN_TEAM;
  while (studentCount() < want && studentCount() < MAX_STUDENTS) addMember(true);
  while (studentCount() > want) removeMember(memberCards().pop(), true);
  renumberStudents();
}

addMemberBtn.addEventListener('click', () => {
  const card = addMember(false);
  if (card) card.querySelector('.stu-name').focus();
});

/* the remove button lives inside cloned cards, so listen on the wrapper */
studentsWrap.addEventListener('click', e => {
  const btn = e.target.closest('.rm-member');
  if (btn) removeMember(btn.closest('.member-card'), false);
});

if (teamSizeEl) teamSizeEl.addEventListener('change', () => { syncCardsToSize(); saveDraft(); });

/* ---------- grade picker (one per student card) ---------- */
const gradeInput = document.getElementById('gradeInput');
studentsWrap.addEventListener('click', e => {
  const g = e.target.closest('.grade');
  if (!g) return;
  const card = g.closest('.student-card');
  card.querySelectorAll('.grade').forEach(x => x.classList.remove('on'));
  g.classList.add('on');
  card.querySelector('.grade-input').value = g.dataset.grade;
  const err = card.querySelector('.grade-err');
  if (err) err.textContent = '';
  saveDraft();
});

/* every keystroke and every dropdown change goes straight into the draft */
form.addEventListener('input',  saveDraft);
form.addEventListener('change', saveDraft);

/* the Terms link sits inside the tick box's label, so a plain click would
   both open the page and flip the tick. Stop it reaching the label. */
const termsLink = document.getElementById('termsLink');
if (termsLink) termsLink.addEventListener('click', e => e.stopPropagation());

/* ---------- digits only for phone ---------- */
const phoneEl = document.getElementById('phone');
phoneEl.addEventListener('input', () => {
  phoneEl.value = phoneEl.value.replace(/\D/g, '').slice(0, 10);
});

/* ============================================================
   ONE REGISTRATION PER EMAIL
   The sheet is the real guard. These two checks only warn the
   student earlier so they are not surprised at the last step.
   ============================================================ */
function registeredEmails () {
  try { return JSON.parse(localStorage.getItem('ideathon_emails') || '[]'); }
  catch (_) { return []; }
}
function rememberEmail (email) {
  try {
    const list = registeredEmails();
    const e = String(email).trim().toLowerCase();
    if (e && list.indexOf(e) === -1) {
      list.push(e);
      localStorage.setItem('ideathon_emails', JSON.stringify(list));
    }
  } catch (_) {}
}
function emailUsedHere (email) {
  return registeredEmails().indexOf(String(email).trim().toLowerCase()) !== -1;
}

/* ============================================================
   KEEP WHAT THEY TYPED
   Opening the Terms page, hitting Back, or an accidental reload
   used to wipe the whole form. Every keystroke is now kept in a
   draft on this device and put back when the page returns.
   The draft is deleted the moment the entry is saved.
   ============================================================ */
var DRAFT_KEY = 'ideathon_draft';
var DRAFT_FIELDS = ['teamName', 'teamSize', 'fullName', 'email',
                    'school', 'city', 'phone', 'theme'];

function saveDraft () {
  try {
    const d = {};
    DRAFT_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) d[id] = el.value;
    });
    d.grade = gradeInput ? gradeInput.value : '';
    const picked = document.querySelector('input[name=participation]:checked');
    d.participation = picked ? picked.value : '';
    const agree = document.getElementById('agree');
    d.agree = !!(agree && agree.checked);
    d.members = Array.from(document.querySelectorAll('.member-card')).map(c => ({
      name  : c.querySelector('.stu-name').value,
      email : c.querySelector('.stu-email').value,
      grade : c.querySelector('.grade-input').value
    }));
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch (_) {}
}

function restoreDraft () {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) { return; }
  if (!d) return;

  DRAFT_FIELDS.forEach(id => {
    const el = document.getElementById(id);
    if (el && typeof d[id] === 'string') el.value = d[id];
  });

  if (d.grade) {
    gradeInput.value = d.grade;
    document.querySelectorAll('.grade').forEach(g =>
      g.classList.toggle('on', g.dataset.grade === d.grade));
  }

  if (d.participation) {
    document.querySelectorAll('.choice').forEach(c => {
      const input = c.querySelector('input');
      const on = input.value === d.participation;
      c.classList.toggle('selected', on);
      input.checked = on;
    });
    teamOnly.hidden = d.participation !== 'Team';
  }

  const agree = document.getElementById('agree');
  if (agree) agree.checked = !!d.agree;

  /* rebuild the member cards exactly as they were left */
  removeAllMembers();
  (d.members || []).forEach(m => {
    const card = addMember(true);
    if (!card) return;
    card.querySelector('.stu-name').value  = m.name  || '';
    card.querySelector('.stu-email').value = m.email || '';
    if (m.grade) {
      card.querySelector('.grade-input').value = m.grade;
      card.querySelectorAll('.grade').forEach(g =>
        g.classList.toggle('on', g.dataset.grade === m.grade));
    }
  });
  applyMode();
  /* An old draft can still hold a team size of 1 from before the rule
     changed. That option is gone, so the select would silently go blank;
     fall back to however many cards are actually on screen. */
  if (d.teamSize) teamSizeEl.value = d.teamSize;
  if (isTeamMode() && !teamSizeEl.value) syncSizeToCards();
}

function clearDraft () {
  try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
}

/* live lookup against the sheet as soon as the student leaves the email box */
const emailField = document.getElementById('email');
emailField.addEventListener('blur', async () => {
  const value = emailField.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return;

  if (emailUsedHere(value)) {
    setError(emailField, 'This email is already registered for Ideathon 2026.');
    return;
  }
  if (!CONFIG.SHEET_URL || CONFIG.SHEET_URL.indexOf('PASTE_YOUR') === 0) return;

  try {
    const res = await fetch(CONFIG.SHEET_URL + '?email=' + encodeURIComponent(value));
    const out = await res.json();
    if (out.exists) {
      setError(emailField, 'This email is already registered for Ideathon 2026.');
      rememberEmail(value);
    }
  } catch (_) { /* silent — submit will still catch it */ }
});

/* ---------- validation ---------- */
function setError (el, msg) {
  const field = el.closest('.field');
  const small = field ? field.querySelector('.err') : null;
  if (small) small.textContent = msg || '';
  const target = el.closest('.phone') || el;
  target.classList.toggle('bad', !!msg);
}
function clearErrors () {
  document.querySelectorAll('.err').forEach(e => (e.textContent = ''));
  document.querySelectorAll('.bad').forEach(e => e.classList.remove('bad'));
  statusEl.textContent = '';
  statusEl.className = 'form-status';
}

function validate () {
  clearErrors();
  let ok = true;
  const first = [];

  /* every student card is checked the same way: name, email, grade.
     seen{} also catches the same email typed twice inside one team. */
  const seen = {};
  document.querySelectorAll('.student-card').forEach((card, i) => {
    const who  = i === 0 ? 'your' : 'this student’s';
    const nEl  = card.querySelector('.stu-name');
    const eEl  = card.querySelector('.stu-email');
    const gEl  = card.querySelector('.grade-input');
    const gErr = card.querySelector('.grade-err');

    if (nEl.value.trim().length < 3) {
      setError(nEl, 'Please enter ' + who + ' full name.'); ok = false; first.push(nEl);
    }

    const ev = eEl.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev)) {
      setError(eEl, 'Please enter a valid email address.'); ok = false; first.push(eEl);
    } else if (seen[ev]) {
      setError(eEl, 'This email is already used by another student in this team.');
      ok = false; first.push(eEl);
    } else if (emailUsedHere(ev)) {
      setError(eEl, 'This email is already registered. Use a different email address.');
      ok = false; first.push(eEl);
    } else {
      seen[ev] = true;
    }

    if (!gEl.value) {
      if (gErr) gErr.textContent = 'Please select the grade.';
      ok = false;
    }
  });

  const school = document.getElementById('school');
  if (school.value.trim().length < 3) { setError(school, 'Please enter your school name.'); ok = false; first.push(school); }

  const city = document.getElementById('city');
  if (city.value.trim().length < 2) { setError(city, 'Please enter your city.'); ok = false; first.push(city); }

  if (!/^[6-9]\d{9}$/.test(phoneEl.value)) { setError(phoneEl, 'Enter a valid 10-digit Indian mobile number.'); ok = false; first.push(phoneEl); }

  const isTeam = document.querySelector('input[name=participation]:checked').value === 'Team';
  if (isTeam) {
    const tn = document.getElementById('teamName');
    const ts = document.getElementById('teamSize');
    if (tn.value.trim().length < 2) { setError(tn, 'Please enter a team name.'); ok = false; first.push(tn); }
    if (!ts.value) { setError(ts, 'Select your team size.'); ok = false; first.push(ts); }
    else if (parseInt(ts.value, 10) < MIN_TEAM) {
      setError(ts, 'A team needs at least ' + MIN_TEAM + ' students. Registering on your own? Pick "Individual innovator".');
      ok = false; first.push(ts);
    }
    else if (parseInt(ts.value, 10) !== studentCount()) {
      setError(ts, 'Team size says ' + ts.value + ' but ' + studentCount() +
                   ' student' + (studentCount() === 1 ? '' : 's') + ' are filled in.');
      ok = false; first.push(ts);
    }
  }

  const theme = document.getElementById('theme');
  if (!theme.value) { setError(theme, 'Please choose a theme.'); ok = false; first.push(theme); }

  const agree = document.getElementById('agree');
  if (!agree.checked) {
    setError(agree, 'Please accept the Terms & Conditions to continue.');
    ok = false; first.push(agree);
  }

  if (!ok && first[0]) first[0].focus();
  return ok;
}

/* ---------- submit ---------- */
function makeRegId () {
  return 'IDE26-' + Math.random().toString(36).slice(2, 7).toUpperCase();
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (!validate()) return;

  const regId = makeRegId();
  // NOTE: no timestamp is sent on purpose. The Apps Script stamps the row
  // with the server's own date, so the sheet stores a REAL date that can be
  // sorted and filtered — not text, and not a wrong clock on a student's phone.
  const data = {
    reg_id        : regId,
    participation : document.querySelector('input[name=participation]:checked').value,
    team_name     : document.getElementById('teamName').value.trim(),
    team_size     : document.getElementById('teamSize').value,
    full_name     : document.getElementById('fullName').value.trim(),
    email         : document.getElementById('email').value.trim(),
    grade         : gradeInput.value,
    school        : document.getElementById('school').value.trim(),
    city          : document.getElementById('city').value.trim(),
    phone         : '+91' + phoneEl.value,
    theme         : document.getElementById('theme').value || 'Not sure yet',
    /* students 2..6. The captain is already in full_name/email/grade above,
       so the sheet writes one row for the captain plus one for each of
       these, all sharing the same Registration ID. */
    members       : Array.from(document.querySelectorAll('.member-card')).map(c => ({
      full_name : c.querySelector('.stu-name').value.trim(),
      email     : c.querySelector('.stu-email').value.trim(),
      grade     : c.querySelector('.grade-input').value
    }))
  };

  submitBtn.disabled = true;
  submitBtn.innerHTML = 'Saving...';
  statusEl.className = 'form-status';
  statusEl.textContent = '';

  // keep a local copy so nothing is ever lost
  try {
    const all = JSON.parse(localStorage.getItem('ideathon_regs') || '[]');
    all.push(Object.assign({ saved_at: new Date().toLocaleString('en-IN') }, data));
    localStorage.setItem('ideathon_regs', JSON.stringify(all));
  } catch (_) {}

  if (!CONFIG.SHEET_URL || CONFIG.SHEET_URL.indexOf('PASTE_YOUR') === 0) {
    resetButton();
    statusEl.className = 'form-status bad';
    statusEl.textContent = 'Google Sheet URL is not set yet. See SETUP-GOOGLE-SHEET.txt.';
    return;
  }

  try {
    // text/plain keeps it a "simple request" so the browser skips the CORS preflight
    const res = await fetch(CONFIG.SHEET_URL, {
      method : 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body   : JSON.stringify(data)
    });
    const out = await res.json();

    if (out.result === 'duplicate') {
      showDuplicate(out);
      return;
    }
    if (out.result !== 'success') throw new Error(out.message || 'Sheet rejected the entry');

    rememberEmail(data.email);
    data.members.forEach(m => rememberEmail(m.email));
    clearDraft();
    showSuccess(regId);
  } catch (err) {
    resetButton();
    statusEl.className = 'form-status bad';
    statusEl.textContent = 'Could not save right now. Please check your connection and try again.';
  }
});

function resetButton () {
  submitBtn.disabled = false;
  submitBtn.innerHTML = 'Submit Registration <span class="arr">&rarr;</span>';
}

/* ---------- already-registered message ---------- */
function showDuplicate (out) {
  resetButton();
  const emailEl = document.getElementById('email');
  setError(emailEl, 'This email is already registered for Ideathon 2026.');
  emailEl.focus();
  emailEl.select();

  let extra = '';
  if (out.reg_id) extra = ' Your registration ID is ' + out.reg_id + '.';
  statusEl.className = 'form-status bad';
  statusEl.textContent = 'You have already registered with this email.' + extra +
                         ' Use a different email address if this is for another student.';
  rememberEmail(emailEl.value.trim());
}

function showSuccess (regId) {
  form.hidden = true;
  document.querySelector('.modal-head').hidden = true;
  successBox.hidden = false;
  document.getElementById('regId').textContent = 'Your registration ID: ' + regId;
  modal.querySelector('.modal-box').scrollTop = 0;
}

/* ============================================================
   OPEN THE FORM BY ITSELF WHEN A STUDENT LANDS ON THE PAGE
   Skipped for anyone who has already registered on this device,
   and (by default) shown only once per browsing session so that
   coming back from the Terms page does not pop it up again.
   ============================================================ */
function autoOpenForm () {
  if (modal.classList.contains('open')) return;

  // add ?popup=1 to the address to force it open (handy for testing/demos)
  // add ?popup=0 to stop it opening at all
  var force = null;
  try {
    var q = new URLSearchParams(location.search).get('popup');
    if (q === '1') force = true;
    if (q === '0') force = false;
  } catch (_) {}

  if (force === false) return;

  if (force !== true) {
    if (!CONFIG.AUTO_OPEN) return;

    if (CONFIG.SKIP_IF_REGISTERED && registeredEmails().length > 0) return;

    if (CONFIG.AUTO_OPEN_ONCE) {
      try {
        if (sessionStorage.getItem('ideathon_popup_shown')) return;
        sessionStorage.setItem('ideathon_popup_shown', '1');
      } catch (_) { /* private mode — just show it */ }
    }
  }
  openForm();
}

/* NOTE: this deliberately does NOT wait for window 'load'. That event waits
   for the 9 MB video's metadata and the Google Fonts, so on a slow phone the
   popup could have appeared many seconds late, or not at all. The script sits
   at the end of <body>, so the page is already usable by the time this runs. */
/* set the form to match the chip that is selected (Team by default),
   then put back anything typed before the page was left */
applyMode();
restoreDraft();

setTimeout(autoOpenForm, CONFIG.AUTO_OPEN_DELAY);

/* a quick reset for testing: type  resetIdeathonPopup()  in the console */
window.resetIdeathonPopup = function () {
  try {
    sessionStorage.removeItem('ideathon_popup_shown');
    localStorage.removeItem('ideathon_emails');
    localStorage.removeItem('ideathon_regs');
    localStorage.removeItem('ideathon_draft');
  } catch (_) {}
  location.reload();
};

/* ---------- small touch: shadow on nav after scroll ---------- */
window.addEventListener('scroll', () => {
  document.getElementById('nav').style.boxShadow =
    window.scrollY > 10 ? '0 6px 24px rgba(16,32,60,.07)' : 'none';
});
