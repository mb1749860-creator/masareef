/* مصاريفي — screens, sheets, events, backup. */
'use strict';

/* ------------------------------------------------------------------ *
 * layers (sheets & modals)
 * ------------------------------------------------------------------ */

function openLayer(html) {
  var layers = $('#layers');
  layers.innerHTML = html;
  document.body.classList.add('locked');
}

function closeLayer() {
  var layers = $('#layers');
  layers.innerHTML = '';
  document.body.classList.remove('locked');
}

function toast(msg) {
  var el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
}

/* ------------------------------------------------------------------ *
 * views
 * ------------------------------------------------------------------ */

var VIEWS = { home: '#view-home', list: '#view-list', months: '#view-months', backup: '#view-backup' };

function render() {
  var html = '';
  if (state.view === 'home') html = homeHTML();
  else if (state.view === 'list') html = listViewHTML();
  else if (state.view === 'months') html = monthsViewHTML();
  else html = backupViewHTML();
  $(VIEWS[state.view]).innerHTML = html;
}

function setView(name) {
  if (!VIEWS[name]) name = 'home';
  state.view = name;
  Object.keys(VIEWS).forEach(function (k) {
    $(VIEWS[k]).classList.toggle('hidden', k !== name);
  });
  $$('.tab').forEach(function (t) {
    if (t.getAttribute('data-view') === name) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  $('#fab').classList.toggle('hidden', name !== 'list');
  render();
  window.scrollTo(0, 0);
}

function updateListBody() {
  var el = $('#list-body');
  if (el) el.innerHTML = listBodyHTML();
}

function setMonth(m) {
  state.month = m;
  render();
}

/* ------------------------------------------------------------------ *
 * expense sheet
 * ------------------------------------------------------------------ */

var sheet = null;

function defaultDateForMonth() {
  if (state.month === thisMonth()) return todayKey();
  return state.month + '-01';
}

function findExpense(id) {
  for (var i = 0; i < state.expenses.length; i++) if (state.expenses[i].id === id) return state.expenses[i];
  return null;
}

function findIncome(id) {
  for (var i = 0; i < state.income.length; i++) if (state.income[i].id === id) return state.income[i];
  return null;
}

function catGridHTML(selected) {
  var chips = allCats().map(function (c) {
    return '<button type="button" class="catchip' + (c.id === selected ? ' on' : '') + '" data-act="pick-cat" data-cat="' + esc(c.id) + '">' +
      '<span class="ci" aria-hidden="true">' + esc(c.icon) + '</span><span>' + esc(c.name) + '</span></button>';
  }).join('');
  chips += '<button type="button" class="catchip add" data-act="new-cat"><span class="ci" aria-hidden="true">＋</span><span>قسم جديد</span></button>';
  return chips;
}

function dateChipsHTML(date) {
  var t = todayKey();
  var y = dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 1));
  return '<button type="button" class="dchip' + (date === t ? ' on' : '') + '" data-act="date-quick" data-date="' + t + '">اليوم</button>' +
         '<button type="button" class="dchip' + (date === y ? ' on' : '') + '" data-act="date-quick" data-date="' + y + '">أمس</button>';
}

