/* A small stand-in for Google's Sheet API, just enough to run the real
   Apps Script unchanged and see exactly which rows it would write. */

function makeSheet (name) {
  const cells = {};                       // "r,c" -> value
  const notes = {};
  const formulas = {};
  const key = (r, c) => r + ',' + c;

  const chain = {};                       // every formatting call is a no-op
  ['setFontSize','setFontWeight','setFontColor','setBackground','setWrap',
   'setHorizontalAlignment','setVerticalAlignment','setBorder','merge',
   'breakApart','setFontStyle','clearFormat','setNumberFormat'
  ].forEach(m => { chain[m] = function () { return this; }; });

  function range (r, c, nr, nc) {
    nr = nr || 1; nc = nc || 1;
    const api = Object.create(chain);
    api.setValues = function (vals) {
      for (let i = 0; i < nr; i++)
        for (let j = 0; j < nc; j++) cells[key(r + i, c + j)] = vals[i][j];
      return api;
    };
    api.getValues = function () {
      const out = [];
      for (let i = 0; i < nr; i++) {
        const row = [];
        for (let j = 0; j < nc; j++) {
          const v = cells[key(r + i, c + j)];
          row.push(v === undefined ? '' : v);
        }
        out.push(row);
      }
      return out;
    };
    api.setValue = function (v) { cells[key(r, c)] = v; return api; };
    api.getValue = function () {
      const v = cells[key(r, c)];
      return v === undefined ? '' : v;
    };
    api.getDisplayValue = function () { return String(api.getValue()); };
    api.setFormula = function (f) { formulas[key(r, c)] = f; return api; };
    api.setNote = function (n) { notes[key(r, c)] = n; return api; };
    api.clearContent = function () {
      for (let i = 0; i < nr; i++)
        for (let j = 0; j < nc; j++) delete cells[key(r + i, c + j)];
      return api;
    };
    return api;
  }

  function a1 (ref) {                     // only the forms the script uses
    const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(ref);
    const col = s => s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const r1 = +m[2], c1 = col(m[1]);
    const r2 = m[4] ? +m[4] : r1, c2 = m[3] ? col(m[3]) : c1;
    return range(r1, c1, r2 - r1 + 1, c2 - c1 + 1);
  }

  return {
    _cells: cells, _notes: notes, _formulas: formulas,
    getName: () => name,
    getRange: function (a, b, c, d) {
      return (typeof a === 'string') ? a1(a) : range(a, b, c, d);
    },
    getLastRow: function () {
      let max = 0;
      Object.keys(cells).forEach(k => {
        const r = +k.split(',')[0];
        if (cells[k] !== '' && cells[k] !== undefined && r > max) max = r;
      });
      return max;
    },
    getMaxRows: () => 1000,
    getMaxColumns: () => 26,
    setRowHeight: () => {}, setColumnWidth: () => {},
    setFrozenRows: () => {}, setHiddenGridlines: () => {},
    getCharts: () => [], removeChart: () => {},
    clear: function () { Object.keys(cells).forEach(k => delete cells[k]); },
    clearNotes: function () { Object.keys(notes).forEach(k => delete notes[k]); },
    setActiveSelection: () => {}
  };
}

const sheets = {};
const ss = {
  getSheetByName: n => sheets[n] || null,
  insertSheet: (n) => (sheets[n] = makeSheet(n)),
  getSheets: () => Object.values(sheets),
  deleteSheet: (s) => { delete sheets[s.getName()]; },
  toast: () => {}
};

global.SpreadsheetApp = {
  getActiveSpreadsheet: () => ss,
  BorderStyle: { SOLID: 'SOLID' },
  getUi: () => ({ createMenu: () => ({ addItem () { return this; }, addToUi () {} }),
                  alert: () => {}, ButtonSet: { OK: 'OK' } })
};
global.LockService = {
  getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} })
};
global.ContentService = {
  MimeType: { JSON: 'JSON' },
  createTextOutput: t => ({ _t: t, setMimeType () { return this; }, getContent () { return this._t; } })
};

module.exports = { sheets, ss };
