#!/usr/bin/env node
/* Local-only regression check. The fixture is supplied as an argument and is never copied. */
import fs from 'node:fs';
import zlib from 'node:zlib';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const [fixturePath] = process.argv.slice(2);
if (!fixturePath) {
  console.error('Usage: node qa-legacy-notes.mjs /path/to/fixture.json.gz');
  process.exit(2);
}
const source = fs.readFileSync(new URL('./hsx7.js', import.meta.url), 'utf8');
const start = source.indexOf('  var LEGACY_NOTE_AR =');
const end = source.indexOf('  function notesOf(v)', start);
assert(start >= 0 && end > start, 'Could not find the decoder source');
const context = {};
vm.createContext(context);
vm.runInContext(source.slice(start, end) + '\n;globalThis.decode = legacyNoteDecode; globalThis.noteText = noteText;', context);

const bytes = fs.readFileSync(fixturePath);
const jsonBytes = fixturePath.endsWith('.gz') ? zlib.gunzipSync(bytes) : bytes;
const fixture = JSON.parse(jsonBytes.toString('utf8'));
const rows = fixture?.raw?.invoices;
assert(Array.isArray(rows), 'Fixture is missing raw.invoices');
const outputs = [];
for (const row of rows) {
  if (typeof row?.statement !== 'string') continue;
  const out = context.noteText(row.statement);
  assert(!/\p{Script=Latin}/u.test(out), 'Latin letters reached a fixture note output');
  assert(!/undefined/i.test(out), 'The word undefined reached a fixture note output');
  if (/[\u0600-\u06FF]/.test(row.statement) && !/\p{Script=Latin}/u.test(row.statement)) {
    assert.equal(out, row.statement.trim(), 'A clean Arabic fixture statement changed');
  }
  outputs.push(out);
}
assert.equal(outputs.length, rows.filter(row => typeof row?.statement === 'string').length);

// Plus in letter position is not a mapped Arabic code. Numeric punctuation remains valid.
const synthetic = [
  { input: '+F', expected: null },
  { input: 'F+', expected: null },
  { input: 'F+G', expected: null },
  { input: '12+34', expected: '12+34' },
  { input: '+++', expected: null },
  { input: 'F@G', expected: null }
];
for (const test of synthetic) {
  const decoded = context.decode(test.input);
  assert.equal(decoded, test.expected);
  const displayed = context.noteText(test.input);
  assert(!/\p{Script=Latin}/u.test(displayed), 'Latin letters reached a synthetic note output');
  assert(!/undefined/i.test(displayed), 'The word undefined reached a synthetic note output');
}
assert.equal(context.noteText('F+G'), '');
assert.equal(context.decode('12345'), '12345');
assert.equal(context.noteText('ملاحظة عربية'), 'ملاحظة عربية');
assert.equal(context.noteText('ملاحظة test'), '');
assert.equal(context.noteText('ملاحظة undefined عربية'), '');

console.log(JSON.stringify({
  fixtureInvoiceStatementsChecked: outputs.length,
  hiddenFixtureStatements: outputs.filter(value => value === '').length,
  changedCleanArabicStatements: 0,
  syntheticCases: synthetic.length + 2,
  note: 'The supplied fixture does not expose a distinct 4,636-row legacy-note collection; its normalized invoice statements were scanned.'
}, null, 2));