function openExpenseSheet(id) {
  var item = id ? findExpense(id) : null;
  sheet = {
    kind: 'expense',
    id: item ? item.id : null,
    cat: item ? item.cat : (allCats()[0] ? allCats()[0].id : 'other'),
    date: item ? item.date : defaultDateForMonth(),
    createdAt: item ? item.createdAt : null
  };

  var h = '' +
    '<div class="backdrop" data-act="sheet-close"></div>' +
    '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + (item ? 'تعديل مصروف' : 'مصروف جديد') + '">' +
      '<div class="sheet-grab"></div>' +
      '<div class="sheet-head">' +
        '<h2>' + (item ? 'تعديل المصروف' : 'مصروف جديد') + '</h2>' +
        '<button type="button" class="iconbtn plain" data-act="sheet-close" aria-label="إغلاق">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="amount-label">المبلغ بالجنيه</div>' +
      '<div class="amount-row">' +
        '<input id="x-amount" class="amount-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="' + (item ? esc(String(item.amount)) : '') + '">' +
        '<span class="amount-cur">ج.م</span>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<div class="field-label">القسم</div>' +
        '<div class="catgrid" id="x-cats">' + catGridHTML(sheet.cat) + '</div>' +
        '<div class="field-label">التاريخ</div>' +
        '<div class="datebar" id="x-dates">' + dateChipsHTML(sheet.date) +
          '<input id="x-date" class="dateinput" type="date" value="' + esc(sheet.date) + '" aria-label="تاريخ المصروف">' +
        '</div>' +
        '<div class="field-label">ملاحظة <span class="opt">(اختياري)</span></div>' +
        '<input id="x-note" class="textinput" type="text" autocomplete="off" placeholder="مثلاً: عشاء بره" value="' + (item ? esc(item.note || '') : '') + '">' +
        '<div class="err" id="x-err"></div>' +
      '</div>' +
      '<div class="sheet-foot">' +
        '<button type="button" class="btn btn-primary btn-lg" data-act="save-expense">' + (item ? 'حفظ التعديل' : 'حفظ المصروف') + '</button>' +
        (item ? '<button type="button" class="btn btn-danger-ghost" data-act="delete-expense" data-id="' + esc(item.id) + '">حذف المصروف</button>' : '') +
      '</div>' +
    '</div>';

  openLayer(h);
  var input = $('#x-amount');
  if (input) {
    setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 120);
  }
}

async function saveExpense() {
  var amount = round2(num($('#x-amount').value));
  var errEl = $('#x-err');
  if (!(amount > 0)) {
    if (errEl) errEl.textContent = 'اكتب المبلغ الأول';
    var inp = $('#x-amount');
    if (inp) inp.focus();
    return;
  }
  var date = ($('#x-date') && $('#x-date').value) || sheet.date || todayKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = todayKey();
  var noteEl = $('#x-note');
  var obj = {
    id: sheet.id || uid(),
    month: date.slice(0, 7),
    date: date,
    amount: amount,
    cat: sheet.cat || 'other',
    note: noteEl ? noteEl.value.trim().slice(0, 200) : '',
    createdAt: sheet.createdAt || new Date().toISOString()
  };
  await idbPut('expenses', obj);
  var idx = -1;
  for (var i = 0; i < state.expenses.length; i++) if (state.expenses[i].id === obj.id) idx = i;
  if (idx >= 0) state.expenses[idx] = obj; else state.expenses.push(obj);

  closeLayer();
  var moved = obj.month !== state.month;
  state.month = obj.month;
  render();
  toast(moved ? 'اتسجل في شهر ' + monthLabel(obj.month) : (sheet.id ? 'اتعدّل' : 'اتسجل المصروف'));
  sheet = null;
}

async function deleteExpense(id) {
  confirmBox('حذف المصروف', 'هيتشال من الشهر نهائيًا. متأكد؟', 'احذف', async function () {
    await idbDel('expenses', id);
    state.expenses = state.expenses.filter(function (e) { return e.id !== id; });
    closeLayer();
    render();
    toast('اتحذف المصروف');
  });
}

/* ------------------------------------------------------------------ *
 * income sheet
 * ------------------------------------------------------------------ */

