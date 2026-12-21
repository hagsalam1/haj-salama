/* zip-inspect.js — فك ضغط ملف .zip في المتصفح من غير أي مكتبة خارجية.
   بيقرا فهرس الـzip من الآخر (End of Central Directory) وبيستخرج أي ملف جواه
   عن طريق DecompressionStream('deflate-raw'). الهدف: المستخدم بيرفع النسخة
   المضغوطة زي ما نزلت من الواتس/الدرايف، والمنصة تفكها لوحدها. */
(function (root) {
  'use strict';

  var SIG_EOCD = 0x06054b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;

  async function bytes(blob, from, to) {
    return new Uint8Array(await blob.slice(from, to).arrayBuffer());
  }

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000; }

  async function findEocd(blob) {
    var tail = Math.min(blob.size, 66000);
    var b = await bytes(blob, blob.size - tail, blob.size);
    for (var i = b.length - 22; i >= 0; i--) {
      if (u32(b, i) === SIG_EOCD) return { at: blob.size - tail + i, buf: b, off: i };
    }
    return null;
  }

  /* قائمة الملفات جوه الـzip: الاسم، الحجم، طريقة الضغط، ومكان البيانات. */
  async function entries(blob) {
    var e = await findEocd(blob);
    if (!e) throw new Error('الملف مضغوط بس فهرسه مش مقروء (ممكن يكون مقسّم أو تالف).');
    var count = u16(e.buf, e.off + 10);
    var cdSize = u32(e.buf, e.off + 12);
    var cdOff = u32(e.buf, e.off + 16);
    if (!cdSize || cdOff + cdSize > blob.size) throw new Error('فهرس الملف المضغوط مش سليم.');
    var cd = await bytes(blob, cdOff, cdOff + cdSize);
    var out = [], p = 0;
    for (var i = 0; i < count && p + 46 <= cd.length; i++) {
      if (u32(cd, p) !== SIG_CEN) break;
      var method = u16(cd, p + 10);
      var csize = u32(cd, p + 20), usize = u32(cd, p + 24);
      var nlen = u16(cd, p + 28), elen = u16(cd, p + 30), clen = u16(cd, p + 32);
      var locOff = u32(cd, p + 42);
      var nameBytes = cd.subarray(p + 46, p + 46 + nlen);
      var name = '';
      try { name = new TextDecoder('utf-8').decode(nameBytes); } catch (err) { name = ''; }
      out.push({ name: name, method: method, compressedSize: csize, size: usize, localOffset: locOff });
      p += 46 + nlen + elen + clen;
    }
    return out;
  }

  /* استخراج ملف واحد كـBlob. */
  async function extract(blob, entry) {
    var head = await bytes(blob, entry.localOffset, entry.localOffset + 30);
    if (u32(head, 0) !== SIG_LOC) throw new Error('بيانات الملف جوه الضغط مش سليمة.');
    var nlen = u16(head, 26), elen = u16(head, 28);
    var start = entry.localOffset + 30 + nlen + elen;
    var data = blob.slice(start, start + entry.compressedSize);
    if (entry.method === 0) return data;               /* مخزّن من غير ضغط */
    if (entry.method !== 8) throw new Error('نوع الضغط ده مش مدعوم (' + entry.method + ').');
    if (typeof DecompressionStream !== 'function') throw new Error('المتصفح ده مش بيفك ضغط الملفات. جرّب تحديث كروم أو فك الضغط بنفسك.');
    var stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).blob();
  }

  /* أول 4 بايتات: TAPE = نسخة SQL Server، PK = ملف مضغوط، وإلا مش معروف. */
  async function sniff(blob) {
    var b = await bytes(blob, 0, Math.min(blob.size, 16));
    var s = '';
    for (var i = 0; i < Math.min(b.length, 8); i++) s += String.fromCharCode(b[i]);
    if (s.indexOf('TAPE') === 0) return 'bak';
    if (b[0] === 0x50 && b[1] === 0x4b) return 'zip';
    if (s.indexOf('MSCF') === 0) return 'cab';
    if (b[0] === 0x1f && b[1] === 0x8b) return 'gzip';
    if (b[0] === 0x37 && b[1] === 0x7a) return '7z';
    if (s.indexOf('Rar!') === 0) return 'rar';
    return 'unknown';
  }

  /* بياخد أي ملف ويرجّع نسخة .bak جاهزة للقراءة:
     - .bak (أو أي ملف أول بايتاته TAPE) => زي ما هو
     - .zip => بيدور على ملف جواه أول بايتاته TAPE ويستخرجه
     - غير كده => خطأ بالعربي يقول السبب بالظبط */
  async function resolve(file) {
    if (!file || !file.size) throw new Error('مفيش ملف مرفوع.');
    var kind = await sniff(file);
    if (kind === 'bak') return { file: file, kind: 'bak', note: '' };
    if (kind === 'zip') {
      var list = await entries(file);
      var files = list.filter(function (e) { return e.size > 0 && e.name.charAt(e.name.length - 1) !== '/'; });
      if (!files.length) throw new Error('الملف المضغوط فاضي جواه مفيش أي ملف.');
      /* الأولوية: امتداد .bak، وبعده أي ملف أول بايتاته TAPE. */
      var ordered = files.filter(function (e) { return /\.bak$/i.test(e.name); })
        .concat(files.filter(function (e) { return !/\.bak$/i.test(e.name); }));
      var tried = [];
      for (var i = 0; i < ordered.length; i++) {
        var e = ordered[i];
        var inner;
        try { inner = await extract(file, e); } catch (err) { tried.push(e.name + ': ' + err.message); continue; }
        var innerKind = await sniff(inner);
        if (innerKind === 'bak') {
          var named = inner;
          try { named = new File([inner], e.name.split('/').pop() || 'backup.bak', { type: 'application/octet-stream' }); } catch (err) { named = inner; }
          return { file: named, kind: 'zip', note: 'اتفك ضغط «' + e.name + '» من الملف المضغوط (' + mb(e.size) + ').', entry: e.name };
        }
        tried.push(e.name + ': مش نسخة SQL Server');
      }
      throw new Error('الملف المضغوط مفتوح، لكن اللي جواه مش نسخة .bak. الملفات اللي جواه: ' + files.slice(0, 6).map(function (f) { return f.name; }).join('، ') + '.');
    }
    if (kind === 'rar' || kind === '7z' || kind === 'cab' || kind === 'gzip') {
      throw new Error('الملف مضغوط بصيغة ' + kind + ' ومش .zip — افتحه على الجهاز وفك الضغط، وبعدها ارفع ملف .bak اللي جواه.');
    }
    throw new Error('الملف اللي اخترته مش نسخة SQL Server (.bak) ولا ملف .zip جواه نسخة. ارفع ملف النسخة اللي اسمه بينتهي بـ.bak أو الملف المضغوط اللي جواه.');
  }

  function mb(n) { return (Math.round(n / 1024 / 1024 * 10) / 10) + ' ميجا'; }

  root.HSBI_ZIP = { entries: entries, extract: extract, sniff: sniff, resolve: resolve, mb: mb };
})(typeof window !== 'undefined' ? window : globalThis);
