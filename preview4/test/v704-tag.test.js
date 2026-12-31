/* v704: ضمانة الهوية — التاج = sha256(hsx7.min.js بعد شيل سطر الهوية) أول 10 حروف،
   ولازم يطابق: سطر الهوية جوه الملف · ميتا index.html · BUILD_TAG في sw.js · روابط b=. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const min = fs.readFileSync(path.join(root, 'hsx7.min.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('v704: التاج مشتق من الملف ومتطابق في كل مكان', () => {
  const stripped = min.replace(/^window\.__HSX_SELF="[^"]*";\n/, '');
  const tag = crypto.createHash('sha256').update(Buffer.from(stripped, 'utf8')).digest('hex').slice(0, 10);
  const self = (min.match(/^window\.__HSX_SELF="([0-9a-f]+)";/) || [])[1] || '';
  const meta = (html.match(/<meta name="hsx-build" content="([0-9a-f]*)"/) || [])[1] || '';
  const swTag = (sw.match(/const BUILD_TAG = '([0-9a-f]*)'/) || [])[1] || '';
  const bTag = (html.match(/\?v=\d+&b=([0-9a-f]{10})/) || [])[1] || '';
  assert.ok(tag, 'مش قادر أحسب التاج');
  assert.equal(self, tag, 'سطر الهوية في الكود مش مطابق للتاج');
  assert.equal(meta, tag, 'ميتا index.html مش مطابقة');
  assert.equal(swTag, tag, 'BUILD_TAG في sw.js مش مطابق');
  assert.equal(bTag, tag, 'روابط b= مش مطابقة');
});

test('v704: الحارس بيقارن هوية الكود اللي اشتغل بتاج الصفحة', () => {
  assert.ok(html.indexOf('hsx-build-guard') > 0, 'مفيش حارس في index.html');
  assert.ok(html.indexOf('window.__HSX_SELF') > 0, 'الحارس مش بيقرا هوية الكود');
  assert.ok(html.indexOf("u.searchParams.set('r'") > 0, 'الـreload مش ببارامتر جديد');
  assert.ok(min.indexOf('window.__HSX_SELF="') === 0, 'الكود مش بيعلن هويته في أول سطر');
});