function openIncomeSheet(id) {
  var item = id ? findIncome(id) : null;
  sheet = {
    kind: 'income',
    id: item ? item.id : null,
    date: item ? item.date : defaultDateForMonth(),
    createdAt: item ? item.createdAt : null
  };
  var labels = ['الراتب', 'شغل إضافي', 'هدية', 'تاني'];

  var h = '' +
    '<div class="backdrop" data-act="sheet-close"></div>' +
    '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + (item ? 'تعديل دخل' : 'دخل جديد') + '">' +
      '<div class="sheet-grab"></div>' +
      '<div class="sheet-head">' +
        '<h2>' + (item ? 'تعديل الدخل' : 'دخل جديد') + '</h2>' +
        '<button type="button" class="iconbtn plain" data-act="sheet-close" aria-label="إغلاق">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="amount-label">المبلغ بالجنيه</div>' +
      '<div class="amount-row">' +
        '<input id="x-amount" class="amount-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="' + (item ? esc(String(item.amount)) : '') + '">' +
        '<span class="amount-cur">ج.م</span>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<div class="field-label">الدخل من إيه</div>' +
        '<div class="datebar" style="flex-wrap:wrap;gap:8px">' + labels.map(function (l) {
          return '<button type="button" class="dchip" data-act="income-label" data-label="' + esc(l) + '">' + esc(l) + '</button>';
        }).join('') + '</div>' +
        '<input id="x-label" class="textinput" type="text" autocomplete="off" placeholder="اكتب مصدر الدخل" value="' + (item ? esc(item.label || '') : 'الراتب') + '" style="margin-top:10px">' +
        '<div class="field-label">التاريخ</div>' +
        '<div class="datebar" id="x-dates">' + dateChipsHTML(sheet.date) +
          '<input id="x-date" class="dateinput" type="date" value="' + esc(sheet.date) + '" aria-label="تاريخ الدخل">' +
        '</div>' +
        '<div class="err" id="x-err"></div>' +
      '</div>' +
      '<div class="sheet-foot">' +
        '<button type="button" class="btn btn-primary btn-lg" data-act="save-income">' + (item ? 'حفظ التعديل' : 'حفظ الدخل') + '</button>' +
        (item ? '<button type="button" class="btn btn-danger-ghost" data-act="delete-income" data-id="' + esc(item.id) + '">حذف الدخل</button>' : '') +
      '</div>' +
    '</div>';

  openLayer(h);
  var input = $('#x-amount');
  if (input) setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 120);
}

async function saveIncome() {
  var amount = round2(num($('#x-amount').value));
  if (!(amount > 0)) {
    var e = $('#x-err');
    if (e) e.textContent = 'اكتب المبلغ الأول';
    var inp = $('#x-amount');
    if (inp) inp.focus();
    return;
  }
  var date = ($('#x-date') && $('#x-date').value) || sheet.date || todayKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = todayKey();
  var labelEl = $('#x-label');
  var obj = {
    id: sheet.id || uid(),
    month: date.slice(0, 7),
    date: date,
    amount: amount,
    label: (labelEl && labelEl.value.trim()) || 'دخل',
    createdAt: sheet.createdAt || new Date().toISOString()
  };
  await idbPut('income', obj);
  var idx = -1;
  for (var i = 0; i < state.income.length; i++) if (state.income[i].id === obj.id) idx = i;
  if (idx >= 0) state.income[idx] = obj; else state.income.push(obj);

  closeLayer();
  state.month = obj.month;
  render();
  toast(sheet.id ? 'اتعدّل' : 'اتسجل الدخل');
  sheet = null;
}

async function deleteIncome(id) {
  confirmBox('حذف الدخل', 'هيتشال من الشهر نهائيًا. متأكد؟', 'احذف', async function () {
    await idbDel('income', id);
    state.income = state.income.filter(function (i) { return i.id !== id; });
    closeLayer();
    render();
    toast('اتحذف الدخل');
  });
}

/* ------------------------------------------------------------------ *
 * modals
 * ------------------------------------------------------------------ */

function confirmBox(title, text, yesLabel, onYes, extraAction) {
  var h = '<div class="modal-wrap">' +
    '<div class="backdrop" data-act="sheet-close" style="z-index:-1"></div>' +
    '<div class="modal" role="dialog" aria-modal="true">' +
      '<h2>' + esc(title) + '</h2>' +
      '<p>' + esc(text) + '</p>' +
      '<div class="actions">' +
        '<button type="button" class="btn btn-danger btn-lg" data-act="confirm-yes">' + esc(yesLabel) + '</button>' +
        (extraAction ? '<button type="button" class="btn btn-soft btn-lg" data-act="confirm-extra">' + esc(extraAction.label) + '</button>' : '') +
        '<button type="button" class="btn btn-lg" data-act="sheet-close">إلغاء</button>' +
      '</div>' +
    '</div>' +
  '</div>';
  openLayer(h);
  confirmBox._yes = onYes;
  confirmBox._extra = extraAction ? extraAction.run : null;
}

