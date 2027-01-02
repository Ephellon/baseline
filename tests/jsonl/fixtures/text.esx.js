// JSONL.parse and JSONL.stringify, the half of the jsonl folder that works on text:
// line endings, a byte order mark, blank lines, revivers and replacers, the errors, and
// the module's exports beside its global. Node loads the folder's module first, since
// it has no JSONL of its own, and runs it natively; an error's own text from JSON.parse
// differs between engines, so only the part the module writes is printed.

import JSONL_MODULE, { parse, stringify } from '../../../jsonl/jsonl.esx.js';

// A value's JSON, with each character outside printable ASCII as an escape, so every
// console prints it the same.
const show = (value) => String(JSON.stringify(value)).replace(/[^\x20-\x7E]/g, (character, $$, $_) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

function attempt(label, run) {
    try {
        console.log(label, '->', show(run()));
    } catch(error) {
        const where = error.message.indexOf(': ');

        console.log(label, '->', error.name + ':', where < 0 ? error.message : error.message.slice(0, where), error.cause instanceof SyntaxError ? '(caused by a SyntaxError)' : '');
    }
}

// A generator: an iterable, which JSONL.stringify takes as it takes an array.
function* letters() {
    yield 'a';
    yield 'b';
}

const BOM   = String.fromCharCode(0xFEFF)
    , EMOJI = String.fromCodePoint(0x1F600)
    , E     = String.fromCharCode(0xE9);

attempt('two lines, CRLF', () => JSONL.parse('{"id":1}\r\n{"id":2}\r\n'));
attempt('a byte order mark', () => JSONL.parse(BOM + '[1]\n[2]'));
attempt('blank and space-only lines', () => JSONL.parse('\n1\n   \n\t\r\n2\n\n'));
attempt('no line feed at the end', () => JSONL.parse('"a"\n"b"'));
attempt('text outside ASCII', () => JSONL.parse('"caf' + E + ' ' + EMOJI + '"\n"caf\\u00e9"'));
attempt('every kind of value', () => JSONL.parse('null\ntrue\n-1.5e3\n"s"\n[]\n{}'));
attempt('a reviver', () => JSONL.parse('{"n":1}\n{"n":2}', (key, value) => typeof value === 'number' ? value * 10 : value));
attempt('nothing', () => JSONL.parse(''));
attempt('a bad line', () => JSONL.parse('1\n2\n{oops}\n4'));
attempt('pretty-printed JSON', () => JSONL.parse('{\n  "a": 1\n}'));
attempt('a comment', () => JSONL.parse('// note\n1'));
attempt('a reviver that throws', () => JSONL.parse('1', () => { throw new RangeError("refused"); }));

attempt('values', () => JSONL.stringify([{ id: 1 }, 'two', 3, null, [true]]));
attempt('a Set and a generator', () => JSONL.stringify(new Set([1, 2])) + JSONL.stringify(letters()));
attempt('a replacer', () => JSONL.stringify([{ a: 1, b: 2 }, { b: 3 }], ['a']));
attempt('no values', () => JSONL.stringify([]));
attempt('a line feed inside a string', () => JSONL.stringify(['a\nb', 'c\r\nd']));
attempt('spaces in a string', () => JSONL.stringify(['   ']));
attempt('undefined', () => JSONL.stringify([1, void null]));
attempt('a function', () => JSONL.stringify([() => 1]));
attempt('a Symbol', () => JSONL.stringify([Symbol('s')]));
attempt('a replacer that drops a value', () => JSONL.stringify([1, 2], (key, value) => value === 2 ? void null : value));
attempt('there and back', () => JSONL.parse(JSONL.stringify([{ text: 'caf' + E + ' ' + EMOJI, list: [1, [2]] }, '   '])));

console.log('the global is the default export:', globalThis.JSONL === JSONL_MODULE, JSONL.parse === parse, JSONL.stringify === stringify);
console.log('its functions:', Object.keys(JSONL).join(', '));
