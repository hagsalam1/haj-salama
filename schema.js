/* مخطط النسخة (Zod) — يتحقق من شكل الداتا المولّدة قبل ما أي شاشة تلمسها.
   القاعدة: أي جدول مش معروف = passthrough (بيعدّي)، والجداول المعروفة كلها optional.
   عشان لو المستخدم شغّل الخزنة وظهرت جداول جديدة، الأرقام الحالية ما تتغيّرش. */
let z;
/* v265: zod من node_modules، ولو مش مثبّت نستخدم النسخة اللي في vendor
   (مفيش نسخة مكتبة في جذر المشروع — المكتبات كلها تحت vendor/). */
try { ({ z } = require('zod')); }
catch (e) {
  let umd = null;
  for (const p of ['./vendor/zod.umd.js', './zod.umd.js']) {
    try { umd = require(p); break; } catch (e2) { umd = null; }
  }
  if (!umd) throw new Error('zod مش موجود: ثبّت الحزم (npm install) أو تأكد من vendor/zod.umd.js');
  z = umd.z || umd;
}

const Money = z.number().finite().nullable().optional();

const Invoice = z.object({
  kind: z.string().optional(),
  number: z.union([z.string(), z.number()]).optional(),
  date: z.string().optional(),
  customer_code: z.union([z.string(), z.number()]).nullable().optional(),
  supplier_code: z.union([z.string(), z.number()]).nullable().optional(),
  total: Money,
  debtor: Money,
  creditor: Money,
  statement: z.string().optional(),
  notes: z.string().optional(),
  lines: z.array(z.object({ item_code: z.union([z.string(), z.number()]).optional() }).passthrough()).optional()
}).passthrough();

const Customer = z.object({
  code: z.union([z.string(), z.number()]),
  name: z.string().optional(),
  balance: Money,
  balance_current: Money
}).passthrough();

const Payment = z.object({
  amount: Money,
  date: z.string().optional(),
  customer_code: z.union([z.string(), z.number()]).nullable().optional(),
  source: z.string().optional()
}).passthrough();

/* الجداول المعروفة. أي مفتاح تاني في النسخة بيعدّي من غير ما يتحقق منه. */
const BackupSchema = z.object({
  meta: z.object({ source: z.string().optional() }).passthrough().optional(),
  customers: z.array(Customer).optional(),
  openings: z.array(z.object({ customer_code: z.union([z.string(), z.number()]).optional(), amount: Money }).passthrough()).optional(),
  invoices: z.array(Invoice).optional(),
  payments: z.array(Payment).optional(),
  suppliers: z.array(z.object({ code: z.union([z.string(), z.number()]).optional() }).passthrough()).optional(),
  items: z.array(z.object({ code: z.union([z.string(), z.number()]).optional() }).passthrough()).optional(),
  /* جداول الخزنة/الورديات/التحويلات: اختيارية، ومش بتأثر على أي رقم. */
  cashbox: z.any().optional(),
  shifts: z.any().optional(),
  transfers: z.any().optional(),
  ext: z.any().optional()
}).passthrough();

/* أسماء وأحجام الجداول = بصمة الشكل. بتتخزن مع النسخة، ولو اتغيّرت بنبّه. */
function tablesFound(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach(function (k) {
    const v = raw[k];
    out[k] = Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : 0);
  });
  return out;
}

function schemaFingerprint(raw) {
  const t = tablesFound(raw);
  const s = Object.keys(t).sort().map(function (k) { return k + ':' + t[k]; }).join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
}

module.exports = { BackupSchema, tablesFound, schemaFingerprint };
