/* v410 — طباعة/واتساب الكشف يطبعوا الكشف نفسه مش قايمة العملاء + تبويبات متطابقة + تجميع الدفعات اليتيمة. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
/* v625: أوراق الطباعة (الكشف) بقت في hsx-print.js — الاختبار بيقرا الملفين. */
const HSX = fs.readFileSync(path.join(__dirname, '..', 'hsx7.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, '..', 'hsx-print.js'), 'utf8');

test('v410: الطباعة بتتحول لورقة الكشف لو درج الطرف مفتوح', () => {
  assert.match(HSX, /function statementPrintHtml\(pp\)/);
  assert.match(HSX, /__pp && __drawerOpen && \(__pp\.rows \|\| \[\]\)\.length\) return statementPrintHtml\(__pp\)/);
  assert.match(HSX, /root\.__hsxPartyPrint = \{/);
});

test('v410: ورقة الكشف فيها الأعمدة السبعة والرصيد النهائي', () => {
  /* v625: جسم الدالة بقى في hsx-print.js. */
  const PRINT = fs.readFileSync(path.join(__dirname, '..', 'hsx-print.js'), 'utf8');
  const i = PRINT.indexOf('function statementPrintHtml(pp)');
  const __end = PRINT.indexOf('\n  function ', i + 10);
  const body = PRINT.slice(i, __end > i ? __end : i + 6000);
  for (const h of ['التاريخ', 'النوع', 'رقم المستند', 'مدين', 'دائن', 'الرصيد قبل', 'الرصيد بعد', 'الرصيد النهائي']) {
    assert.ok(body.includes(h), 'ناقص: ' + h);
  }
});

test('v410: واتساب الكشف بيبعت الكشف', () => {
  assert.match(HSX, /كشف حساب ' \+ \(__pp\.label \|\| ''\) \+ ': ' \+ __pp\.name/);
});

test('v410: التبويبات بتحسب الافتتاحي والفرق بيتقال', () => {
  assert.match(HSX, /var __parts = invRows\.length \+ payRows\.length \+ retRows\.length \+ openRows\.length/);
  assert.match(HSX, /منهم ' \+ openRows\.length \+ ' رصيد افتتاحي/);
});

test('v410: الدفعات بلا فاتورة بتتجمع في سطر واحد', () => {
  assert.match(HSX, /دفعة بلا فاتورة في النسخة/);
  assert.match(HSX, /داخلة في الرصيد/);
});
