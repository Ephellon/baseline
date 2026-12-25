// baseline's own pattern matches run on JScript's matcher directly, so they leave the
// program's RegExp.$1 alone; and JSON.stringify quotes a string with one match when it
// needs no escape, and escapes the rest in one pass, keeping surrogate pairs whole.
const text = 'xyz', at = 1;

/(a)(b)/.exec('ab');
Object.keys({ b: 1, 2: 2, 1: 3, a: 4 });
text[at];
'  padded  '.trim();
JSON.stringify({ key: 'value', list: [1, 2] });
Date.parse('2020-01-02T03:04:05Z');
'caf\xE9'.normalize('NFD');
BigInt(' 12 ');
log(RegExp.$1, RegExp.$2, RegExp.lastMatch, RegExp.leftContext.length);

'one two'.replace(/(t)wo/, 'x');
log(RegExp.$1, RegExp.lastMatch);

const lead = String.fromCharCode(0xD83D), trail = String.fromCharCode(0xDE00);
const control = String.fromCharCode(1) + String.fromCharCode(0x1F) + String.fromCharCode(0x7F);
log(JSON.stringify('plain'), JSON.stringify(''), JSON.stringify('a"b\\c/d'), JSON.stringify('\b\f\n\r\t'));
log(JSON.stringify(control), JSON.stringify(lead + trail).length, JSON.stringify(lead), JSON.stringify(trail));
log(JSON.stringify(trail + lead), JSON.stringify(lead + trail + lead), JSON.stringify('x' + lead + 'y'));
log(JSON.stringify('q'.repeat(300) + '"').length, JSON.stringify({ ['k"' + lead]: 'v\n' }));

log(JSON.stringify({ b: 1, 2: 'two', 1: true, a: null, u: undefined, f() {}, n: NaN, i: -Infinity }));
log(JSON.stringify([undefined, () => 1, 0, -0, 1.5, 'x', false]));
log(JSON.stringify([new Number(3), new String('s'), new Boolean(false), [new Number(NaN)]]));
log(JSON.stringify({ a: 1, b: 'two', c: [3, 4] }, (key, value) => typeof value === 'number' ? value * 10 : value));
log(JSON.stringify({ a: 1, b: 'two' }, (key, value) => key === 'b' ? undefined : value), JSON.stringify('top', (key, value) => value + '!'));
log(JSON.stringify({ d: { toJSON(key) { return 'from ' + key; } } }), JSON.stringify(new Date(0)));

const hidden = { shown: 1 };
Object.defineProperty(hidden, 'kept', { value: 2, enumerable: false });
log(Object.keys(hidden), JSON.stringify(hidden), Object.keys(Object.assign(new String('ab'), { 5: 'x', z: 'y' })));
log(Object.keys({ 4294967295: 'a', 4294967294: 'b', '01': 'c', 0: 'd' }), Object.entries({ 10: 1, 9: 2 }));