function openCategoryModal() {
  var picked = { emoji: '🧾' };
  var h = '<div class="modal-wrap">' +
    '<div class="backdrop" data-act="sheet-close" style="z-index:-1"></div>' +
    '<div class="modal" role="dialog" aria-modal="true">' +
      '<h2>قسم جديد</h2>' +
      '<p>اكتب اسم القسم واختار شكل يوضّحه.</p>' +
      '<input id="ncat-name" class="textinput" type="text" autocomplete="off" placeholder="مثلاً: قهوة" maxlength="24">' +
      '<div class="err" id="ncat-err"></div>' +
      '<div class="emoji-grid" id="ncat-emojis">' + EMOJI_CHOICES.map(function (em, i) {
        return '<button type="button" class="emojibtn' + (em === '🧾' ? ' on' : '') + '" data-act="cat-emoji" data-emoji="' + esc(em) + '">' + esc(em) + '</button>';
      }).join('') + '</div>' +
      '<div class="actions">' +
        '<button type="button" class="btn btn-primary btn-lg" data-act="cat-save">حفظ القسم</button>' +
        '<button type="button" class="btn btn-lg" data-act="sheet-close">إلغاء</button>' +
      '</div>' +
    '</div>' +
  '</div>';
  openLayer(h);
  openCategoryModal._emoji = '🧾';
  var inp = $('#ncat-name');
  if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 100);
}

async function saveCategory() {
  var nameEl = $('#ncat-name');
  var name = nameEl ? nameEl.value.trim() : '';
  var errEl = $('#ncat-err');
  if (!name) {
    if (errEl) errEl.textContent = 'اكتب اسم القسم';
    return;
  }
  var exists = allCats().some(function (c) { return c.name.trim() === name; });
  if (exists) {
    if (errEl) errEl.textContent = 'فيه قسم بالاسم ده بالفعل';
    return;
  }
  var cat = { id: 'c_' + uid().slice(0, 8), name: name.slice(0, 24), icon: openCategoryModal._emoji || '🧾' };
  await idbPut('cats', cat);
  state.cats.push(cat);
  closeLayer();
  render();
  if (sheet && sheet.kind === 'expense') {
    sheet.cat = cat.id;
    openExpenseSheetFromState();
    return;
  }
  toast('اتضاف القسم');
}

function openExpenseSheetFromState() {
  /* re-open the expense sheet with the current sheet state preserved */
  var keep = sheet;
  var item = keep.id ? findExpense(keep.id) : null;
  var fake = item ? null : { amount: '', note: '' };
  var h = '' +
    '<div class="backdrop" data-act="sheet-close"></div>' +
    '<div class="sheet" role="dialog" aria-modal="true" aria-label="مصروف جديد">' +
      '<div class="sheet-grab"></div>' +
      '<div class="sheet-head"><h2>' + (item ? 'تعديل المصروف' : 'مصروف جديد') + '</h2>' +
        '<button type="button" class="iconbtn plain" data-act="sheet-close" aria-label="إغلاق">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="amount-label">المبلغ بالجنيه</div>' +
      '<div class="amount-row">' +
        '<input id="x-amount" class="amount-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="' + esc(keep._amount || '') + '">' +
        '<span class="amount-cur">ج.م</span></div>' +
      '<div class="sheet-body">' +
        '<div class="field-label">القسم</div>' +
        '<div class="catgrid" id="x-cats">' + catGridHTML(keep.cat) + '</div>' +
        '<div class="field-label">التاريخ</div>' +
        '<div class="datebar" id="x-dates">' + dateChipsHTML(keep.date) +
          '<input id="x-date" class="dateinput" type="date" value="' + esc(keep.date) + '"></div>' +
        '<div class="field-label">ملاحظة <span class="opt">(اختياري)</span></div>' +
        '<input id="x-note" class="textinput" type="text" autocomplete="off" placeholder="مثلاً: عشاء بره" value="' + esc(keep._note || '') + '">' +
        '<div class="err" id="x-err"></div>' +
      '</div>' +
      '<div class="sheet-foot">' +
        '<button type="button" class="btn btn-primary btn-lg" data-act="save-expense">' + (item ? 'حفظ التعديل' : 'حفظ المصروف') + '</button>' +
        (item ? '<button type="button" class="btn btn-danger-ghost" data-act="delete-expense" data-id="' + esc(item.id) + '">حذف المصروف</button>' : '') +
      '</div>' +
    '</div>';
  openLayer(h);
  var input = $('#x-amount');
  if (input) setTimeout(function () { try { input.focus(); } catch (e) {} }, 100);
}

