// Regular expressions (§22.2): what JScript's engine lacks or gets wrong runs
// on the runtime's matcher, the rest natively; both must give the spec's results.

const show = (match) => match === null ? 'null' : match.map((part) => part === undefined ? 'U' : part).join(',') + '@' + match.index;

// D12: a group that did not take part is undefined, and each repetition
// clears the groups inside it.
log(show(/(a)|(b)/.exec('b')), show(/(?:(a)|b)+/.exec('ab')), show(/(a)?b/.exec('b')), show(/(?:(x)|y)*z/.exec('xyz')));
log(show(/(z)((a+)?(b+)?(c))*/.exec('zaacbbbcac')));
log('b'.replace(/(a)|b/, (m, p1) => typeof p1), 'b'.replace(/(a)|b/, '[$1]'));
log(show(/(?!(a))\w/.exec('b')), show(/(a)(?=(b))/.exec('ab')));

// Plain patterns stay native and still behave.
log(show(/(\d+)-(\d+)/.exec('tel 12-34')), 'a1b2'.replace(/\d/g, '#'), 'A-B-C'.split(/-/).join('|'), 'xyz'.search(/z/));

// Named groups, \k, duplicates in different alternatives (ES2025).
const date = /(?<year>\d{4})-(?<month>\d{2})|(?<month>\d{2})\/(?<year>\d{4})/;
log(date.exec('2026-12').groups.year, date.exec('12/2026').groups.year, date.exec('12/2026').groups.month);
log(/(?<q>['"]).*?\k<q>/.exec(`say "hi" 'x'`)[0], Object.keys(/(?<a>.)(?<b>.)/.exec('xy').groups).join());
log('2026-12'.replace(date, '$<month>/$<year>'), '2026-12'.replace(date, '$<nope>|$<month'), 'ab'.replace(/(?<n>a)/, (...args) => typeof args[args.length - 1]));

// Lookbehind, with captures and backreferences read backward.
log(show(/(?<=(\d)(\d))x/.exec('12x')), show(/(?<=\1(a))b/.exec('aab')), show(/(?<!a)b/.exec('abcb')));
log('$10 €20 $30'.match(/(?<=\$)\d+/g).join(), show(/(?<=^|,)\w+/.exec(',word')));

// Flags: s, y, d, u, v; i with u; m.
log(/^.$/s.test('\n'), /^.$/.test('\n'), /a.b/s.exec('a\rb')[0].length);
const sticky = /\d/y;
log(sticky.exec('1a2') !== null, sticky.lastIndex, sticky.exec('1a2'), sticky.lastIndex);
const indexed = /(?<word>b+)(c)?/d.exec('abbd');
log(indexed.indices[0].join(), indexed.indices[1].join(), indexed.indices[2], indexed.indices.groups.word.join());
log(/^.$/u.test('\u{1F600}'), /^..$/.test('\u{1F600}'), /\u{1F600}/u.exec('x\u{1F600}').index, /[\u{1F600}-\u{1F64F}]/u.test('\u{1F610}'));
log(/K/iu.test('k'), /K/i.test('k'), /ſ/iu.test('S'), /[a-z]/iu.test('K'), /\w/iu.test('ſ'), /\w/i.test('ſ'));
log('a\nb\nc'.match(/^\w$/gm).join(), /b$/m.test('b\nc'), /b$/.test('b\nc'));

// Case-insensitive letters outside ASCII, by the Unicode tables: final sigma,
// letters JScript's own case mapping lacks or pairs otherwise, astral letters,
// a backreference, a negated class, and a wide range tried through a class.
const kelvin = String.fromCharCode(0x212A), dialytika = String.fromCharCode(0x1FD3), wideRange = new RegExp('[' + String.fromCharCode(0x2000) + '-' + String.fromCharCode(0x6000) + ']', 'iu');
log(/σ/i.test('ς'), /Σ/i.test('ς'), /ς/iu.test('Σ'), /ș/i.test('Ș'), /µ/i.test('Μ'), /ɘ/i.test('Ǝ'), /ა/i.test('Ⴀ'), /ა/i.test('Ა'));
log(/(.)\1/i.test('σς'), /[^σ]/i.test('ς'), /[α-ω]+/i.exec('ΣΑΣ ας')[0], 'ΣΑΣ ας'.replace(/σ/gi, '_'), /\u{10400}/iu.test('\u{10428}'), /(.)\1/iu.test('\u{10400}\u{10428}'));
log(wideRange.test('k'), wideRange.test(kelvin), new RegExp(kelvin, 'i').test('k'), new RegExp(kelvin, 'iu').test('k'), new RegExp(dialytika, 'iu').test('ΐ'), new RegExp(dialytika, 'i').test('ΐ'), /ẞ/iu.test('ß'), /ẞ/i.test('ß'));

// v-flag classes: nesting, intersection, subtraction.
log(/[[a-z]--[aeiou]]/v.test('b'), /[[a-z]--[aeiou]]/v.test('e'), /[\w&&\d]/v.test('5'), /[\w&&\d]/v.test('x'), /[^[ab]]/v.test('c'), /[[0-9][a-f]]/v.test('e'));

// Pattern modifiers (ES2025).
log(/(?i:a)b/.test('Ab'), /(?i:a)b/.test('AB'), /a(?-i:b)/i.test('Ab'), /a(?-i:b)/i.test('AB'), /(?s:.)./.test('\n\n'), /(?m:^b)/.test('a\nb'));

// Quantifiers: greedy and lazy, bounded, empty iterations.
log(show(/a{2,3}?/.exec('aaaa')), show(/(a|ab)(c|bcd)(d*)/.exec('abcd')), show(/(?:a*)*b/.exec('aab')), show(/(a*)+/.exec('b')), show(/(a*)*/.exec('b')));
log(show(/(?:(a)|(b))*?c/.exec('abc')), /^(?:\d{3}){2,}$/.test('123456789'), /x{0}/.test('y'));

// exec, test, lastIndex and the String methods through the Symbol protocol.
const global = /o/g;
log(global.test('foo'), global.lastIndex, global.test('foo'), global.lastIndex, global.test('foo'), global.lastIndex);
const empty = /a*/g;
empty.exec('baa');
log(empty.lastIndex, 'xaxbx'.replace(/x*/g, '-'), 'abc'.split(/(?:)/u).join(','), 'a1b2c3'.split(/(\d)/, 4).join(','));
log([...'a1b22c333'.matchAll(/(?<n>\d+)/g)].map((m) => m.groups.n + '@' + m.index).join(), 'aaa'.replaceAll(/a/g, (m, offset) => offset));
log('x.y.z'.replaceAll('.', '$&$&'), 'xyz'.replace('y', '$`|$\''), 'abc'.replace(/b/, '$0$1$$'), 'abcdefghijk'.replace(/(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)/, '$11-$10-$1$01'));

const errors = [];

for(const action of [() => 'a'.matchAll(/a/), () => 'a'.replaceAll(/a/, ''), () => new RegExp('(', ''), () => new RegExp('a', 'gg'), () => new RegExp('a', 'uv'), () => new RegExp('a', 'x'), () => RegExp.prototype.exec.call({}, 'a'), () => RegExp.escape(5)])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// Objects with Symbol methods take part in the String methods.
const fake = { [Symbol.replace]: (string, value) => string + '+' + value, [Symbol.split]: (string, limit) => ['split', limit], [Symbol.search]: () => 42, [Symbol.match]: () => ['matched'] };
log('s'.replace(fake, 'v'), 'q'.split(fake, 2).join(), 'z'.search(fake), 'm'.match(fake)[0]);

// The RegExp constructor and the properties of its objects.
const source = /a\/b[/]c/giu;
const copy = new RegExp(source);
const changed = new RegExp(source, 'y');
log(copy !== source, copy.source, copy.flags, changed.flags, RegExp(source) === source, RegExp(source, 'g') === source);
log(new RegExp('a/b').source, new RegExp('').source, String(new RegExp('\n', 's')), new RegExp('x', 'dsy').toString());
log(/(?<x>a)/.source, /a/v.unicodeSets, /a/u.unicode, /a/u.unicodeSets, /a/.dotAll, RegExp.prototype.flags, typeof RegExp.prototype.sticky);
log(/(?<n>x)/ instanceof RegExp, Object.prototype.toString.call(/(?<n>x)/), /a/s.constructor === RegExp);
log(RegExp.escape('Hello, World. (1+1=2)?'), RegExp.escape('_x'), RegExp.escape('\n \u2028 -'), new RegExp(RegExp.escape('a.b*c?')).test('a.b*c?'));

// Subclasses run on the matcher and may override exec.
class Lower extends RegExp {
    exec(text) {
        return super.exec(String(text).toLowerCase());
    }
}

const lower = new Lower('b(c)', 'g');
log(lower.test('ABC'), lower instanceof Lower, lower.global, lower.flags, 'XBCYBC'.replace(lower, '<$1>'), 'ABCbc'.match(lower).length);
