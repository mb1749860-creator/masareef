/* مصاريفي — core: storage, helpers, rendering.
   No network calls, no external resources. All data stays in IndexedDB on this device. */
'use strict';

var DB_NAME = 'masareef';
var DB_VER = 1;

var MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

var DEFAULT_CATS = [
  { id: 'food',      name: 'أكل وشرب',        icon: '🍽️' },
  { id: 'transport', name: 'مواصلات',          icon: '🚌' },
  { id: 'home',      name: 'بيت وفواتير',      icon: '🏠' },
  { id: 'health',    name: 'صحة',              icon: '💊' },
  { id: 'education', name: 'تعليم',            icon: '📚' },
  { id: 'clothes',   name: 'لبس',              icon: '👕' },
  { id: 'fun',       name: 'خروجات',           icon: '🎉' },
  { id: 'gifts',     name: 'هدايا',            icon: '🎁' },
  { id: 'savings',   name: 'تحويلات وتوفير',   icon: '🏦' },
  { id: 'other',     name: 'تاني',             icon: '📦' }
];

var EMOJI_CHOICES = ['🍽️', '🚌', '🏠', '💊', '📚', '👕', '🎉', '🎁', '🏦', '📦', '☕', '⛽', '📱', '✂️', '🧸', '🐾', '💼', '🧾', '🚗', '🍼', '💧', '🔧'];

var state = {
  month: '',
  view: 'home',
  cats: [],            /* custom categories only; defaults live in DEFAULT_CATS */
  expenses: [],
  income: [],
  filters: { q: '', cat: 'all', from: '', to: '' }
};

var db = null;

/* ------------------------------------------------------------------ *
 * IndexedDB
 * ------------------------------------------------------------------ */

function idbOpen() {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = function () {
      var d = req.result;
      if (!d.objectStoreNames.contains('expenses')) {
        d.createObjectStore('expenses', { keyPath: 'id' }).createIndex('month', 'month');
      }
      if (!d.objectStoreNames.contains('income')) {
        d.createObjectStore('income', { keyPath: 'id' }).createIndex('month', 'month');
      }
      if (!d.objectStoreNames.contains('cats')) {
        d.createObjectStore('cats', { keyPath: 'id' });
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

function idbAll(store) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction(store, 'readonly');
    var req = tx.objectStore(store).getAll();
    req.onsuccess = function () { resolve(req.result || []); };
    req.onerror = function () { reject(req.error); };
  });
}

function idbPut(store, obj) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(obj);
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { reject(tx.error); };
  });
}

function idbDel(store, id) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { reject(tx.error); };
  });
}

function idbClear(store) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { reject(tx.error); };
  });
}

function idbPutMany(store, items) {
  return new Promise(function (resolve, reject) {
    if (!items.length) return resolve();
    var tx = db.transaction(store, 'readwrite');
    var os = tx.objectStore(store);
    items.forEach(function (it) { os.put(it); });
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { reject(tx.error); };
  });
}

/* ------------------------------------------------------------------ *
 * helpers
 * ------------------------------------------------------------------ */

function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function dateKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function todayKey() { return dateKey(new Date()); }
function monthKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
function thisMonth() { return monthKey(new Date()); }

function parseDateKey(k) {
  var p = String(k || '').split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function addMonths(key, delta) {
  var p = key.split('-');
  var d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
  return monthKey(d);
}

function monthLabel(key, withYear) {
  var p = key.split('-');
  var name = MONTHS_AR[Number(p[1]) - 1] || key;
  return withYear === false ? name : name + ' ' + p[0];
}

function monthShort(key) {
  var p = key.split('-');
  return (MONTHS_AR[Number(p[1]) - 1] || '').slice(0, 4);
}

function dayLabel(dateStr) {
  var d = parseDateKey(dateStr);
  var now = new Date();
  var s = DAYS_AR[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS_AR[d.getMonth()];
  if (d.getFullYear() !== now.getFullYear()) s += ' ' + d.getFullYear();
  if (dateStr === todayKey()) return 'النهاردة · ' + s;
  var y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dateStr === dateKey(y)) return 'امبارح · ' + s;
  return s;
}

function shortDate(dateStr) {
  var d = parseDateKey(dateStr);
  return d.getDate() + ' ' + MONTHS_AR[d.getMonth()];
}

var nf = null;
try { nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }); } catch (e) { nf = null; }

