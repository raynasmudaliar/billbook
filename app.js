(function () {
'use strict';
var M = window.Money;
var view = document.getElementById('view');
var state = { shop: null, draft: null, day: null /* null means today */ };
var renderToken = 0;

/* ---------- small helpers ---------- */
/* Builds elements with textContent only, so typed names can never run as code. */
function h(tag, attrs) {
  var el = document.createElement(tag);
  Object.keys(attrs || {}).forEach(function (k) {
    var v = attrs[k];
    if (v === null || v === undefined || v === false) return;
    if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  (function add(list) {
    list.forEach(function (c) {
      if (Array.isArray(c)) add(c);
      else if (c !== null && c !== undefined && c !== false) el.append(c);
    });
  })(Array.prototype.slice.call(arguments, 2));
  return el;
}
/* Replaces the screen. Skips parts that are switched off, so they never print as "false". */
function show() {
  view.replaceChildren.apply(view, Array.prototype.filter.call(arguments, Boolean));
}
var toastTimer;
function toast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
}
function fail(e) {
  console.error(e);
  alert('Something went wrong, so please check your last change was saved.\n\n' + (e && e.message || e));
}
function defaultShop() {
  return { name: '', address: '', phone: '', gstin: '', upi: '', payee: '', taxMode: 'add', roundOff: false, defaultTaxBp: 0 };
}
function newDraft() { return { lines: [], discType: 'amt', discText: '' }; }
function today() { return M.dayKey(new Date()); }
function shiftDay(key, by) {
  var p = key.split('-').map(Number);
  return M.dayKey(new Date(p[0], p[1] - 1, p[2] + by, 12));
}
function dayLabel(key) {
  if (key === today()) return 'Today';
  if (key === shiftDay(today(), -1)) return 'Yesterday';
  var p = key.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2], 12).toLocaleDateString('en-IN',
    { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
function timeOf(ts) { return new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); }
function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', null, label), input, hint && h('small', null, hint));
}
function linkFor(bill) {
  var s = state.shop;
  if (bill.cancelled || !s || !s.upi || bill.totals.total <= 0) return null;
  /* Always the current UPI ID, so correcting a wrong ID also fixes old unpaid bills. */
  return M.upiLink(s.upi, s.payee || s.name, bill.totals.total, bill.no);
}

/* ---------- Today / history ---------- */
function viewToday(token) {
  var key = state.day || today();
  return Promise.all([DB.billsOn(key), DB.bills(), DB.get('lastBackup')]).then(function (r) {
    if (token !== renderToken) return;
    var bills = r[0].sort(function (a, b) { return b.no - a.no; }), all = r[1], lastBackup = r[2];
    var live = bills.filter(function (b) { return !b.cancelled; });
    var cancelled = bills.length - live.length;
    function go(k) { state.day = k >= today() ? null : k; render(); }

    var days = new Map();
    all.forEach(function (b) {
      if (!days.has(b.day)) days.set(b.day, []);
      days.get(b.day).push(b);
    });
    var recent = Array.from(days.keys()).sort().reverse().slice(0, 14);
    var needsBackup = all.length >= 5 && (!lastBackup || Date.now() - lastBackup > 7 * 864e5);

    show(
      h('header', null, h('h1', null, dayLabel(key)),
        h('div', { class: 'sub' }, (state.shop && state.shop.name) || 'Bill Book')),
      !(state.shop && state.shop.name) && h('a', { class: 'notice', href: '#shop' },
        'Start here: add your shop name and UPI ID →'),
      needsBackup && h('a', { class: 'notice', href: '#shop' }, 'Back up your bills — tap to open Backup →'),
      h('div', { class: 'daynav' },
        h('button', { 'aria-label': 'Previous day', onclick: function () { go(shiftDay(key, -1)); } }, '‹'),
        h('input', { type: 'date', 'aria-label': 'Choose date', value: key, max: today(),
          onchange: function (e) { if (e.target.value) go(e.target.value); } }),
        h('button', { 'aria-label': 'Next day', disabled: key >= today(),
          onclick: function () { go(shiftDay(key, 1)); } }, '›')),
      h('section', { class: 'total-card' },
        h('span', null, 'Total sales'),
        h('strong', { id: 'day-total' }, M.rupees(M.dayTotal(bills))),
        h('small', null, live.length + (live.length === 1 ? ' bill' : ' bills') +
          (cancelled ? ' · ' + cancelled + ' cancelled (not counted)' : ''))),
      bills.length ? h('ul', { class: 'list' }, bills.map(function (b) {
        return h('li', null, h('a', { href: '#bill/' + b.no, class: b.cancelled ? 'row cancelled' : 'row' },
          h('span', null, h('b', null, '#' + b.no), h('small', null, timeOf(b.createdAt) + ' · ' +
            b.lines.length + (b.lines.length === 1 ? ' item' : ' items') + (b.cancelled ? ' · CANCELLED' : ''))),
          h('b', { class: 'amt' }, M.rupees(b.totals.total))));
      })) : h('p', { class: 'empty' }, 'No bills on this day.'),
      recent.length > 0 && h('details', null, h('summary', null, 'Recent days'),
        h('ul', { class: 'list' }, recent.map(function (k) {
          return h('li', null, h('button', { class: 'row', onclick: function () { go(k); window.scrollTo(0, 0); } },
            h('span', null, dayLabel(k)), h('b', null, M.rupees(M.dayTotal(days.get(k))))));
        }))),
      all.length > 0 && h('form', { class: 'find', onsubmit: function (e) {
        e.preventDefault();
        var no = Number(e.target.elements.no.value);
        if (all.some(function (b) { return b.no === no; })) location.hash = '#bill/' + no;
        else toast('No bill with that number');
      } }, h('input', { name: 'no', inputmode: 'numeric', placeholder: 'Find bill number', 'aria-label': 'Bill number' }),
        h('button', null, 'Open')),
      h('a', { class: 'btn primary floating', href: '#new' }, '+ New bill'));
  });
}

/* ---------- New bill ---------- */
var draftQueue = Promise.resolve();
function saveDraft() {
  var copy = JSON.parse(JSON.stringify(state.draft));
  draftQueue = draftQueue.then(function () { return DB.set('draft', copy); }).catch(fail);
}

/* Turns the typed text into numbers and lists anything that is not valid yet. */
function readDraft() {
  var problem = '', shop = state.shop || defaultShop();
  var lines = state.draft.lines.map(function (l) {
    var qty = M.parseDec(l.qtyText, 3), price = M.parseDec(l.priceText, 2);
    var badQty = qty === null || qty < 1 || qty > M.LIMITS.qty;
    var badPrice = price === null || price > M.LIMITS.price;
    if (badQty && !problem) problem = 'Check the quantity for ' + l.name + '.';
    if (badPrice && !problem) problem = 'Check the price for ' + l.name + '.';
    return { name: l.name, unit: l.unit, taxBp: l.taxBp, qty: badQty ? 0 : qty, price: badPrice ? 0 : price,
             badQty: badQty, badPrice: badPrice };
  });
  var dt = state.draft.discText.trim(), disc = dt ? M.parseDec(dt, 2) : 0, badDisc = disc === null;
  if (badDisc && !problem) problem = 'Check the discount.';
  var input = { lines: lines, discType: state.draft.discType, discValue: disc || 0,
                taxMode: shop.taxMode, roundOff: shop.roundOff };
  var totals = M.compute(input);
  if (totals.error) { badDisc = badDisc || /Discount/.test(totals.error); problem = problem || totals.error; }
  if (!problem && lines.length && totals.total <= 0) problem = 'The total is ₹0. Check prices and discount.';
  return { input: input, totals: totals, problem: problem, badDisc: badDisc };
}

function viewNew(token) {
  return DB.items().then(function (items) {
    if (token !== renderToken) return;
    items.sort(function (a, b) { return a.name.localeCompare(b.name); });
    var picker = h('ul', { class: 'picker' }), linesBox = h('div', { id: 'lines' }),
        summary = h('div', { class: 'summary' }), lineEls = [], saving = false;
    var search = h('input', { type: 'search', placeholder: 'Search your items', 'aria-label': 'Search items',
      oninput: drawPicker, enterkeyhint: 'done' });
    var disc = h('input', { id: 'disc', inputmode: 'decimal', placeholder: '0', value: state.draft.discText,
      oninput: function (e) { state.draft.discText = e.target.value; saveDraft(); refresh(); } });
    var totalText = h('strong', { id: 'bill-total' }), problemText = h('div', { class: 'problem', role: 'alert' });
    var saveBtn = h('button', { class: 'btn primary', id: 'save', onclick: save }, 'Save & show QR');

    function drawPicker() {
      var q = search.value.trim().toLowerCase();
      var match = items.filter(function (i) { return i.name.toLowerCase().includes(q); });
      picker.replaceChildren.apply(picker, match.map(function (i) {
        return h('li', null, h('button', { class: 'chip', onclick: function () { addItem(i); } },
          h('span', null, i.name), h('small', null, M.rupees(i.price) + (i.unit ? ' / ' + i.unit : ''))));
      }));
      if (!match.length) picker.append(h('li', { class: 'empty' },
        items.length ? 'No item matches. Use “Other item” below.' : 'No saved items yet. Add them in the Items tab.'));
    }
    function addLine(line) {
      if (state.draft.lines.length >= M.LIMITS.lines) return toast('A bill can hold ' + M.LIMITS.lines + ' lines');
      state.draft.lines.push(line); saveDraft(); drawLines();
    }
    function addItem(i) {
      var same = state.draft.lines.find(function (l) { return l.itemId === i.id; });
      if (same) {
        var q = M.parseDec(same.qtyText, 3);
        same.qtyText = M.plain(Math.min((q || 0) + 1000, M.LIMITS.qty), 3);
        saveDraft(); drawLines();
      } else addLine({ itemId: i.id, name: i.name, unit: i.unit, taxBp: i.taxBp, qtyText: '1', priceText: M.plain(i.price, 2) });
      toast('Added ' + i.name);
    }
    function drawLines() {
      lineEls = [];
      linesBox.replaceChildren.apply(linesBox, state.draft.lines.map(function (l, idx) {
        var qty = h('input', { class: 'qty', inputmode: 'decimal', value: l.qtyText, 'aria-label': 'Quantity of ' + l.name,
          onfocus: function (e) { e.target.select(); },
          oninput: function (e) { l.qtyText = e.target.value; saveDraft(); refresh(); } });
        var price = h('input', { class: 'price', inputmode: 'decimal', value: l.priceText, 'aria-label': 'Price of ' + l.name,
          onfocus: function (e) { e.target.select(); },
          oninput: function (e) { l.priceText = e.target.value; saveDraft(); refresh(); } });
        var amount = h('b', { class: 'amt' });
        function step(by) {
          var q = M.parseDec(l.qtyText, 3), n = (q || 0) + by;
          if (n < 1 || n > M.LIMITS.qty) return;
          l.qtyText = qty.value = M.plain(n, 3); saveDraft(); refresh();
        }
        lineEls[idx] = { qty: qty, price: price, amount: amount };
        return h('div', { class: 'line' },
          h('div', { class: 'line-top' }, h('span', null, l.name, l.taxBp ? h('small', null, ' GST ' + M.plain(l.taxBp, 2) + '%') : null),
            amount, h('button', { class: 'remove', 'aria-label': 'Remove ' + l.name,
              onclick: function () { state.draft.lines.splice(idx, 1); saveDraft(); drawLines(); } }, '✕')),
          h('div', { class: 'line-edit' },
            h('button', { class: 'step', 'aria-label': 'Less', onclick: function () { step(-1000); } }, '−'), qty,
            h('button', { class: 'step', 'aria-label': 'More', onclick: function () { step(1000); } }, '+'),
            h('span', { class: 'unit' }, (l.unit || 'qty') + ' × ₹'), price));
      }));
      if (!state.draft.lines.length) linesBox.append(h('p', { class: 'empty' }, 'Tap an item above to add it.'));
      refresh();
    }
    function refresh() {
      var d = readDraft(), t = d.totals;
      d.input.lines.forEach(function (l, i) {
        lineEls[i].qty.classList.toggle('bad', l.badQty);
        lineEls[i].price.classList.toggle('bad', l.badPrice);
        lineEls[i].amount.textContent = l.badQty || l.badPrice ? '—' : M.rupees(t.amounts[i]);
      });
      disc.classList.toggle('bad', d.badDisc);
      function row(a, b) { return h('div', null, h('span', null, a), h('span', null, b)); }
      summary.replaceChildren();
      if (!d.problem) {
        summary.append(row('Items total', M.rupees(t.subtotal)));
        if (t.discount) summary.append(row('Discount', '− ' + M.rupees(t.discount)));
        t.taxes.forEach(function (x) {
          summary.append(row((d.input.taxMode === 'incl' ? 'Includes GST ' : 'GST ') + M.plain(x.rate, 2) + '%', M.rupees(x.tax)));
        });
        if (t.roundOff) summary.append(row('Round off', (t.roundOff > 0 ? '+ ' : '') + M.rupees(t.roundOff)));
      }
      var has = d.input.lines.length > 0;
      problemText.textContent = has || d.badDisc ? d.problem : '';
      totalText.textContent = d.problem ? '—' : M.rupees(t.total);
      saveBtn.disabled = saving || !has || !!d.problem;
    }
    function save() {
      var d = readDraft();
      if (saving || d.problem || !d.input.lines.length) return;
      if (!state.shop || !state.shop.name) { toast('Add your shop name first'); location.hash = '#shop'; return; }
      saving = true; saveBtn.disabled = true;
      var now = new Date();
      var lines = d.input.lines.map(function (l) {
        return { name: l.name, unit: l.unit, price: l.price, qty: l.qty, taxBp: l.taxBp };
      });
      var bill = Object.assign({}, d.input, { lines: lines, createdAt: now.getTime(), day: M.dayKey(now),
        shop: Object.assign({}, state.shop) });
      bill.totals = M.compute(bill);
      draftQueue.then(function () { return DB.addBill(bill); }).then(function (saved) {
        state.draft = newDraft(); state.day = null;
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
        location.hash = '#bill/' + saved.no;
      }).catch(function (e) { saving = false; refresh(); fail(e); });
    }
    function discType(type) {
      state.draft.discType = type; saveDraft();
      amtBtn.setAttribute('aria-pressed', type === 'amt'); pctBtn.setAttribute('aria-pressed', type === 'pct'); refresh();
    }
    var amtBtn = h('button', { type: 'button', 'aria-pressed': state.draft.discType === 'amt', onclick: function () { discType('amt'); } }, '₹');
    var pctBtn = h('button', { type: 'button', 'aria-pressed': state.draft.discType === 'pct', onclick: function () { discType('pct'); } }, '%');

    var other = h('form', { class: 'card', onsubmit: function (e) {
      e.preventDefault();
      var f = e.target.elements, name = f.oname.value.trim(), price = M.parseDec(f.oprice.value, 2);
      if (!name || price === null || price > M.LIMITS.price) return toast('Enter a name and a valid price');
      addLine({ name: name, unit: '', taxBp: (state.shop || defaultShop()).defaultTaxBp, qtyText: '1', priceText: M.plain(price, 2) });
      e.target.reset(); e.target.closest('details').open = false;
    } }, field('Item name', h('input', { name: 'oname', maxlength: 60 })),
      field('Price (₹)', h('input', { name: 'oprice', inputmode: 'decimal' })),
      h('button', { class: 'btn' }, 'Add to bill'));

    show(
      h('header', null, h('h1', null, 'New bill'),
        h('button', { class: 'link', onclick: function () {
          if (state.draft.lines.length && !confirm('Clear this unfinished bill?')) return;
          state.draft = newDraft(); saveDraft(); render();
        } }, 'Clear')),
      search, picker,
      h('details', null, h('summary', null, 'Other item (not in your list)'), other),
      h('h2', null, 'This bill'), linesBox,
      h('div', { class: 'discount' }, h('label', { for: 'disc' }, 'Discount'),
        h('div', { class: 'seg' }, amtBtn, pctBtn), disc),
      summary,
      h('div', { class: 'paybar' }, problemText,
        h('div', { class: 'paybar-row' }, h('div', null, h('small', null, 'Total'), totalText), saveBtn)));
    drawPicker(); drawLines();
  });
}

/* ---------- One saved bill ---------- */
function viewBill(token, no) {
  return DB.bill(no).then(function (bill) {
    if (token !== renderToken) return;
    if (!bill) { show(h('p', { class: 'empty' }, 'Bill not found.'), h('a', { class: 'btn', href: '#today' }, 'Back')); return; }
    var link = linkFor(bill), upi = state.shop && state.shop.upi, t = bill.totals, file = null;
    var shareBtn = h('button', { class: 'btn share', disabled: true, onclick: share }, 'Preparing…');
    var saveBtn = h('button', { class: 'btn', disabled: true, onclick: function () { download(file); toast('Picture saved to Downloads'); } }, 'Save picture');
    /* The picture is made ahead of time because phones only allow sharing straight from a tap. */
    BillImage.file(bill, link, upi).then(function (f) {
      file = f; shareBtn.disabled = saveBtn.disabled = false; shareBtn.textContent = 'Share on WhatsApp';
    }).catch(function (e) { shareBtn.textContent = 'Picture failed'; fail(e); });
    function share() {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Bill #' + bill.no }).catch(function (e) {
          if (e.name !== 'AbortError') { download(file); toast('Sharing failed. Picture saved — attach it in WhatsApp.'); }
        });
      } else { download(file); toast('Picture saved — attach it in WhatsApp.'); }
    }
    var rows = bill.lines.map(function (l, i) {
      return h('tr', null, h('td', null, l.name, h('small', null, M.plain(l.qty, 3) + (l.unit ? ' ' + l.unit : '') +
        ' × ' + M.rupees(l.price) + (l.taxBp ? ' · GST ' + M.plain(l.taxBp, 2) + '%' : ''))),
        h('td', null, M.rupees(t.amounts[i])));
    });
    function sum(a, b, cls) { return h('tr', { class: cls || 'sum' }, h('td', null, a), h('td', null, b)); }
    var qr = null;
    if (link) {
      var cv = BillImage.qrCanvas(link);
      cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'UPI QR code for ' + M.rupees(t.total));
      cv.id = 'qr'; cv.setAttribute('data-link', link);
      qr = h('section', { class: 'qrbox' }, h('b', null, 'Scan to pay ' + M.rupees(t.total)), cv,
        h('small', null, upi),
        t.total > 200000 && h('small', { class: 'warn' }, 'Over ₹2,000: ask the customer to scan this screen with their camera. A saved picture of the QR may be refused for amounts this high.'));
    }
    show(
      h('header', null, h('a', { class: 'link', href: '#today' }, '‹ Back'), h('h1', null, 'Bill #' + bill.no)),
      bill.cancelled && h('div', { class: 'stamp' }, 'CANCELLED — not counted in sales'),
      h('section', { class: 'card' },
        h('div', { class: 'line-top' }, h('b', null, bill.shop.name),
          h('small', null, dayLabel(bill.day) + ', ' + timeOf(bill.createdAt))),
        h('table', null, h('tbody', null, rows,
          sum('Items total', M.rupees(t.subtotal)),
          t.discount ? sum('Discount', '− ' + M.rupees(t.discount)) : null,
          t.taxes.map(function (x) { return sum((bill.taxMode === 'incl' ? 'Includes GST ' : 'GST ') + M.plain(x.rate, 2) + '%', M.rupees(x.tax)); }),
          t.roundOff ? sum('Round off', (t.roundOff > 0 ? '+ ' : '') + M.rupees(t.roundOff)) : null,
          sum('Total', M.rupees(t.total), 'grand')))),
      qr,
      !link && !bill.cancelled && h('a', { class: 'notice', href: '#shop' }, 'Add your UPI ID to show a payment QR →'),
      link && h('p', { class: 'hint' }, 'The QR only asks for payment. Check your own UPI app or bank to confirm the money arrived.'),
      h('div', { class: 'actions' }, shareBtn, saveBtn,
        h('a', { class: 'btn', href: '#new' }, '+ New bill'),
        !bill.cancelled && h('button', { class: 'btn danger', onclick: function () {
          if (!confirm('Cancel bill #' + bill.no + '? It stays in history but is removed from sales. This cannot be undone.')) return;
          DB.cancelBill(bill.no).then(render).catch(fail);
        } }, 'Cancel this bill'),
        h('button', { class: 'btn', onclick: function () {
          if (state.draft.lines.length && !confirm('Replace your unfinished bill with a copy of this one?')) return;
          state.draft = { discType: bill.discType, discText: bill.discValue ? M.plain(bill.discValue, 2) : '',
            lines: bill.lines.map(function (l) {
              return { name: l.name, unit: l.unit, taxBp: l.taxBp, qtyText: M.plain(l.qty, 3), priceText: M.plain(l.price, 2) };
            }) };
          saveDraft(); location.hash = '#new';
        } }, 'Copy into new bill')));
  });
}

