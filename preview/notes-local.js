/* notes-local.js — ملاحظات حساب العميل، محفوظة على جهاز المستخدم بس.
   مفيش أي إرسال لسيرفر أو قاعدة بيانات، ومش بتلمس أي رقم في الحساب. */
(function (root) {
  'use strict';
  var KEY = 'hsbi-local-notes-v1';
  var MAX = 2000;

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; }
    catch (e) { return false; }
  }
  function author() {
    if (root.HSBI_OWNER_NAME) return String(root.HSBI_OWNER_NAME);
    if (document.body && document.body.dataset && document.body.dataset.mode === 'owner') return 'المالك';
    var m = document.body && document.body.dataset && document.body.dataset.role;
    return m === 'manager' ? 'المدير' : 'مستخدم الجهاز';
  }
  function fmt(ts) {
    try {
      return new Date(ts).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) { return ''; }
  }
  var api = {
    all: function () { return read(); },
    forCustomer: function (code) {
      return read().filter(function (n) { return String(n.code) === String(code); });
    },
    add: function (code, name, text) {
      var body = String(text == null ? '' : text).trim();
      if (!body) return { ok: false, reason: 'اكتب الملاحظة الأول.' };
      var list = read();
      var note = { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), code: String(code), name: String(name || ''), text: body, by: author(), at: Date.now() };
      list.unshift(note);
      if (!write(list)) return { ok: false, reason: 'مساحة الجهاز مش كافية لحفظ الملاحظة.' };
      return { ok: true, note: note };
    },
    remove: function (id) {
      var list = read().filter(function (n) { return n.id !== id; });
      return write(list);
    },
    count: function () { return read().length; },
    fmt: fmt,
    where: 'على الجهاز فقط'
  };
  root.HSBI_LOCAL_NOTES = api;
})(window);
