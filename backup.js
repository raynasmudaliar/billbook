/* Backup file format and its strict checks. A bad file is rejected before anything is touched. */
(function () {
'use strict';
var M = window.Money;
function need(ok) { if (!ok) throw new Error('This is not a valid Bill Book backup file.'); }
function int(v, min, max) { return Number.isSafeInteger(v) && v >= min && v <= max; }
function str(v, max) { return typeof v === 'string' && v.length <= max; }

function checkShop(s) {
  need(s && str(s.name, 60) && str(s.address, 160) && str(s.phone, 20) && str(s.gstin, 15) &&
       str(s.upi, 330) && str(s.payee, 60) && ['add', 'incl'].includes(s.taxMode) &&
       typeof s.roundOff === 'boolean' && int(s.defaultTaxBp, 0, 10000));
  need(!s.upi || M.UPI_RE.test(s.upi));
}

function validate(d) {
  need(d && d.app === 'billbook' && d.version === 1 && Array.isArray(d.items) && Array.isArray(d.bills));
  need(int(d.nextNo, 1, 1e9));
  if (d.shop) checkShop(d.shop);
  var ids = new Set(), nos = new Set();
  d.items.forEach(function (i) {
    need(i && int(i.id, 1, 1e12) && !ids.has(i.id) && str(i.name, 60) && i.name && str(i.unit, 10) &&
         int(i.price, 0, M.LIMITS.price) && int(i.taxBp, 0, 10000));
    ids.add(i.id);
  });
  d.bills.forEach(function (b) {
    need(b && int(b.no, 1, 1e9) && !nos.has(b.no) && /^\d{4}-\d\d-\d\d$/.test(b.day) &&
         int(b.createdAt, 0, 1e14) && Array.isArray(b.lines) && b.lines.length > 0 &&
         b.lines.length <= M.LIMITS.lines && ['amt', 'pct'].includes(b.discType) &&
         int(b.discValue, 0, M.LIMITS.bill) && ['add', 'incl'].includes(b.taxMode) &&
         typeof b.roundOff === 'boolean' && b.totals);
    checkShop(b.shop);
    b.lines.forEach(function (l) {
      need(l && str(l.name, 60) && str(l.unit, 10) && int(l.price, 0, M.LIMITS.price) &&
           int(l.qty, 1, M.LIMITS.qty) && int(l.taxBp, 0, 10000));
    });
    /* Recalculate and compare, so a damaged or edited file cannot bring in wrong totals. */
    var t = M.compute(b);
    need(!t.error && JSON.stringify(t) === JSON.stringify(b.totals));
    nos.add(b.no);
  });
  return d;
}

window.Backup = {
  validate: validate,
  create: function () {
    return Promise.all([DB.get('shop'), DB.get('nextNo'), DB.items(), DB.bills()]).then(function (r) {
      return { app: 'billbook', version: 1, exportedAt: new Date().toISOString(),
               shop: r[0] || null, nextNo: r[1] || 101, items: r[2], bills: r[3] };
    });
  }
};
})();
