// Everyday operations on values, as a hobbyist's script uses them: sorting,
// strings, numbers, arrays, objects, JSON, dates, errors and regular
// expressions. What differs by a stated deviation is left out (D27's frozen
// writes, D37's special casing), and so is what depends on the machine's
// locale (localeCompare).
function check(label, run) {
    let value;

    try {
        value = run();
    } catch(error) {
        value = 'throws ' + error.name;
    }

    log(label, typeof value === 'string' ? value : JSON.stringify(value));
}

// Sorting: the spec has required a stable sort since ES2019.
check('stable sort', () => {
    const rows = [];

    for(let index = 0; index < 40; ++index)
        rows.push({ key: index % 3, index });

    return rows.sort((a, b) => a.key - b.key).map((row) => row.index).join(',');
});
check('sort default', () => [10, 9, 1, undefined, 2, , 'b', 'a'].sort().map(String).join(','));
check('toSorted', () => [3, 1, 2].toSorted().join(','));
check('sort numbers', () => [10, 1, 5, 100].sort((a, b) => a - b).join(','));

// Strings.
check('padStart', () => '7'.padStart(3, '0'));
check('at', () => 'abc'.at(-1));
check('replaceAll', () => 'a-b-c'.replaceAll('-', '+'));
check('split regex', () => 'a1b22c'.split(/\d+/).join('|'));
check('split limit', () => 'a,b,c'.split(',', 2).join('|'));
check('split capture', () => 'a1b'.split(/(\d)/).join('|'));
check('trim', () => '[' + '  x \n'.trim() + ']');
check('repeat', () => 'ab'.repeat(3));
check('spread string', () => [...'a😀b'].length);
check('for-of string', () => { let n = 0; for(const ch of 'x😀') n++; return n; });
check('codePointAt', () => '😀'.codePointAt(0));
check('fromCodePoint', () => String.fromCodePoint(128512).length);
check('substring swap', () => 'abcdef'.substring(4, 1));
check('slice negative', () => 'abcdef'.slice(-3, -1));
check('indexOf from', () => 'abcabc'.indexOf('b', 2));
check('lastIndexOf', () => 'abcabc'.lastIndexOf('c'));
check('string compare', () => ['a' < 'b', 'B' < 'a', '10' < '9']);
check('encodeURIComponent', () => encodeURIComponent('é &'));
check('decodeURIComponent', () => decodeURIComponent('%C3%A9'));

// Numbers.
check('toFixed', () => (1.005).toFixed(2) + ' ' + (2.5).toFixed(0) + ' ' + (0.000001).toFixed(7));
check('float sum', () => String(0.1 + 0.2));
check('parseInt', () => [parseInt('08'), parseInt('0x1f'), parseInt('12px'), parseInt(''), Number('0x10'), Number(''), Number(' 12 ')].map(String).join(','));
check('parseFloat', () => [parseFloat('3.14abc'), parseFloat('.5'), parseFloat('-0')].map(String).join(','));
check('rounding', () => [Math.round(-0.5), Math.round(2.5), Math.round(-2.5), Math.trunc(-1.7), Math.sign(-3)].map(String).join(','));
check('negative zero', () => [Object.is(-0, 0), 1 / -0, String(-0), (-0).toFixed(1)].map(String).join(','));
check('max min', () => [Math.max(), Math.min(), Math.max(1, NaN), Math.max(-0, 0)].map((n) => Object.is(n, -0) ? '-0' : String(n)).join(','));
check('number toString radix', () => (255).toString(16) + ' ' + (0.5).toString(2) + ' ' + (-7).toString(2));
check('large numbers', () => [1e21, 123456789012345680000, 2 ** 53 + 1, 1 / 3].map(String).join(','));
check('exponential', () => (123456).toExponential(2) + ' ' + (0.00015).toPrecision(2));
check('isInteger', () => [Number.isInteger(5.0), Number.isSafeInteger(2 ** 53), Number.EPSILON > 0]);

// Arrays.
check('includes NaN', () => [[NaN].includes(NaN), [NaN].indexOf(NaN)]);
check('holes', () => { const a = [, 1, , 2]; return [a.length, Object.keys(a).join(), a.map((x) => x * 2).join()]; });
check('flat', () => [1, [2, [3, [4]]]].flat(Infinity).join());
check('flatMap', () => [1, 2].flatMap((x) => [x, x * 10]).join());
check('findLast', () => [1, 2, 3, 4].findLast((x) => x % 2 === 1));
check('Array.from set', () => Array.from(new Set([3, 1, 3, 2])).join());
check('Array.from length', () => Array.from({ length: 3 }, (_, i) => i * i).join());
check('reduce', () => [1, 2, 3].reduce((a, b) => a + b));
check('reduce empty', () => [].reduce((a, b) => a + b));
check('join nested', () => String([1, [2, [3]], null, undefined]));
check('splice', () => { const a = [1, 2, 3, 4]; const removed = a.splice(1, 2, 'x'); return a.join() + ' / ' + removed.join(); });
check('concat spread', () => [1].concat([2, [3]], 4).length);
check('fill', () => new Array(3).fill(0).join());
check('copyWithin', () => [1, 2, 3, 4, 5].copyWithin(0, 3).join());
check('entries', () => [...['a', 'b'].entries()].join(';'));
check('keys order', () => Object.keys({ b: 1, 2: 1, a: 1, 1: 1 }).join());
check('length set', () => { const a = [1, 2, 3]; a.length = 1; return a.join() + ' ' + a.length; });
check('array index string', () => { const a = []; a['2'] = 'x'; return a.length; });

