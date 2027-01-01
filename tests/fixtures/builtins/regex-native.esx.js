// Regular expressions JScript's own engine runs, written out for it where its
// reading parts from the spec (R-REGEX-1, CONTRACT.md D12): each must give the
// spec's results, and show the source and flags it was written with.

const ch = (code) => String.fromCharCode(code);
const show = (match) => match === null ? 'null' : match.map((part) => part === undefined ? 'U' : part).join(',') + '@' + match.index;
const codes = (text) => Array.prototype.map.call(text, (char) => char.charCodeAt(0).toString(16)).join(' ');

// \s and \S hold the Unicode spaces and the line terminators; JScript's only the ASCII ones.
const spaces = [0xA0, 0x1680, 0x2000, 0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF].map(ch).join('');
log(/^\s+$/.test(spaces), /\S/.test(spaces), /[\s]/.test(ch(0x3000)), /[^\s]/.test(ch(0xFEFF)), /\s/.test(ch(0x180E)));
log((ch(0xA0) + 'x' + ch(0x3000)).replace(/^\s+|\s+$/g, ''), ('a' + ch(0xA0) + 'b').split(/\s+/).length);

// The dot leaves out LF, CR, LS and PS; JScript's matches all but LF.
log(/./.test('\r'), /./.test(ch(0x2028)), /a.c/.test('a\rc'), /[.]/.test('.'), codes('a\r\nb'.match(/./g).join('')));

// [] and [^], which JScript refuses, and a class range with a class escape at an end.
log(/[^]/.test('\n'), /[]/.test('a'), /[^\s\S]/.test('a'), /[a-\d]/.test('-'), /[\d-z]/.test('-'));

// Annex B escapes JScript reads its own way.
log(/\c1/.test('\\c1'), /[\c1]/.test(ch(0x11)), /[\c_]/.test(ch(0x1F)), /\cJ/.test('\n'));
log(show(/(a)\10/.exec('aa0')), show(/(a)\10/.exec('a' + ch(8))), show(/\1(a)/.exec('a')), show(/(a)(b)\2\1/.exec('xabba')));

// Case: JScript's i flag and its \w and \b count U+0130 with i.
log(/i/i.test(ch(0x130)), /[a-z]/i.test(ch(0x130)), /\w/.test(ch(0x130)), /\W/.test(ch(0x130)), show(/\b./.exec(ch(0x131) + ch(0x130) + '_')));
log(('iIi' + ch(0x130) + 'ii').match(/i+/gi).length, 'Hi hI HI'.replace(/hi/gi, '-'), show(/[^a-z]/i.exec('M1')), /k/i.test(ch(0x212A)), /s/i.test(ch(0x17F)));
log(show(new RegExp(ch(0xE9) + '+', 'i').exec(ch(0xC9) + ch(0xE9))), new RegExp(ch(0xC9), 'i').test(ch(0xE9)));

// The s flag's dot matches any character; JScript has no s, so the dot is written out.
log(/a.c/s.test('a\nc'), /^.$/s.test(ch(0x2028)), /^.$/s.test('\r'), codes('a\r\nb'.match(/./gs).join('')), /a.c/s.flags, /a.c/s.dotAll, /a.c/.dotAll, String(/a.c/gs));
log(new RegExp('.', 's').test('\n'), new RegExp('.', 's').flags, /[^.]/s.test('\n'), /x/ms.multiline, /x/ms.flags);

// A named group is written as the numbered group it also is, and \k<name> as its number.
const date = /(?<year>\d{4})-(?<month>\d\d)/;
const found = date.exec('on 2027-01');
log(show(found), found.groups.year, found.groups.month, Object.keys(found.groups).join(','), Object.getPrototypeOf(found.groups) === null);
log('2027-01'.replace(date, '$<month>/$<year> $1'), '2027-01 2026-12'.replace(/(?<y>\d{4})-(?<m>\d\d)/g, (...parts) => parts.at(-1).m + '.' + parts.at(-1).y));
log('2027-01'.match(date).groups.year, [...'a1b2'.matchAll(/(?<letter>[a-z])(?<digit>\d)/g)].map((match) => match.groups.letter + match.groups.digit).join(' '), 'a1b2'.match(/(?<d>\d)/g).join());
log(show(/(?<twice>ab)\k<twice>/.exec('xabab')), /(?<q>['"]).*?\k<q>/.exec('say "hi" now')[0], new RegExp('(?<n>a)\\k<n>').test('aa'), date.source, String(date));
log(/(?<n>x)(?<m>y)?/.exec('x').groups.m, 'x'.replace(/(?<n>x)/, '[$<n>|$<none>|$1]'), '1-2'.split(/(?<sep>-)/).join(), '1-2'.search(/(?<sep>-)/));
log(/(?<word>\w+)/s.exec('hi there').groups.word, /(?<all>.+)/s.exec('a\nb').groups.all.length, new RegExp(date).exec('1999-12').groups.month);

const renamed = /(?<a>x)/;
renamed.compile('(y)');
log(show(renamed.exec('y')), renamed.exec('y').groups, renamed.source);

// A part that can match empty, repeated a fixed two or more times and holding an
// anchor: JScript backtracks into it otherwise than the spec (regex-anchored-repeat).
log(show(/(?:\b\w*){2}1/.exec('kb1')), show(/(?:\b\w*){2}./.exec('kb1')), show(/(?:^a?b?){2}./m.exec('ab\nab')), show(/(?:\b\w+ ?){2}./.exec('ab cd e')));

// So is one holding a positive lookahead: JScript fails it when a pass matches
// empty (regex-lookahead-repeat). A negative lookahead it repeats as the spec does.
log(show(/a(?:(?=c)){2}/.exec('ac')), show(/a(?:b*(?=c)){2}/.exec('ac')), show(/a(b*(?=c)){3}/.exec('ac')), show(/a(?:(?=c)b*|x){2}/.exec('ac')), show(/a(?:b*(?=c)){2}/.exec('abc')), show(/a(?:b*(?!d)){2}/.exec('ac')));

// A pass of a quantifier that matches empty is not taken while a longer one can be.
log(show(/(?:x*?)?/.exec('x')), show(/(?:a|b*?)+c/.exec('abbc')), show(/(?:(?:\d*?\w*?))*/.exec('I_a0')));

// lastIndex: read with ToLength, only under g, and left at the match's end.
const negative = /a/g;
negative.lastIndex = -1;
const plain = /a/;
plain.exec('ba');
const empty = /(?:)/g;
empty.exec('ab');
log(show(negative.exec('aa')), negative.lastIndex, plain.lastIndex, empty.lastIndex);

let calls = 0;
const counted = /a/g;
counted.lastIndex = { valueOf() { ++calls; return 1; } };
log(show(counted.exec('aa')), counted.lastIndex, calls);

// What a pattern written out for JScript shows.
log(/a.c/.source, /\s+/g.source, /x/gi.flags, /x/i.ignoreCase, String(/[^]/m), String(new RegExp('a/b', 'i')));
log(new RegExp(/a.c/i).source, new RegExp(/a.c/i).flags, new RegExp(/a.c/i, 'g').flags);

const compiled = /x/;
compiled.compile('a.b', 'i');
log(compiled.source, compiled.flags, compiled.test('A' + ch(0x2028) + 'B'), compiled.test('AxB'));
