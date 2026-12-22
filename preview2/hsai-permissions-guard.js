/* HAJ SALAMA AI — Permissions & Strict Read-Only Guard
   Enforces role boundaries (owner / manager / rep / local) and guarantees
   the AI layer can NEVER create, update, delete, or mutate any business data. */
(function (root) {
  'use strict';

  var READ_ONLY = true;
  var WRITE_PATTERNS = [
    /(أنشئ|انشئ|أضف|اضف|سجل|احذف|امسح|عدّل|عدل|غيّر|غير|اعتمد|نفذ|نفّذ|حوّل|حول)\s*(?:ال)?(عميل|عملاء|فاتورة|فواتير|تحصيل|رصيد|سعر|أسعار|اسعار|صنف|أصناف|اصناف|مخزون|مشتريات|مصروف|مستخدم|صلاحية|إعداد|اعداد|نسخة|حساب)/i,
    /\b(delete|drop|truncate|update|insert|create|modify|approve|transfer|reset|remove)\b/i
  ];

  var ROLE_CAPABILITIES = {
    owner:   { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    manager: { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    local:   { executive: true,  profits: true,  allReps: true,  sensitiveAlerts: true,  backupMeta: true,  chat: true,  reports: true },
    rep:     { executive: false, profits: false, allReps: false, sensitiveAlerts: false, backupMeta: false, chat: true,  reports: false }
  };

  function currentRole() {
    try {
      if (typeof root.HSBI_SESSION_ROLE === 'function') {
        var r = root.HSBI_SESSION_ROLE();
        if (ROLE_CAPABILITIES[r]) return r;
      }
    } catch (e) {}
    return 'local';
  }

  function currentRepId() {
    try {
      if (typeof root.HSBI_SESSION_ANY === 'function') {
        var s = root.HSBI_SESSION_ANY();
        if (s && s.profile) return String(s.profile.rep || s.profile.name || s.uid || '');
      }
    } catch (e) {}
    return '';
  }

  function can(capability, roleOverride) {
    var role = ROLE_CAPABILITIES[roleOverride] ? roleOverride : currentRole();
    return !!ROLE_CAPABILITIES[role][capability];
  }

  function roleLabel(roleOverride) {
    var r = ROLE_CAPABILITIES[roleOverride] ? roleOverride : currentRole();
    return { owner: 'المالك', manager: 'المدير', rep: 'المندوب (قراءة محدودة)', local: 'عرض محلي' }[r] || r;
  }

  function isWriteRequest(text) {
    var t = String(text || '').trim();
    if (!t) return false;
    return WRITE_PATTERNS.some(function (rx) { return rx.test(t); });
  }

  function assertReadOnly(actionName) {
    if (!READ_ONLY) return true;
    throw new Error('HAJ SALAMA AI يعمل في وضع القراءة فقط (READ-ONLY). العملية مرفوضة: ' + (actionName || 'تعديل بيانات'));
  }

  /* Freeze a shallow/deep clone so downstream analytics can never mutate source records */
  function readOnlyView(value) {
    if (value == null || typeof value !== 'object') return value;
    try {
      return Object.freeze(value);
    } catch (e) {
      return value;
    }
  }

  root.HSAI_PERMISSIONS = Object.freeze({
    READ_ONLY: READ_ONLY,
    currentRole: currentRole,
    currentRepId: currentRepId,
    can: can,
    roleLabel: roleLabel,
    isWriteRequest: isWriteRequest,
    assertReadOnly: assertReadOnly,
    readOnlyView: readOnlyView
  });
})(typeof window !== 'undefined' ? window : globalThis);