function download(file) {
  var url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
}

/* ---------- Items ---------- */
function viewItems(token) {
  return DB.items().then(function (items) {
    if (token !== renderToken) return;
    items.sort(function (a, b) { return a.name.localeCompare(b.name); });
    var editing = null, shop = state.shop || defaultShop();
    var name = h('input', { id: 'iname', maxlength: 60, autocomplete: 'off' });
    var price = h('input', { id: 'iprice', inputmode: 'decimal' });
    var unit = h('input', { id: 'iunit', maxlength: 10, placeholder: 'kg, L, pc', list: 'units' });
    var tax = h('input', { id: 'itax', inputmode: 'decimal', value: M.plain(shop.defaultTaxBp, 2) });
    var title = h('h2', null, 'Add item'), submit = h('button', { class: 'btn primary', id: 'isave' }, 'Add item');
    var cancel = h('button', { type: 'button', class: 'btn', hidden: true, onclick: render }, 'Stop editing');
    var form = h('form', { class: 'card', onsubmit: function (e) {
      e.preventDefault();
      var n = name.value.trim(), u = unit.value.trim(), p = M.parseDec(price.value, 2), x = M.parseDec(tax.value || '0', 2);
      if (!n) return toast('Enter the item name');
      if (p === null || p > M.LIMITS.price) return toast('Enter a price from 0 to 1,00,000 (no commas)');
      if (x === null || x > 10000) return toast('GST must be from 0 to 100');
      if (items.some(function (i) { return i.id !== editing && i.name.toLowerCase() === n.toLowerCase() && i.unit.toLowerCase() === u.toLowerCase(); }))
        return toast('That item is already in your list');
      var item = { name: n, unit: u, price: p, taxBp: x };
      if (editing) item.id = editing;
      submit.disabled = true;
      DB.saveItem(item).then(function () { toast(editing ? 'Item updated' : 'Item added'); return render(); }).catch(fail);
    } }, title, field('Item name', name),
      h('div', { class: 'two' }, field('Price (₹) per unit', price), field('Unit', unit)),
      field('GST %', tax, 'Use 0 if you do not charge tax. Check the correct rate for each item.'),
      h('datalist', { id: 'units' }, ['kg', 'g', 'L', 'ml', 'pc', 'packet', 'dozen'].map(function (u) { return h('option', { value: u }); })),
      submit, cancel);
    show(
      h('header', null, h('h1', null, 'Items'), h('div', { class: 'sub' }, items.length + ' saved')),
      form,
      h('ul', { class: 'list' }, items.map(function (i) {
        return h('li', { class: 'row' },
          h('span', null, h('b', null, i.name), h('small', null, M.rupees(i.price) + (i.unit ? ' / ' + i.unit : '') + (i.taxBp ? ' · GST ' + M.plain(i.taxBp, 2) + '%' : ''))),
          h('span', { class: 'tools' },
            h('button', { onclick: function () {
              editing = i.id; name.value = i.name; unit.value = i.unit; price.value = M.plain(i.price, 2); tax.value = M.plain(i.taxBp, 2);
              title.textContent = 'Edit item'; submit.textContent = 'Save changes'; cancel.hidden = false;
              form.scrollIntoView(); price.focus();
            } }, 'Edit'),
            h('button', { class: 'danger', onclick: function () {
              if (confirm('Delete “' + i.name + '”? Old bills will not change.')) DB.deleteItem(i.id).then(render).catch(fail);
            } }, 'Delete')));
      })));
  });
}

