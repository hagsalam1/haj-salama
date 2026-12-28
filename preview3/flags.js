/* v377 — flags.js: تشغيل الميزات الجديدة واحدة واحدة.
   ?ff=db,unified,screens,search,worker  ·  وزيادة أي اسم في on بعد ما يتأكد. */
(function (root) {
  var on = ['mov', 'fbnet', 'baktime'];           /* أسماء اتأكدت — تتضاف هنا بعد الاختبار */
  var fromUrl = [];
  try {
    var q = new URLSearchParams(root.location && root.location.search || '');
    fromUrl = String(q.get('ff') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  } catch (e) { }
  function flag(name) { return fromUrl.indexOf(name) >= 0 || on.indexOf(name) >= 0; }
  root.HSX_FLAGS = { flag: flag, list: function () { return { on: on.slice(), url: fromUrl.slice() }; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
