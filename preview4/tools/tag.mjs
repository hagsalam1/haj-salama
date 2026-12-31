/* v704: يحسب BUILD_TAG بنفس طريقة البناء بالحرف: sha256 لـhsx7.min.js بعد شيل سطر
   الهوية (window.__HSX_SELF="…") من أوله، أول 10 حروف. */
import fs from 'node:fs';
import crypto from 'node:crypto';

export function computeTag(file = 'hsx7.min.js') {
  const txt = fs.readFileSync(file, 'utf8');
  const stripped = txt.replace(/^window\.__HSX_SELF="[^"]*";\n/, '');
  return crypto.createHash('sha256').update(Buffer.from(stripped, 'utf8')).digest('hex').slice(0, 10);
}
if (import.meta.url === 'file://' + process.argv[1]) {
  console.log(computeTag(process.argv[2] || 'hsx7.min.js'));
}
