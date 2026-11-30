#!/usr/bin/env node
// Unit checks for the shared free-tool engine (assets/tools.js). Run: node scripts/test-tools.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const sandbox = { window: {}, document: {}, navigator: {}, Intl, Array, URL: {}, Blob: function () {}, setTimeout };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'tools.js'), 'utf8'), sandbox);
const TL = sandbox.window.TL;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

eq(TL.fill('Hi {a}{?b} and {b}{/b}{!b}!{/b}', { a: 'X', b: '' }), 'Hi X!');
eq(TL.fill('Hi {a}{?b} and {b}{/b}', { a: 'X', b: 'Y' }), 'Hi X and Y');
eq(TL.num('$1,200.50', 0, 1e9).value, 1200.5);
eq(TL.num('', 0, 10).value, null);
eq(TL.num('9'.repeat(40), 0, 1e9).value, 1e9); eq(TL.num('9'.repeat(40), 0, 1e9).capped, true);
eq(TL.num('-5', 0, 10).value, 0);
eq(TL.sms('').segments, 0);
eq(TL.sms('a'.repeat(160)).segments, 1);
eq(TL.sms('a'.repeat(161)).segments, 2);
eq(TL.sms('a'.repeat(306)).segments, 2);
eq(TL.sms('a'.repeat(307)).segments, 3);
eq(TL.sms('café ok').encoding, 'GSM-7');
eq(TL.sms('\u{1F600}'.repeat(35)).segments, 1, '35 emoji = 70 UTF-16 units');
eq(TL.sms('“curly”').encoding, 'UCS-2');
eq(TL.sms('b'.repeat(70) + '“').segments, 2);
eq(TL.csv([['a', 'b,c', 'say "hi"'], ['=SUM(A1)', -5, '-5']]), 'a,"b,c","say ""hi"""\r\n\'=SUM(A1),-5,-5\r\n');
eq(TL.esc('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
eq(TL.words('  one two  three '), 3);
eq(TL.seconds('word '.repeat(50)), 20);
const ics = TL.ics([{ date: '2026-12-03', title: 'A, B; C', desc: 'line1\nline2' }]);
ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('DTSTART:20261203T090000') && ics.includes('SUMMARY:A\\, B\\; C') && ics.endsWith('END:VCALENDAR\r\n'));
// markup / margin identities used by the markup-vs-margin page
const marginFromMarkup = (m) => m / (100 + m) * 100, markupFromMargin = (g) => g / (100 - g) * 100;
ok(Math.abs(marginFromMarkup(10) - 9.0909) < 0.001); ok(Math.abs(markupFromMargin(20) - 25) < 1e-9);
eq(Math.round(114000 / 1200 * 100) / 100, 95); eq(Math.round(95 / 0.7 * 100) / 100, 135.71);
console.log('test-tools: OK. ' + n + ' checks.');