// Objects and JSON.
check('JSON indent', () => JSON.stringify({ a: [1, { b: 2 }], c: 'x' }, null, 2));
check('JSON special', () => JSON.stringify([undefined, NaN, () => 1, new Date(0), new Map([[1, 2]])]));
check('JSON parse reviver', () => JSON.parse('{"a":1,"b":[2]}', (k, v) => typeof v === 'number' ? v * 10 : v).b[0]);
check('JSON unicode', () => JSON.stringify('é' + String.fromCharCode(0x2028, 0xD800)));
check('Object.entries', () => Object.entries({ x: 1, y: 2 }).join(';'));
check('Object.assign', () => JSON.stringify(Object.assign({ a: 1 }, null, { b: 2 }, 'cd')));
check('spread object', () => JSON.stringify({ ...{ a: 1, b: 2 }, b: 3 }));
check('optional chaining', () => [({ a: null }).a?.b, ({}).f?.(), null ?? 'd'].map(String).join());
check('getter in literal', () => ({ get x() { return 5; } }).x);
check('fromEntries', () => JSON.stringify(Object.fromEntries([['a', 1], ['b', 2]])));

// Dates.
check('date ISO', () => new Date(Date.UTC(2020, 0, 31, 12, 30)).toISOString());
check('date parse ISO', () => Date.parse('2020-02-29T00:00:00Z'));
check('date parse date-only', () => Date.parse('2020-02-29'));
check('date month overflow', () => { const d = new Date(Date.UTC(2021, 0, 31)); d.setUTCMonth(1); return d.toISOString(); });
check('date invalid', () => String(new Date('nope')) + ' ' + isNaN(new Date('nope')));
check('date day', () => new Date(Date.UTC(2024, 1, 29)).getUTCDay());
check('date JSON', () => JSON.stringify({ when: new Date(0) }));

// Errors.
check('null property', () => null.x);
check('call undefined', () => undefined());
check('error message', () => { try { throw new RangeError('far'); } catch(error) { return [error.name, error.message, error instanceof Error, String(error)]; } });
check('custom error', () => { class MyError extends Error { constructor(m) { super(m); this.name = 'MyError'; } } try { throw new MyError('x'); } catch(error) { return [error.name, error.message, error instanceof MyError, error instanceof Error, String(error)]; } });
check('finally', () => { const seen = []; function f() { try { return 'try'; } finally { seen.push('finally'); } } return f() + ' ' + seen.join(); });

// Regular expressions.
check('named groups', () => '2024-05-06'.replace(/(?<y>\d+)-(?<m>\d+)-(?<d>\d+)/, '$<d>/$<m>/$<y>'));
check('lookbehind', () => 'price $42'.match(/(?<=\$)\d+/)[0]);
check('matchAll', () => [...'a1b2c3'.matchAll(/\d/g)].map((m) => m[0] + m.index).join());
check('sticky', () => { const r = /a/y; return [r.test('ba'), r.lastIndex]; });
check('unmatched group', () => JSON.stringify(/(a)|(b)/.exec('b')));
check('replace function', () => 'abc'.replace(/b/, (m, offset) => m.toUpperCase() + offset));
check('case-insensitive unicode', () => /é/i.test('É'));
check('dotAll', () => /a.b/s.test('a\nb'));
check('global lastIndex', () => { const r = /o/g; r.test('foo'); return r.lastIndex; });

// Control flow and functions.
check('labeled', () => { const hits = []; outer: for(let i = 0; i < 3; ++i) for(let j = 0; j < 3; ++j) { if(j === 1) continue outer; if(i === 2) break outer; hits.push(i + '' + j); } return hits.join(); });
check('closures in loop', () => { const fns = []; for(let i = 0; i < 3; ++i) fns.push(() => i); return fns.map((f) => f()).join(); });
check('default params', () => ((a, b = a * 2) => a + b)(3));
check('rest', () => ((...xs) => xs.length)(1, 2, 3));
check('arguments length', () => (function() { return arguments.length; })(1, 2));
check('generator', () => { function* g() { const x = yield 1; yield x * 2; } const it = g(); it.next(); return it.next(5).value; });
check('function name', () => [function foo() {}.name, (() => 1).name, class Bar {}.name].join());
check('typeof', () => [typeof null, typeof [], typeof (() => 1), typeof 1n, typeof Symbol(), typeof undefined].join());
check('switch fallthrough', () => { let s = ''; switch(2) { case 1: s += 'a'; case 2: s += 'b'; case 3: s += 'c'; break; default: s += 'd'; } return s; });
check('comma and void', () => [(1, 2), void 0].map(String).join());
check('in and delete', () => { const o = { a: 1 }; delete o.a; return 'a' in o; });
check('getter class', () => { class A { #v = 1; get v() { return this.#v; } static s = 'S'; } return new A().v + A.s; });
