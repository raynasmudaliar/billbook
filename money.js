/* All money is whole paise, quantities are thousandths, percentages are
   hundredths of a percent. No decimal (floating point) money anywhere. */
(function (root) {
'use strict';

var LIMITS = { price: 10000000, qty: 10000000, bill: 1000000000, lines: 100 };

/* a*b/c rounded half-up, exact for large values. */
function mulDiv(a, b, c) {
  var n = BigInt(a) * BigInt(b), d = BigInt(c);
  return Number((2n * n + d) / (2n * d));
}

/* "12.5" -> 1250 (places=2). Returns null for anything unclear (commas, minus, letters). */
function parseDec(text, places) {
  var s = String(text).trim();
  var m = /^(\d{0,9})(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  var frac = m[2] || '';
  if (frac.length > places) return null;
  return Number(m[1] || 0) * Math.pow(10, places) + Number((frac + '000').slice(0, places) || 0);
}

/* 1250 -> "12.5" (for input boxes) */
function plain(n, places) {
  var f = Math.pow(10, places);
  var frac = String(n % f).padStart(places, '0').replace(/0+$/, '');
  return Math.floor(n / f) + (frac ? '.' + frac : '');
}

function rupees(p) {
  var sign = p < 0 ? '-' : '';
  p = Math.abs(p);
  var whole = Math.floor(p / 100).toLocaleString('en-IN');
  var rest = p % 100;
  return sign + '₹' + whole + (rest ? '.' + String(rest).padStart(2, '0') : '');
}

function lineAmount(price, qty) { return mulDiv(price, qty, 1000); }

/* input: { lines:[{price,qty,taxBp}], discType:'amt'|'pct', discValue, taxMode:'add'|'incl', roundOff } */
function compute(bill) {
  var amounts = bill.lines.map(function (l) { return lineAmount(l.price, l.qty); });
  var subtotal = amounts.reduce(function (a, b) { return a + b; }, 0);
  var error = '';
  if (subtotal > LIMITS.bill) error = 'Bill is too large (limit ₹1 crore).';

  var discount = 0, v = bill.discValue || 0;
  if (bill.discType === 'pct') {
    if (v > 10000) error = 'Discount cannot be more than 100%.';
    else discount = mulDiv(subtotal, v, 10000);
  } else {
    if (v > subtotal) error = 'Discount is more than the items total.';
    else discount = v;
  }

  /* Group by tax rate, then share the bill discount in proportion.
     Largest-remainder method, so the shares add up to the discount exactly. */
  var byRate = new Map();
  bill.lines.forEach(function (l, i) {
    byRate.set(l.taxBp, (byRate.get(l.taxBp) || 0) + amounts[i]);
  });
  var groups = Array.from(byRate, function (e) { return { rate: e[0], gross: e[1], disc: 0, rem: 0n }; })
    .sort(function (a, b) { return a.rate - b.rate; });
  if (subtotal > 0 && discount > 0) {
    var given = 0;
    groups.forEach(function (g) {
      var n = BigInt(discount) * BigInt(g.gross);
      g.disc = Number(n / BigInt(subtotal));
      g.rem = n % BigInt(subtotal);
      given += g.disc;
    });
    groups.slice().sort(function (a, b) { return a.rem > b.rem ? -1 : a.rem < b.rem ? 1 : 0; })
      .slice(0, discount - given).forEach(function (g) { g.disc += 1; });
  }

  var tax = 0, taxes = [];
  groups.forEach(function (g) {
    if (!g.rate) return;
    var net = g.gross - g.disc;
    var t = bill.taxMode === 'incl' ? mulDiv(net, g.rate, 10000 + g.rate) : mulDiv(net, g.rate, 10000);
    taxes.push({ rate: g.rate, base: bill.taxMode === 'incl' ? net - t : net, tax: t });
    tax += t;
  });

  var exact = subtotal - discount + (bill.taxMode === 'incl' ? 0 : tax);
  var total = bill.roundOff ? Math.floor((exact + 50) / 100) * 100 : exact;
  return { amounts: amounts, subtotal: subtotal, discount: discount, taxes: taxes, tax: tax,
           roundOff: total - exact, total: total, error: error };
}

var UPI_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,64}$/;

function upiLink(upiId, payee, paise, billNo) {
  if (!UPI_RE.test(upiId)) throw new Error('Invalid UPI ID');
  /* Keep the name short so the QR stays easy to scan. */
  var name = Array.from(String(payee).normalize('NFC')).slice(0, 40).join('').trim();
  var amount = Math.floor(paise / 100) + '.' + String(paise % 100).padStart(2, '0');
  return 'upi://pay?pa=' + upiId + '&pn=' + encodeURIComponent(name.toWellFormed ? name.toWellFormed() : name) +
    '&am=' + amount + '&cu=INR' + (billNo ? '&tn=' + encodeURIComponent('Bill ' + billNo) : '');
}

/* Calendar day in the phone's own time zone (not UTC). */
function dayKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function dayTotal(bills) {
  return bills.reduce(function (s, b) { return s + (b.cancelled ? 0 : b.totals.total); }, 0);
}

var api = { LIMITS: LIMITS, parseDec: parseDec, plain: plain, rupees: rupees, lineAmount: lineAmount,
  compute: compute, UPI_RE: UPI_RE, upiLink: upiLink, dayKey: dayKey, dayTotal: dayTotal };
root.Money = api;
if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
