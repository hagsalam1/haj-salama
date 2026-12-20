/* التصدير: CSV بترميز UTF-8 مع BOM، عشان إكسل يفتح العربي صح.
   الأرقام بتتكتب لاتينية زي ما هي في الجداول، والفواصل والعلامات بتتهرّب صح. */
(function () {
  var BOM = "\uFEFF";

  function cell(v) {
    if (v === null || v === undefined) return "";
    var s = String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function textCell(v) {
    if(typeof v === 'string' && /^[\s\uFEFF]*[=+@-]/.test(v)) return cell("'"+v);
    if(typeof v === 'string' && /^[\t\r\n]/.test(v)) return cell("'"+v);
    return cell(v);
  }

  /* cols = [{key, label, type}] — النص اللي في الهيدر عربي، والقيم من الصفوف */
  function csv(rows, cols) {
    cols = cols || [];
    var head = cols.map(function (c) { return cell(c.label); }).join(",");
    var body = (rows || []).map(function (r) {
      return cols.map(function (c) {
        var v = typeof c.get === "function" ? c.get(r) : r[c.key];
        if (c.type === "money" || c.type === "number") {
          if (v === null || v === undefined || v === "") return "";
          var n = Number(v);
          if (!isFinite(n)) return textCell(v);
          return c.type === "money" ? n.toFixed(2) : String(n);
        }
        return textCell(v);
      }).join(",");
    }).join("\r\n");
    return BOM + head + "\r\n" + body + (body ? "\r\n" : "");
  }

  function download(name, text) {
    var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  window.HSBI_EXPORT = { BOM: BOM, csv: csv, download: download, cell: cell };
})();
