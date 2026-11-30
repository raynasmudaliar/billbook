/* Draws QR codes and the shareable bill picture on a canvas. Works fully offline. */
(function () {
'use strict';
var M = window.Money;
var FONT = 'system-ui, -apple-system, Roboto, "Noto Sans", sans-serif';

/* Whole-pixel squares and a 4-square white border keep the code sharp and scannable. */
function drawQR(ctx, text, x, y, maxSize) {
  var m = window.makeQR(text), n = m.length;
  var cell = Math.floor(maxSize / (n + 8)), size = cell * (n + 8);
  var left = Math.round(x + (maxSize - size) / 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(left, y, size, size);
  ctx.fillStyle = '#000';
  for (var r = 0; r < n; r++)
    for (var c = 0; c < n; c++)
      if (m[r][c]) ctx.fillRect(left + (c + 4) * cell, y + (r + 4) * cell, cell, cell);
  return size;
}

function qrCanvas(text) {
  var cv = document.createElement('canvas');
  var n = window.makeQR(text).length, size = Math.floor(720 / (n + 8)) * (n + 8);
  cv.width = cv.height = size;
  drawQR(cv.getContext('2d'), text, 0, 0, size);
  return cv;
}

function wrap(ctx, text, width) {
  var out = [], line = '';
  String(text).split(/\s+/).filter(Boolean).forEach(function (word) {
    var test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width <= width) { line = test; return; }
    if (line) out.push(line);
    line = '';
    Array.from(word).forEach(function (ch) {
      if (ctx.measureText(line + ch).width > width) { out.push(line); line = ''; }
      line += ch;
    });
  });
  if (line) out.push(line);
  return out;
}

function when(ts) {
  return new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit' });
}

/* Two passes: the first measures the height, the second draws. */
function paint(ctx, bill, link, payUpi) {
  var W = 1080, P = 64, y = 56;
  function font(size, bold) { ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + FONT; }
  function text(s, x, align, color) {
    ctx.textAlign = align || 'left'; ctx.fillStyle = color || '#171a21'; ctx.fillText(s, x, y);
  }
  function centred(s, size, bold, color) {
    font(size, bold);
    wrap(ctx, s, W - 2 * P).forEach(function (l) { y += size * 1.3; text(l, W / 2, 'center', color); });
  }
  function rule() { y += 26; ctx.fillStyle = '#c9ccd4'; ctx.fillRect(P, y, W - 2 * P, 3); y += 10; }
  function row(label, value, size, bold) {
    y += size * 1.45; font(size, bold); text(label, P); text(value, W - P, 'right');
  }
  ctx.textBaseline = 'alphabetic';

  centred(bill.shop.name, 58, true);
  if (bill.shop.address) centred(bill.shop.address, 32, false, '#555b66');
  if (bill.shop.phone) centred('Phone: ' + bill.shop.phone, 32, false, '#555b66');
  if (bill.shop.gstin) centred('GSTIN: ' + bill.shop.gstin, 32, false, '#555b66');
  rule();
  row('Bill #' + bill.no, when(bill.createdAt), 34, true);
  rule();

  bill.lines.forEach(function (l, i) {
    font(38, true);
    var amount = M.rupees(bill.totals.amounts[i]);
    var names = wrap(ctx, l.name, W - 2 * P - ctx.measureText(amount).width - 40);
    names.forEach(function (n, k) {
      y += 52; font(38, true); text(n, P);
      if (k === 0) text(amount, W - P, 'right');
    });
    y += 42; font(30);
    text(M.plain(l.qty, 3) + (l.unit ? ' ' + l.unit : '') + ' × ' + M.rupees(l.price) +
      (l.taxBp ? '  ·  GST ' + M.plain(l.taxBp, 2) + '%' : ''), P, 'left', '#555b66');
    y += 8;
  });
  rule();

  var t = bill.totals;
  row('Items total', M.rupees(t.subtotal), 36);
  if (t.discount) row('Discount' + (bill.discType === 'pct' ? ' (' + M.plain(bill.discValue, 2) + '%)' : ''),
    '− ' + M.rupees(t.discount), 36);
  t.taxes.forEach(function (x) {
    row((bill.taxMode === 'incl' ? 'Includes GST ' : 'GST ') + M.plain(x.rate, 2) + '% on ' + M.rupees(x.base),
      M.rupees(x.tax), 36);
  });
  if (t.roundOff) row('Round off', (t.roundOff > 0 ? '+ ' : '') + M.rupees(t.roundOff), 36);
  rule();
  row('TOTAL', M.rupees(t.total), 60, true);
  y += 24;

  if (bill.cancelled) {
    y += 40; centred('CANCELLED — do not pay', 54, true, '#b00020');
  } else if (link) {
    y += 20; centred('Scan with any UPI app to pay ' + M.rupees(t.total), 34, true);
    y += 20; y += drawQR(ctx, link, (W - 600) / 2, y, 600);
    centred('UPI ID: ' + payUpi, 32, false, '#555b66');
  }
  y += 20; centred('Thank you!', 34, false, '#555b66');
  return y + 56;
}

function canvas(bill, link, payUpi) {
  var cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 10;
  var height = Math.ceil(paint(cv.getContext('2d'), bill, link, payUpi));
  cv.height = height;
  var ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, height);
  paint(ctx, bill, link, payUpi);
  return cv;
}

window.BillImage = {
  qrCanvas: qrCanvas,
  file: function (bill, link, payUpi) {
    return new Promise(function (resolve, reject) {
      canvas(bill, link, payUpi).toBlob(function (blob) {
        if (!blob) return reject(new Error('Could not create the picture'));
        resolve(new File([blob], 'bill-' + bill.no + '.png', { type: 'image/png' }));
      }, 'image/png');
    });
  }
};
})();