/* ---------- Shop, backup, offline status ---------- */
function offlineStatus(el) {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    el.textContent = '⚠ Offline mode needs the app to be opened from an https:// web address.';
    return;
  }
  el.textContent = 'Checking offline copy…';
  navigator.serviceWorker.ready.then(function () { return caches.keys(); }).then(function (keys) {
    var ok = keys.some(function (k) { return k.indexOf('billbook-') === 0; });
    el.textContent = ok ? '✓ Ready to work without internet' : '⚠ Offline copy not saved yet. Open once with internet.';
  });
}

function viewShop() {
  var s = Object.assign(defaultShop(), state.shop || {});
  var f = {
    name: h('input', { id: 'sname', maxlength: 60, value: s.name }),
    address: h('input', { id: 'saddress', maxlength: 160, value: s.address }),
    phone: h('input', { id: 'sphone', maxlength: 20, inputmode: 'tel', value: s.phone }),
    gstin: h('input', { id: 'sgstin', maxlength: 15, value: s.gstin, autocapitalize: 'characters' }),
    upi: h('input', { id: 'supi', maxlength: 330, value: s.upi, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', placeholder: 'yourname@bank' }),
    payee: h('input', { id: 'spayee', maxlength: 60, value: s.payee }),
    tax: h('input', { id: 'stax', inputmode: 'decimal', value: M.plain(s.defaultTaxBp, 2) }),
    mode: h('select', { id: 'smode' }, h('option', { value: 'add' }, 'Added on top of prices'), h('option', { value: 'incl' }, 'Already included in prices (MRP)')),
    round: h('input', { type: 'checkbox', id: 'sround', checked: s.roundOff })
  };
  f.mode.value = s.taxMode;
  var nextNo = h('input', { id: 'snext', inputmode: 'numeric' }), nextWas = 101;
  Promise.all([DB.get('nextNo'), DB.bills()]).then(function (r) {
    nextWas = r[0] || 101; nextNo.value = nextWas; nextNo.disabled = r[1].length > 0;
  });
  var test = h('div', { class: 'qrbox', hidden: true });
  var status = h('p', { id: 'offline-status', class: 'status' });
  var backupInfo = h('p', { class: 'hint' });
  DB.get('lastBackup').then(function (t) {
    backupInfo.textContent = t ? 'Last backup: ' + new Date(t).toLocaleString('en-IN') : 'No backup made yet.';
  });
  var backupFile = null;
  var backupBtn = h('button', { class: 'btn primary', type: 'button', onclick: function () {
    Backup.create().then(function (data) {
      backupFile = new File([JSON.stringify(data)], 'billbook-backup-' + today() + '.json', { type: 'application/json' });
      download(backupFile);
      return DB.set('lastBackup', Date.now());
    }).then(function () {
      backupInfo.textContent = 'Backup file saved to Downloads. Copy it somewhere off this phone, such as Drive or email.';
    }).catch(fail);
  } }, 'Download backup');
  var restore = h('input', { type: 'file', accept: '.json,application/json', id: 'restore', onchange: function (e) {
    var file = e.target.files[0];
    if (!file) return;
    file.text().then(function (txt) {
      var data;
      try { data = Backup.validate(JSON.parse(txt)); }
      catch (err) { alert('This is not a valid Bill Book backup file. Nothing was changed.'); return; }
      if (!confirm('Replace everything on this phone with the backup (' + data.bills.length + ' bills, ' + data.items.length + ' items)?')) return;
      return DB.replaceAll(data).then(function () {
        state.shop = data.shop; state.draft = newDraft(); toast('Backup restored'); location.hash = '#today';
      });
    }).catch(fail).then(function () { e.target.value = ''; });
  } });

  show(
    h('header', null, h('h1', null, 'Shop')),
    h('form', { class: 'card', onsubmit: function (e) {
      e.preventDefault();
      var upi = f.upi.value.trim(), tax = M.parseDec(f.tax.value || '0', 2);
      var next = Number(nextNo.value);
      if (!f.name.value.trim()) return toast('Enter your shop name');
      if (upi && !M.UPI_RE.test(upi)) return toast('That UPI ID does not look right. Example: name@bank');
      if (tax === null || tax > 10000) return toast('GST must be from 0 to 100');
      if (!nextNo.disabled && !(Number.isInteger(next) && next >= 1 && next <= 1e8)) return toast('Enter a valid bill number');
      if (upi && upi !== s.upi && !confirm('Payments will go to:\n\n' + upi + '\n\nIs every letter correct?')) return;
      var shop = { name: f.name.value.trim(), address: f.address.value.trim(), phone: f.phone.value.trim(),
        gstin: f.gstin.value.trim().toUpperCase(), upi: upi, payee: f.payee.value.trim(), taxMode: f.mode.value,
        roundOff: f.round.checked, defaultTaxBp: tax };
      DB.set('shop', shop).then(function () { if (!nextNo.disabled) return DB.set('nextNo', next); })
        .then(function () { state.shop = s = shop; toast('Shop details saved'); }).catch(fail);
    } },
      field('Shop name *', f.name), field('Address', f.address), field('Phone', f.phone),
      field('UPI ID for payments', f.upi, 'Needed for the QR code.'),
      field('Name on UPI account (optional)', f.payee, 'Payment apps may show the name registered with your bank instead.'),
      field('GSTIN (optional)', f.gstin),
      field('Usual GST % for new items', f.tax),
      field('How GST works', f.mode),
      h('label', { class: 'check' }, f.round, h('span', null, 'Round bill total to the nearest rupee')),
      field('Next bill number', nextNo, 'Can only be set before your first bill.'),
      h('button', { class: 'btn primary', id: 'ssave' }, 'Save shop details'),
      h('button', { class: 'btn', type: 'button', onclick: function () {
        if (!s.upi) return toast('Save a UPI ID first');
        var cv = BillImage.qrCanvas(M.upiLink(s.upi, s.payee || s.name, 100));
        test.replaceChildren(h('b', null, 'Test QR for ₹1'), cv, h('small', null, s.upi + ' — scan from another phone and check the name. You do not need to pay.'));
        test.hidden = false; test.scrollIntoView();
      } }, 'Show ₹1 test QR')),
    test,
    h('section', { class: 'card' }, h('h2', null, 'Backup'),
      h('p', null, 'Bills are stored only on this phone. They are lost if you clear the browser’s site data or lose the phone. Back up often.'),
      backupBtn, backupInfo, field('Restore from a backup file', restore)),
    h('section', { class: 'card' }, h('h2', null, 'Offline'), status));
  offlineStatus(status);
  return Promise.resolve();
}

/* ---------- routing and start ---------- */
function render() {
  var token = ++renderToken, parts = (location.hash || '#today').slice(1).split('/');
  var page = ['today', 'new', 'items', 'shop', 'bill'].includes(parts[0]) ? parts[0] : 'today';
  document.querySelectorAll('nav a').forEach(function (a) {
    var on = a.getAttribute('href') === '#' + (page === 'bill' ? 'today' : page);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.body.dataset.page = page;
  var job = page === 'new' ? viewNew(token) : page === 'items' ? viewItems(token) :
    page === 'shop' ? viewShop(token) : page === 'bill' ? viewBill(token, Number(parts[1])) : viewToday(token);
  return job.catch(fail);
}

window.addEventListener('hashchange', function () {
  document.getElementById('toast').hidden = true;
  render().then(function () { window.scrollTo(0, 0); });
});
/* If the app stays open past midnight, "Today" moves to the new day. */
var shownDay = today();
function checkDay() {
  if (today() !== shownDay) { shownDay = today(); if (document.body.dataset.page === 'today') render(); }
}
document.addEventListener('visibilitychange', checkDay);
setInterval(checkDay, 30000);

Promise.all([DB.get('shop'), DB.get('draft')]).then(function (r) {
  state.shop = r[0] || null; state.draft = r[1] || newDraft();
  return render();
}).catch(function (e) {
  view.textContent = 'Bill Book cannot open its storage. Do not use private/incognito mode. ' + e.message;
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(function (e) { console.error(e); });
}
})();
