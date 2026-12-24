// The String members the runtime installs that other fixtures leave out:
// padding, the position searches, repeat, at, substr, trimEnd / trimRight,
// fromCodePoint and raw, at their edges.

// Padding repeats and cuts the filler; an empty filler pads nothing.
log('ab'.padStart(5, 'xy'), 'ab'.padStart(1), 'ab'.padStart(4), 'ab'.padEnd(5, '12'), 'ab'.padEnd(5, ''), 'abc'.padEnd(6, 'xyz'), 'a'.padStart(3, 7));

// startsWith, endsWith and includes take a position, clamped to the string.
log('abc'.startsWith('b', 1), 'abc'.startsWith('a', 1), 'abc'.startsWith('', 9), 'abc'.endsWith('b', 2), 'abc'.endsWith('c', 2), 'abc'.endsWith('abc', 99));
log('abc'.includes(''), 'abc'.includes('c', 3), 'abc'.includes('bc', -5), 'a1'.includes(1), 'abc'.includes('a', 1));

// repeat, at and substr (JScript's own substr misreads a negative start).
log('ab'.repeat(3), 'ab'.repeat(0), ''.repeat(5), 'x'.repeat(2.9));
log('abc'.at(-1), 'abc'.at(3), 'abc'.at(0.5), 'abc'.at(-4), 'abcdef'.substr(-3, 2), 'abcdef'.substr(2), 'abcdef'.substr(1, -1), 'abcdef'.substr(-99, 2), 'abcdef'.substr(4, 99));

// substr hands the calls JScript's own gets right straight to it (a number start
// from 0): fractions, Infinity, and lengths past the end take that path; NaN, a
// string start, and a String object that Symbol.toPrimitive converts do not.
const converted = new String('abcdef');

converted[Symbol.toPrimitive] = () => 'xyz';
log('abcdef'.substr(1.9, 2.5), 'abcdef'.substr(Infinity), 'abcdef'.substr(0, Infinity), 'abcdef'.substr(NaN, 2), 'abcdef'.substr('2', 2), 'abcdef'.substr(-0, 1), String.prototype.substr.call(converted, 1));

// trimEnd removes every ECMAScript white space and line terminator.
log(' \t\u00a0\ufeffx\u2028 \n\u3000'.trimEnd(), ' x\u205f\u000b'.trimRight(), String.prototype.trimRight === String.prototype.trimEnd);

// fromCodePoint writes surrogate pairs; raw reads the raw strings.
log(String.fromCodePoint(0x61, 0x1f600).length, String.fromCodePoint(0x1f600).charCodeAt(1).toString(16), String.fromCodePoint(), String.fromCodePoint('65', 66.0));
log(String.raw`a\n${1 + 1}b\t`, String.raw({ raw: ['x', 'y', 'z'] }, 1, 2, 3), String.raw({ raw: 'abc' }, '-'), String.raw({ raw: [] }, 1));

const errors = [];

for(const action of [() => 'abc'.startsWith(/a/), () => 'abc'.endsWith(/c/), () => 'abc'.includes(/b/), () => 'a'.repeat(-1), () => 'a'.repeat(Infinity), () => String.fromCodePoint(1.5), () => String.fromCodePoint(0x110000), () => String.raw()])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
