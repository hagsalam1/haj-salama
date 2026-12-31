/* v408 — كشف الحساب: دمج الدفعة في فاتورتها، ترتيب اليوم، ومسمّى «مدفوع منها». */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');
const ROOT = path.join(__dirname, '..');
/* v625: أوراق الطباعة/الكشف في hsx-print.js — بنقرا الملفين. */
const HSX = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

test('v408: دمج الدفعة في الفاتورة موجود في partyMoves وفي كشف الطرف', () => {
  assert.match(HSX, /__byNum\[String\(m\.number\)\]/, 'partyMoves: مفيش دمج');
  assert.match(HSX, /__invByNum\[String\(r\.number\)\]/, 'كشف الطرف: مفيش دمج');
});

test('v408: ترتيب اليوم فاتورة قبل دفعة', () => {
  assert.match(HSX, /__RANK = \{ opening: 0, invoice: 1, return: 2, payment: 3 \}/);
  assert.match(HSX, /__ord = \{ opening: 0, invoice: 1, return: 2, payment: 3 \}/);
});

test('v408: مسمّى «مدفوع من الفاتورة» مش «مدفوعات اليوم» على سطر الفاتورة', () => {
  assert.match(HSX, /m\.type === 'invoice' \? \('مدفوع من الفاتورة: '/);
});

test('v408: الدفعة اللي فاتورتها مش في الكشف بتفضل بس بنص بيقول رقمها', () => {
  assert.match(HSX, /دفعة على الفاتورة ' \+ r\.number/);
});
