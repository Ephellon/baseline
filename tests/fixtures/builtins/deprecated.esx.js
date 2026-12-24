// The deprecated features that stay (CONTRACT.md §8.1): JScript's own
// built-ins, repaired where they differ from the spec, and the Annex B syntax
// baseline reads in sloppy Scripts.

// HTML-like comments (§B.1.1).
let comments = 1; <!-- the rest of this line is a comment
--> and so is this one
log('comments', comments);

// String: the HTML methods (§B.2.2.2-14), substr, trimLeft and trimRight.
const tags = ['anchor', 'big', 'blink', 'bold', 'fixed', 'fontcolor', 'fontsize', 'italics', 'link', 'small', 'strike', 'sub', 'sup'];

log('html', tags.map((name) => 'x'[name]('a"b')).join(' '));
log('html lengths', tags.map((name) => String.prototype[name].length).join(''), String.prototype.anchor.call(5, 1));
log('substr', 'abcdef'.substr(-3, 2), 'abcdef'.substr(1), 'abc'.substr(-5, 2));
log('trims', '[' + ' a '.trimLeft() + '|' + ' a '.trimRight() + ']', String.prototype.trimLeft === String.prototype.trimStart, String.prototype.trimRight.name);

// Date: getYear and setYear (§B.2.3.1-2), toGMTString (§B.2.3.3).
const year = new Date(2000, 0, 1)
    , unset = new Date(NaN);

log('getYear', new Date(1999, 5, 1).getYear(), new Date(2009, 5, 1).getYear(), new Date(1850, 5, 1).getYear(), new Date(NaN).getYear());
log('setYear', year.setYear(99) === year.getTime(), year.getFullYear(), (year.setYear(2001), year.getFullYear()), (year.setYear(7.9), year.getFullYear()), (year.setYear('x'), year.getTime()));
unset.setYear(5);
log('setYear unset', unset.getFullYear(), unset.getMonth(), unset.getDate(), unset.getHours());
log('toGMTString', Date.prototype.toGMTString === Date.prototype.toUTCString, Date.prototype.toGMTString.name, new Date(0).toGMTString(), new Date(Date.UTC(2024, 1, 29, 9, 5, 3)).toUTCString(), new Date(NaN).toUTCString());

// escape and unescape (§B.2.1).
const wide = String.fromCharCode(0xE9, 0x4E2D);

log('escape', escape('a b@*_+-./~!' + wide), unescape('%41%u4E2D%zz%4%'), unescape(escape(wide)) === wide);

// RegExp: the legacy statics, and compile (§B.2.4.1).
/(b)(c)/.exec('abcd');
log('statics', RegExp.$1, RegExp.$2, RegExp.lastMatch, RegExp.lastParen, RegExp.leftContext, RegExp.rightContext, RegExp.input);

const engine   = /(?<n>a)/
    , native   = /a/
    , upgraded = /a/
    , copied   = /q/i;

engine.compile('b', 'g');
native.compile('b', 'g');
upgraded.compile('(?<=x)b');
log('compile', String(engine), engine.global, engine.test('abc'), engine.lastIndex, String(native), native.lastIndex, String(upgraded), upgraded.test('xb'), upgraded.test('b'));
log('compile from', String(copied.compile(engine)), copied.compile(/z/m) === copied, String(copied));

try {
    copied.compile(/z/, 'g');
    log('no throw');
} catch(error) {
    log('compile flags', error instanceof TypeError);
}

// Functions: arguments.callee in sloppy code, a TypeError in strict code.
function sloppy() { return arguments.callee === sloppy; }
function strict() { 'use strict'; try { return arguments.callee; } catch(error) { return error instanceof TypeError; } }

log('callee', sloppy(), strict());

// Legacy syntax: octal literals and escapes (§12.9.3–4), and from Annex B a
// labelled function declaration (§B.3.1), a for-in initializer (§B.3.5), and
// a var that repeats a catch parameter (§B.3.4).
log('octal', 010, 019, '\101\7'.length, /\101/.test('A'));

label: function labelled() { return 'labelled'; }

log('labelled', labelled());

let seen = '';

for(var key = 'init' in { a: 1 })
    seen += key;

log('for-in', seen, key);

try {
    throw 'thrown';
} catch(caught) {
    var caught = 'reassigned';

    log('catch', caught);
}

log('after catch', typeof caught);
