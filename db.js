/* On-phone storage (IndexedDB). Each save is one transaction: it fully happens or not at all. */
(function () {
'use strict';
var NAME = 'billbook', dbp = null;

function open() {
  if (!dbp) dbp = new Promise(function (resolve, reject) {
    var r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = function () {
      var db = r.result;
      db.createObjectStore('kv');
      db.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
      db.createObjectStore('bills', { keyPath: 'no' }).createIndex('day', 'day');
    };
    r.onsuccess = function () {
      r.result.onversionchange = function () { r.result.close(); dbp = null; };
      r.result.onclose = function () { dbp = null; };
      resolve(r.result);
    };
    r.onerror = function () { dbp = null; reject(r.error); };
  });
  return dbp;
}

/* Runs work(stores, setResult) and resolves only after the data is committed. */
function run(names, mode, work) {
  return open().then(function (db) {
    return new Promise(function (resolve, reject) {
      var t = db.transaction(names, mode, { durability: 'strict' }), result, failure;
      t.oncomplete = function () { resolve(result); };
      t.onabort = t.onerror = function () { reject(failure || t.error || new Error('Storage error')); };
      var s = {};
      names.forEach(function (n) { s[n] = t.objectStore(n); });
      try { work(s, function (v) { result = v; }); }
      catch (e) { failure = e; t.abort(); }
    });
  });
}

function read(store, make) {
  return run([store], 'readonly', function (s, done) {
    var r = make(s[store]);
    r.onsuccess = function () { done(r.result); };
  });
}

window.DB = {
  get: function (key) { return read('kv', function (s) { return s.get(key); }); },
  set: function (key, val) { return run(['kv'], 'readwrite', function (s) { s.kv.put(val, key); }); },
  del: function (key) { return run(['kv'], 'readwrite', function (s) { s.kv.delete(key); }); },
  items: function () { return read('items', function (s) { return s.getAll(); }); },
  saveItem: function (item) { return run(['items'], 'readwrite', function (s) { s.items.put(item); }); },
  deleteItem: function (id) { return run(['items'], 'readwrite', function (s) { s.items.delete(id); }); },
  bill: function (no) { return read('bills', function (s) { return s.get(no); }); },
  bills: function () { return read('bills', function (s) { return s.getAll(); }); },
  billsOn: function (day) { return read('bills', function (s) { return s.index('day').getAll(day); }); },

  /* Gives the bill the next number, stores it and clears the draft, all together. */
  addBill: function (bill) {
    return run(['kv', 'bills'], 'readwrite', function (s, done) {
      var next = s.kv.get('nextNo');
      next.onsuccess = function () {
        var last = s.bills.openKeyCursor(null, 'prev');
        last.onsuccess = function () {
          var no = Math.max(next.result || 101, last.result ? last.result.key + 1 : 0);
          var saved = Object.assign({}, bill, { no: no });
          s.bills.add(saved);
          s.kv.put(no + 1, 'nextNo');
          s.kv.delete('draft');
          done(saved);
        };
      };
    });
  },

  cancelBill: function (no) {
    return run(['bills'], 'readwrite', function (s) {
      var r = s.bills.get(no);
      r.onsuccess = function () {
        if (r.result) s.bills.put(Object.assign(r.result, { cancelled: Date.now() }));
      };
    });
  },

  /* Used by restore: replaces everything in a single transaction. */
  replaceAll: function (data) {
    return run(['kv', 'items', 'bills'], 'readwrite', function (s) {
      s.kv.clear(); s.items.clear(); s.bills.clear();
      if (data.shop) s.kv.put(data.shop, 'shop');
      s.kv.put(data.nextNo, 'nextNo');
      data.items.forEach(function (i) { s.items.add(i); });
      data.bills.forEach(function (b) { s.bills.add(b); });
    });
  }
};
})();