/* ------------------------------------------------------------------ *
 * backup: export / import / clear
 * ------------------------------------------------------------------ */

function buildBackup() {
  return {
    app: 'masareef',
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: state.cats.map(function (c) { return { id: c.id, name: c.name, icon: c.icon }; }),
    income: state.income.map(function (i) {
      return { id: i.id, month: i.month, date: i.date, amount: i.amount, label: i.label, createdAt: i.createdAt };
    }),
    expenses: state.expenses.map(function (e) {
      return { id: e.id, month: e.month, date: e.date, amount: e.amount, cat: e.cat, note: e.note, createdAt: e.createdAt };
    })
  };
}

async function doExport() {
  var json = JSON.stringify(buildBackup(), null, 2);
  var name = 'masareef-backup-' + todayKey() + '.json';

  var shareable = false;
  try {
    var file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'نسخة احتياطية — مصاريفي' });
      toast('اختار مكان حفظ النسخة');
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    shareable = false;
  }

  try {
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 2000);
    toast('النسخة اتحفظت: ' + name);
  } catch (e) {
    toast('مقدرناش نحفظ الملف على المتصفح ده');
  }
}

function normalizeExpense(x) {
  if (!x || typeof x !== 'object') return null;
  var date = String(x.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  var amount = round2(num(x.amount));
  if (!(amount > 0)) return null;
  return {
    id: String(x.id || uid()),
    month: date.slice(0, 7),
    date: date,
    amount: amount,
    cat: String(x.cat || 'other'),
    note: String(x.note || '').slice(0, 200),
    createdAt: String(x.createdAt || new Date().toISOString())
  };
}

function normalizeIncome(x) {
  if (!x || typeof x !== 'object') return null;
  var date = String(x.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  var amount = round2(num(x.amount));
  if (!(amount > 0)) return null;
  return {
    id: String(x.id || uid()),
    month: date.slice(0, 7),
    date: date,
    amount: amount,
    label: String(x.label || 'دخل').slice(0, 40),
    createdAt: String(x.createdAt || new Date().toISOString())
  };
}

async function handleImportFile(file) {
  if (!file) return;
  var text = '';
  try { text = await file.text(); } catch (e) { toast('مقدرناش نقرا الملف'); return; }

  var data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (!data || typeof data !== 'object' || (!Array.isArray(data.expenses) && !Array.isArray(data.income))) {
    confirmBox('الملف مش نسخة', 'الملف ده مش نسخة احتياطية من التطبيق، أو إنه تلف. جرّب ملف تاني.', 'تمام', closeLayer);
    return;
  }

  var exps = (data.expenses || []).map(normalizeExpense).filter(Boolean);
  var incs = (data.income || []).map(normalizeIncome).filter(Boolean);
  var cats = (data.categories || []).filter(function (c) { return c && c.id && c.name; }).map(function (c) {
    return { id: String(c.id), name: String(c.name).slice(0, 24), icon: String(c.icon || '🧾') };
  });

  if (!exps.length && !incs.length) {
    confirmBox('النسخة فاضية', 'الملف ده مفيهوش أي مصاريف ولا دخل.', 'تمام', closeLayer);
    return;
  }

  var when = '';
  if (data.exportedAt) {
    var ex = new Date(data.exportedAt);
    when = isNaN(ex.getTime()) ? '' : shortDate(dateKey(ex));
  }

  var h = '<div class="modal-wrap">' +
    '<div class="backdrop" data-act="sheet-close" style="z-index:-1"></div>' +
    '<div class="modal" role="dialog" aria-modal="true">' +
      '<h2>نسخة جاهزة للاسترجاع</h2>' +
      '<p>النسخة فيها <b>' + exps.length + '</b> مصروف و <b>' + incs.length + '</b> دخل' + (when ? ' (من ' + esc(when) + ')' : '') + '.<br>' +
      'تحب تضيفها على اللي موجود، ولا تستبدل كل حاجة؟</p>' +
      '<div class="actions">' +
        '<button type="button" class="btn btn-primary btn-lg" data-act="import-merge">أضف اللي مش موجود</button>' +
        '<button type="button" class="btn btn-soft btn-lg" data-act="import-replace">استبدل كل حاجة</button>' +
        '<button type="button" class="btn btn-lg" data-act="sheet-close">إلغاء</button>' +
      '</div>' +
    '</div>' +
  '</div>';
  openLayer(h);
  handleImportFile._data = { exps: exps, incs: incs, cats: cats };
}

async function applyImport(mode) {
  var d = handleImportFile._data;
  if (!d) return;

  if (mode === 'replace') {
    await idbClear('expenses');
    await idbClear('income');
    await idbClear('cats');
    state.expenses = [];
    state.income = [];
    state.cats = [];
  }

  var haveExp = {}, haveInc = {};
  state.expenses.forEach(function (e) { haveExp[e.id] = 1; });
  state.income.forEach(function (i) { haveInc[i.id] = 1; });

  var newExps = d.exps.filter(function (e) { return !haveExp[e.id]; });
  var newIncs = d.incs.filter(function (i) { return !haveInc[i.id]; });

  await idbPutMany('expenses', newExps);
  await idbPutMany('income', newIncs);

  var newCats = [];
  d.cats.forEach(function (c) {
    if (!allCats().some(function (x) { return x.id === c.id; })) newCats.push(c);
  });
  await idbPutMany('cats', newCats);

  state.expenses = state.expenses.concat(newExps);
  state.income = state.income.concat(newIncs);
  state.cats = state.cats.concat(newCats);

  closeLayer();
  render();
  toast('اترجعت ' + newExps.length + ' مصروف و ' + newIncs.length + ' دخل');
}

async function clearAllData() {
  await idbClear('expenses');
  await idbClear('income');
  await idbClear('cats');
  state.expenses = [];
  state.income = [];
  state.cats = [];
  closeLayer();
  render();
  toast('اتمسح كل حاجة');
}

/* ------------------------------------------------------------------ *
 * events
 * ------------------------------------------------------------------ */

function rememberSheetInputs() {
  if (!sheet) return;
  var a = $('#x-amount'), n = $('#x-note');
  if (a) sheet._amount = a.value;
  if (n) sheet._note = n.value;
}

function bind() {
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');

    switch (act) {
      case 'nav':
        setView(el.getAttribute('data-view'));
        break;

      case 'month-prev':
        setMonth(addMonths(state.month, -1));
        break;
      case 'month-next':
        setMonth(addMonths(state.month, 1));
        break;
      case 'pick-month':
        setMonth(el.getAttribute('data-month'));
        setView('home');
        break;

      case 'add-expense':
        openExpenseSheet(null);
        break;
      case 'edit-expense':
        openExpenseSheet(el.getAttribute('data-id'));
        break;
      case 'add-income':
        openIncomeSheet(null);
        break;
      case 'edit-income':
        openIncomeSheet(el.getAttribute('data-id'));
        break;

      case 'filter-cat':
        state.filters.cat = el.getAttribute('data-cat');
        setView('list');
        break;

      case 'clear-filters':
        state.filters = { q: '', cat: 'all', from: '', to: '' };
        render();
        break;

      case 'pick-cat':
        if (sheet) {
          sheet.cat = el.getAttribute('data-cat');
          $$('#x-cats .catchip').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-cat') === sheet.cat);
          });
        }
        break;

      case 'date-quick':
        if (sheet) {
          sheet.date = el.getAttribute('data-date');
          var di = $('#x-date');
          if (di) di.value = sheet.date;
          var wrap = $('#x-dates');
          if (wrap) {
            $$('.dchip', wrap).forEach(function (b) {
              b.classList.toggle('on', b.getAttribute('data-date') === sheet.date);
            });
          }
        }
        break;

      case 'income-label':
        var li = $('#x-label');
        if (li) li.value = el.getAttribute('data-label');
        break;

      case 'save-expense':
        rememberSheetInputs();
        saveExpense();
        break;
      case 'save-income':
        saveIncome();
        break;
      case 'delete-expense':
        deleteExpense(el.getAttribute('data-id'));
        break;
      case 'delete-income':
        deleteIncome(el.getAttribute('data-id'));
        break;

      case 'new-cat':
        rememberSheetInputs();
        openCategoryModal();
        break;
      case 'cat-emoji':
        openCategoryModal._emoji = el.getAttribute('data-emoji');
        $$('#ncat-emojis .emojibtn').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-emoji') === openCategoryModal._emoji);
        });
        break;
      case 'cat-save':
        saveCategory();
        break;
      case 'del-cat':
        var cid = el.getAttribute('data-cat');
        var nm = catOf(cid).name;
        confirmBox('مسح القسم', 'هيتشال قسم «' + nm + '»، ومصاريفه هتتحول على «تاني».', 'امسح القسم', async function () {
          var moved = state.expenses.filter(function (e) { return e.cat === cid; });
          for (var i = 0; i < moved.length; i++) {
            moved[i].cat = 'other';
            await idbPut('expenses', moved[i]);
          }
          await idbDel('cats', cid);
          state.cats = state.cats.filter(function (c) { return c.id !== cid; });
          closeLayer();
          render();
          toast('اتمسح القسم');
        });
        break;

      case 'export':
        doExport();
        break;
      case 'import':
        var fi = $('#import-file');
        fi.value = '';
        fi.click();
        break;
      case 'import-merge':
        applyImport('merge');
        break;
      case 'import-replace':
        applyImport('replace');
        break;
      case 'clear-all':
        confirmBox('مسح كل البيانات', 'كل المصاريف والدخل هيتشالوا من الجهاز. مش هينفع نرجّعهم غير من نسخة احتياطية.', 'امسح كل حاجة', clearAllData);
        break;

      case 'confirm-yes':
        var fn = confirmBox._yes;
        if (typeof fn === 'function') fn();
        break;
      case 'confirm-extra':
        var fx = confirmBox._extra;
        if (typeof fx === 'function') fx();
        break;

      case 'sheet-close':
        if ($('#layers').children.length) {
          closeLayer();
        }
        break;
    }
  });

  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'f-q') { state.filters.q = t.value; updateListBody(); return; }
    if (t.id === 'x-date' && sheet) { sheet.date = t.value; return; }
    if (t.id === 'x-amount' || t.id === 'x-note') {
      var err = $('#x-err');
      if (err && t.id === 'x-amount') err.textContent = '';
    }
  });

  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'f-cat') { state.filters.cat = t.value; updateListBody(); return; }
    if (t.id === 'f-from') { state.filters.from = t.value; updateListBody(); return; }
    if (t.id === 'f-to') { state.filters.to = t.value; updateListBody(); return; }
    if (t.id === 'x-date' && sheet) {
      sheet.date = t.value;
      var wrap = $('#x-dates');
      if (wrap) $$('.dchip', wrap).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-date') === sheet.date); });
      return;
    }
    if (t.id === 'import-file') {
      var f = t.files && t.files[0];
      if (f) handleImportFile(f);
      return;
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && $('#layers').children.length) closeLayer();
    if (ev.key === 'Enter' && sheet) {
      var t = ev.target;
      if (t && t.id === 'x-amount') {
        ev.preventDefault();
        rememberSheetInputs();
        if (sheet.kind === 'income') saveIncome(); else saveExpense();
      }
    }
  });
}

/* ------------------------------------------------------------------ *
 * start
 * ------------------------------------------------------------------ */

function trackVisualViewport() {
  var vv = window.visualViewport;
  if (!vv) return;
  var apply = function () {
    document.documentElement.style.setProperty('--vvh', Math.round(vv.height) + 'px');
  };
  vv.addEventListener('resize', apply);
  vv.addEventListener('scroll', apply);
  apply();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  var go = function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline support needs https; app still works */ });
  };
  /* init() awaits IndexedDB first, so the load event may already have fired */
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go);
}

async function init() {
  state.month = thisMonth();
  try {
    db = await idbOpen();
    state.cats = await idbAll('cats');
    state.expenses = await idbAll('expenses');
    state.income = await idbAll('income');
  } catch (err) {
    var main = $('#main');
    main.innerHTML = '<section class="card"><h3>مشكلة في التخزين</h3>' +
      '<p>المتصفح ده مش بيسمح للتطبيق يحفظ على الجهاز. جرّب تفتحه من سفاري أو كروم بشكل عادي (مش من داخل تطبيق تاني).</p></section>';
    return;
  }
  bind();
  trackVisualViewport();
  setView('home');
  registerSW();
}

init();