function fmt(n) {
  var v = Number(n) || 0;
  if (Math.abs(v) < 0.005) v = 0;
  if (nf) return nf.format(v);
  var s = (Math.round(v * 100) / 100).toString();
  return s;
}

function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v == null ? '' : v).trim();
  s = s.replace(/[٠-٩]/g, function (c) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)); });
  s = s.replace(/[۰-۹]/g, function (c) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)); });
  s = s.replace(/[,\s]/g, '');
  var x = parseFloat(s);
  return isFinite(x) ? x : 0;
}

function round2(x) { return Math.round((Number(x) + Number.EPSILON) * 100) / 100; }

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function uid() {
  try {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    if (window.crypto && crypto.getRandomValues) {
      var b = new Uint8Array(16);
      crypto.getRandomValues(b);
      return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    }
  } catch (e) { /* ignore */ }
  return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function allCats() { return DEFAULT_CATS.concat(state.cats); }

function catOf(id) {
  var list = allCats();
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return { id: 'other', name: 'تاني', icon: '📦' };
}

function money(n) { return '<bdi>' + fmt(n) + '</bdi>'; }

/* ------------------------------------------------------------------ *
 * totals
 * ------------------------------------------------------------------ */

function totalsFor(month) {
  var inc = 0, exp = 0, i;
  for (i = 0; i < state.income.length; i++) if (state.income[i].month === month) inc += num(state.income[i].amount);
  for (i = 0; i < state.expenses.length; i++) if (state.expenses[i].month === month) exp += num(state.expenses[i].amount);
  inc = round2(inc); exp = round2(exp);
  return { income: inc, spent: exp, left: round2(inc - exp) };
}

function catTotals(month) {
  var map = {}, i, e;
  for (i = 0; i < state.expenses.length; i++) {
    e = state.expenses[i];
    if (e.month !== month) continue;
    map[e.cat] = (map[e.cat] || 0) + num(e.amount);
  }
  var arr = Object.keys(map).map(function (id) {
    var c = catOf(id);
    return { id: id, name: c.name, icon: c.icon, total: round2(map[id]) };
  });
  arr.sort(function (a, b) { return b.total - a.total; });
  return arr;
}

function monthsWithData() {
  var set = {};
  state.expenses.forEach(function (e) { set[e.month] = 1; });
  state.income.forEach(function (i) { set[i.month] = 1; });
  set[thisMonth()] = 1;
  set[state.month] = 1;
  return Object.keys(set).sort().reverse();
}

function expensesOfMonth(month) {
  return state.expenses.filter(function (e) { return e.month === month; });
}

function incomeOfMonth(month) {
  return state.income.filter(function (i) { return i.month === month; })
    .sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
}

/* ------------------------------------------------------------------ *
 * filtering (expense list)
 * ------------------------------------------------------------------ */

function hasFilters() {
  var f = state.filters;
  return !!(f.q.trim() || f.cat !== 'all' || f.from || f.to);
}

function filteredExpenses() {
  var f = state.filters;
  var q = f.q.trim().toLowerCase();
  var list = state.expenses.filter(function (e) {
    if (e.month !== state.month) return false;
    if (f.cat !== 'all' && e.cat !== f.cat) return false;
    if (f.from && e.date < f.from) return false;
    if (f.to && e.date > f.to) return false;
    if (q) {
      var hay = (catOf(e.cat).name + ' ' + (e.note || '') + ' ' + fmt(e.amount) + ' ' + e.amount + ' ' + e.date).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
  list.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
  return list;
}

function groupByDay(list) {
  var out = [], cur = null;
  list.forEach(function (e) {
    if (!cur || cur.date !== e.date) { cur = { date: e.date, items: [], total: 0 }; out.push(cur); }
    cur.items.push(e);
    cur.total = round2(cur.total + num(e.amount));
  });
  return out;
}

/* ------------------------------------------------------------------ *
 * rendering — home
 * ------------------------------------------------------------------ */

function catRowsHTML(rows, spent) {
  var max = rows.length ? rows[0].total : 0;
  return rows.map(function (r, idx) {
    var w = max > 0 ? Math.max(3, Math.round(r.total / max * 100)) : 0;
    var tag = idx === 0 && rows.length > 1 ? '<span class="tag">الأكتر</span>' : '';
    return '' +
      '<button class="catrow" data-act="filter-cat" data-cat="' + esc(r.id) + '">' +
        '<span class="ci" aria-hidden="true">' + esc(r.icon) + '</span>' +
        '<span class="cwrap">' +
          '<span class="cname">' + esc(r.name) + tag + '</span>' +
          '<span class="cbar"><i style="width:' + w + '%"></i></span>' +
        '</span>' +
        '<span class="camt">' + money(r.total) + '</span>' +
      '</button>';
  }).join('');
}

function homeHTML() {
  var t = totalsFor(state.month);
  var rows = catTotals(state.month);
  var hasIncome = t.income > 0;
  var pct = hasIncome ? Math.round(t.spent / t.income * 100) : 0;
  var barPct = Math.max(0, Math.min(100, pct));
  var over = hasIncome && t.spent > t.income;
  var incEntries = incomeOfMonth(state.month);
  var recent = expensesOfMonth(state.month).slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  }).slice(0, 5);

  var h = '';

  /* month switcher */
  h += '<div class="monthbar">' +
    '<button class="iconbtn" data-act="month-prev" aria-label="الشهر السابق">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' +
    '</button>' +
    '<button class="monthpick" data-act="nav" data-view="months" aria-label="تغيير الشهر">' +
      '<span class="mlabel">' + esc(monthLabel(state.month)) + '</span>' +
      '<span class="mhint">اضغط للشهور التانية</span>' +
    '</button>' +
    '<button class="iconbtn" data-act="month-next" aria-label="الشهر الجاي">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>' +
    '</button>' +
  '</div>';

  /* hero */
  h += '<section class="card hero">';
  h += '<div class="hero-label">' + (hasIncome ? 'الفاضل من الشهر' : 'المصروف لحد دلوقتي') + '</div>';
  h += '<div class="hero-amount' + (!hasIncome && t.spent > 0 ? '' : (t.left < 0 ? ' neg' : '')) + '">' +
        money(hasIncome ? t.left : t.spent) + '<span class="cur">ج.م</span></div>';
  h += '<div class="hero-grid">' +
        '<div class="hg"><span>الداخل</span><b>' + money(t.income) + '</b></div>' +
        '<div class="hg"><span>المصروف</span><b>' + money(t.spent) + '</b></div>' +
      '</div>';
  if (hasIncome) {
    h += '<div class="bar' + (over ? ' over' : '') + '"><i style="width:' + (over ? 100 : barPct) + '%"></i></div>';
    h += '<div class="bar-note">' + (over
      ? 'صرفت أكتر من الدخل بـ ' + money(round2(t.spent - t.income)) + ' ج.م'
      : 'صرفت ' + pct + '% من دخل الشهر · فاضل ' + (100 - pct) + '%') + '</div>';
  } else {
    h += '<div class="quiet">لسه مسجلتش دخل الشهر ده. سجّل القبض عشان تعرف الفاضل.</div>';
  }
  h += '</section>';

  /* actions */
  h += '<div class="actions">' +
    '<button class="btn btn-primary btn-lg" data-act="add-expense">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
      'إضافة مصروف</button>' +
    '<button class="btn btn-soft btn-lg" data-act="add-income">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
      'إضافة دخل</button>' +
  '</div>';

  /* categories */
  if (rows.length) {
    h += '<section class="card">' +
      '<div class="sec-head"><h3>صرفت إيه</h3><span class="muted">' + money(t.spent) + ' ج.م</span></div>' +
      '<div class="catlist">' + catRowsHTML(rows, t.spent) + '</div>' +
      '<div class="biggest">أكتر حاجة صرفت فيها: <b>' + esc(rows[0].name) + '</b> بـ ' + money(rows[0].total) + ' ج.م' +
        (t.spent > 0 ? ' (' + Math.round(rows[0].total / t.spent * 100) + '% من المصروف)' : '') + '</div>' +
    '</section>';
  }

  /* income entries */
  h += '<section class="card">' +
    '<div class="sec-head"><h3>الدخل</h3>' +
      '<button class="linkbtn" data-act="add-income">＋ إضافة</button>' +
    '</div>';
  if (incEntries.length) {
    h += '<div class="rowlist">' + incEntries.map(function (i) {
      return '<button class="row" data-act="edit-income" data-id="' + esc(i.id) + '">' +
        '<span class="rname">' + esc(i.label || 'دخل') + '<span class="rdate">' + esc(shortDate(i.date)) + '</span></span>' +
        '<span class="ramt">' + money(i.amount) + '</span>' +
      '</button>';
    }).join('') + '</div>';
  } else {
    h += '<div class="empty-line">مفيش دخل مسجل للشهر ده</div>';
  }
  h += '</section>';

  /* recent expenses */
  if (recent.length) {
    h += '<section class="card">' +
      '<div class="sec-head"><h3>آخر المصاريف</h3>' +
        '<button class="linkbtn" data-act="nav" data-view="list">شوف الكل</button>' +
      '</div><div class="rowlist">' + recent.map(function (e) {
        var c = catOf(e.cat);
        return '<button class="row" data-act="edit-expense" data-id="' + esc(e.id) + '">' +
          '<span class="rname">' + esc(c.name) +
            (e.note ? '<span class="rdate">' + esc(e.note) + '</span>' : '<span class="rdate">' + esc(shortDate(e.date)) + '</span>') +
          '</span>' +
          '<span class="ramt">' + money(e.amount) + '</span>' +
        '</button>';
      }).join('') + '</div></section>';
  }

  return h;
}

/* ------------------------------------------------------------------ *
 * rendering — expense list
 * ------------------------------------------------------------------ */

function catOptionsHTML() {
  return '<option value="all">كل الأقسام</option>' + allCats().map(function (c) {
    return '<option value="' + esc(c.id) + '"' + (state.filters.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
  }).join('');
}

function listViewHTML() {
  var f = state.filters;
  return '' +
    '<div class="pagehead"><h2>المصاريف</h2><span class="chip-static">' + esc(monthLabel(state.month)) + '</span></div>' +
    '<div class="card filters">' +
      '<div class="searchwrap">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>' +
        '<input id="f-q" type="search" inputmode="search" autocomplete="off" placeholder="دوّر بكلمة أو مبلغ…" value="' + esc(f.q) + '">' +
      '</div>' +
      '<div class="frow">' +
        '<select id="f-cat" aria-label="القسم">' + catOptionsHTML() + '</select>' +
        '<label class="datefield"><span>من تاريخ</span><input id="f-from" type="date" value="' + esc(f.from) + '"></label>' +
        '<label class="datefield"><span>إلى تاريخ</span><input id="f-to" type="date" value="' + esc(f.to) + '"></label>' +
        '<div class="clearwrap"><button class="linkbtn" data-act="clear-filters">مسح الفلاتر</button></div>' +
      '</div>' +
    '</div>' +
    '<div id="list-body">' + listBodyHTML() + '</div>';
}

function listBodyHTML() {
  var list = filteredExpenses();
  var groups = groupByDay(list);
  var sum = list.reduce(function (a, e) { return a + num(e.amount); }, 0);
  var h = '';

  if (!list.length) {
    h += '<div class="card"><div class="empty"><span class="big">🧾</span>' +
      (hasFilters() ? 'مفيش مصاريف مطابقة للفلاتر دي.<br>جرّب تمسح الفلاتر أو تغيّر الشهر.'
                    : 'لسه مفيش مصاريف في الشهر ده.<br>ابدأ بإضافة أول مصروف.') +
      '</div></div>';
    return h;
  }

  h += '<div class="list-sum">' + list.length + ' مصروف · إجمالي <b>' + money(round2(sum)) + '</b> ج.م' +
       (hasFilters() ? ' <span>· بـ فلتر</span>' : '') + '</div>';

  groups.forEach(function (g) {
    h += '<div class="daygroup">' +
      '<div class="dayhead"><span>' + esc(dayLabel(g.date)) + '</span><b>' + money(g.total) + ' ج.م</b></div>' +
      '<div class="daycard">' + g.items.map(function (e) {
        var c = catOf(e.cat);
        return '<button class="exp" data-act="edit-expense" data-id="' + esc(e.id) + '">' +
          '<span class="ci" aria-hidden="true">' + esc(c.icon) + '</span>' +
          '<span class="emain">' +
            '<span class="ename">' + esc(c.name) + '</span>' +
            (e.note ? '<span class="enote">' + esc(e.note) + '</span>' : '') +
          '</span>' +
          '<span class="eamt">' + money(e.amount) + '</span>' +
        '</button>';
      }).join('') + '</div>' +
    '</div>';
  });

  return h;
}

/* ------------------------------------------------------------------ *
 * rendering — months
 * ------------------------------------------------------------------ */

function monthsViewHTML() {
  var months = monthsWithData();
  var rows = months.map(function (m) { return { m: m, t: totalsFor(m) }; });
  var maxSpent = rows.reduce(function (a, r) { return Math.max(a, r.t.spent); }, 0);
  var chartRows = rows.slice(0, 6).reverse();

  var h = '<div class="pagehead"><h2>الشهور</h2><span class="chip-static">' + rows.length + ' شهر</span></div>';

  if (chartRows.length > 1) {
    h += '<section class="card"><div class="sec-head"><h3>المصروف شهر ورا شهر</h3></div><div class="chart">' +
      chartRows.map(function (r) {
        var w = maxSpent > 0 ? Math.max(2, Math.round(r.t.spent / maxSpent * 100)) : 0;
        return '<div class="chartrow"><span class="cl">' + esc(monthLabel(r.m, false)) + '</span>' +
          '<span class="cbar"><i style="width:' + w + '%"></i></span>' +
          '<span class="cv">' + money(r.t.spent) + '</span></div>';
      }).join('') + '</div></section>';
  }

  h += '<section class="card" style="padding:6px 12px">' + rows.map(function (r) {
    return '<button class="mrow' + (r.m === state.month ? ' current' : '') + '" data-act="pick-month" data-month="' + esc(r.m) + '">' +
      '<span class="mname">' + esc(monthLabel(r.m)) + '</span>' +
      '<span class="mmeta">داخل ' + money(r.t.income) + ' · مصروف ' + money(r.t.spent) + '</span>' +
      '<span class="mleft' + (r.t.left < 0 ? ' neg' : '') + '">' + money(r.t.left) + '</span>' +
    '</button>';
  }).join('') + '</section>';

  h += '<p class="hint">اضغط على أي شهر عشان تفتحه وتشوف تفاصيله. الفاضل = الداخل − المصروف.</p>';
  return h;
}

/* ------------------------------------------------------------------ *
 * rendering — backup
 * ------------------------------------------------------------------ */

function backupViewHTML() {
  var h = '<div class="pagehead"><h2>النسخة الاحتياطية</h2></div>';

  h += '<section class="card">' +
    '<h3>بياناتك على جهازك</h3>' +
    '<p>كل المصاريف والدخل محفوظين جوه التطبيق على الموبايل ده، ويعمل من غير إنترنت. مفيش حساب ولا تسجيل دخول، ومفيش أي حاجة بتطلع من جهازك.</p>' +
    '<p>النسخة الاحتياطية هي أمانك: ملف واحد فيه كل حاجة، تحفظه في «الملفات» أو تبعته لنفسك على واتساب. لو غيّرت الموبايل أو مسحت التطبيق، ترجّع منه كل حاجة.</p>' +
    '<div class="stats">' +
      '<span class="stat"><b>' + state.expenses.length + '</b> مصروف</span>' +
      '<span class="stat"><b>' + state.income.length + '</b> دخل</span>' +
      '<span class="stat"><b>' + allCats().length + '</b> قسم</span>' +
      '<span class="stat">آخر حركة: <b>' + esc(lastActivityLabel()) + '</b></span>' +
    '</div>' +
    '<div class="actions">' +
      '<button class="btn btn-primary btn-lg" data-act="export">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8.2 10.6 12 14.4l3.8-3.8"/><path d="M5 16.5v2.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2.5"/></svg>' +
        'حفظ نسخة احتياطية</button>' +
      '<button class="btn btn-soft btn-lg" data-act="import">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4.6"/><path d="M8.2 8.4 12 4.6l3.8 3.8"/><path d="M5 16.5v2.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2.5"/></svg>' +
        'استرجاع من نسخة</button>' +
    '</div>' +
  '</section>';

  h += '<section class="card">' +
    '<h3>الأقسام</h3>' +
    '<p>الأقسام الجاهزة موجودة دايمًا. أي قسم تضيفه بنفسك تقدر تمسحه، ومصاريفه تتحول على «تاني».</p>' +
    '<div class="rowlist">' + allCats().map(function (c) {
      var isDefault = DEFAULT_CATS.some(function (d) { return d.id === c.id; });
      var n = state.expenses.filter(function (e) { return e.cat === c.id; }).length;
      return '<div class="row"><span class="rname"><span class="ci" style="width:26px;height:26px;font-size:14px">' + esc(c.icon) + '</span> ' + esc(c.name) +
        '<span class="rdate">' + n + ' مصروف</span></span>' +
        (isDefault ? '<span class="rdate">أساسي</span>'
                   : '<button class="linkbtn" data-act="del-cat" data-cat="' + esc(c.id) + '" style="color:var(--danger)">مسح</button>') +
      '</div>';
    }).join('') + '</div>' +
    '<div class="actions" style="margin-top:10px"><button class="btn btn-soft" data-act="new-cat">＋ إضافة قسم</button></div>' +
  '</section>';

  h += '<section class="card dangerzone">' +
    '<h3>مسح كل البيانات</h3>' +
    '<p>ده بيمسح كل المصاريف والدخل من على الجهاز نهائيًا. مش هينفع نرجّعهم إلا من نسخة احتياطية.</p>' +
    '<button class="btn btn-danger" data-act="clear-all">مسح كل البيانات</button>' +
  '</section>';

  h += '<section class="card">' +
    '<h3>تخليه أيقونة على الشاشة</h3>' +
    '<p>على الآيفون من سفاري: اضغط زر المشاركة (المربع اللي فيه سهم لفوق) ← «إضافة إلى الشاشة الرئيسية» ← «إضافة».</p>' +
    '<p>على أندرويد من كروم: القائمة (٣ نقط) ← «تثبيت التطبيق».</p>' +
  '</section>';

  h += '<p class="maker">Made by Mohamed Belal</p>';
  return h;
}

function lastActivityLabel() {
  var dates = [];
  state.expenses.forEach(function (e) { if (e.date) dates.push(e.date); });
  state.income.forEach(function (i) { if (i.date) dates.push(i.date); });
  if (!dates.length) return 'مفيش';
  dates.sort();
  return shortDate(dates[dates.length - 1]);
}
