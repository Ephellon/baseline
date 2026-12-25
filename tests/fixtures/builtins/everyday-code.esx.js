// Everyday code, as a hobbyist's script writes it: collections, iterators,
// templates, property descriptors, classes, Symbols, JSON, numbers, dates,
// errors, regular expressions and control flow, then the order of jobs,
// timers and promises. What differs by a stated deviation is left out (D7,
// D14, D38, D39, and running out of stack, CONTRACT.md §7).
function check(label, run) {
    let value;

    try {
        value = run();
    } catch(error) {
        value = 'throws ' + error.name;
    }

    log(label, typeof value === 'string' ? value : JSON.stringify(value));
}

check('array join holes', () => Array(3).join('-'));
check('array negative length', () => new Array(-1));
check('array from string', () => Array.from('a😀').length);
check('split empty', () => 'ab'.split('').join('|'));
check('includes strict', () => [1, 2, 3].includes('2'));
check('includes call', () => Array.prototype.includes.call({ length: 2, 0: 'x', 1: 'y' }, 'y'));
check('delete element', () => { const a = [1, 2, 3]; delete a[1]; return [a.length, 1 in a, a.join()]; });
check('sparse forEach', () => { let n = 0; [1, , 3].forEach(() => n++); return n; });
check('array sort undefined', () => [3, undefined, 1].sort().map(String).join());
check('array reverse', () => [1, 2, 3].reverse().join());
check('array lastIndexOf', () => [1, 2, 1].lastIndexOf(1));
check('array every empty', () => [].every((x) => false));
check('groupBy', () => JSON.stringify(Object.groupBy([1, 2, 3, 4], (x) => x % 2 ? 'odd' : 'even')));
check('Map order', () => { const m = new Map([[2, 'b'], [1, 'a']]); m.set(2, 'B'); return [...m].join(';'); });
check('Map keys objects', () => { const k = {}; const m = new Map([[k, 1]]); return [m.get(k), m.get({}), m.size]; });
check('Set ops', () => { const s = new Set([1, 2, 3]); return [...s.union(new Set([4]))].join() + ' ' + [...s.intersection(new Set([2, 3, 9]))].join(); });
check('WeakMap', () => { const k = {}; const w = new WeakMap([[k, 'v']]); return [w.get(k), w.has({})]; });
check('custom iterable', () => [...{ *[Symbol.iterator]() { yield 1; yield 2; } }].join());
check('iterator helpers', () => [1, 2, 3, 4].values().filter((x) => x % 2 === 0).map((x) => x * 10).toArray().join());
check('destructure iterable', () => { const [a, , b = 9, ...rest] = 'wxyz'; return [a, b, rest.join('')]; });
check('object destructure', () => { const { a, b: { c = 5 } = {}, ...more } = { a: 1, d: 4, e: 5 }; return [a, c, Object.keys(more).join()]; });
check('tagged template', () => ((strings, ...values) => strings.raw.join('|') + ':' + values.join())`a\n${1}b${2}`);
check('String.raw', () => String.raw`C:\new\path`);
check('template nested', () => `x${`y${1 + 1}`}z`);
check('defineProperty enumerable', () => { const o = {}; Object.defineProperty(o, 'hidden', { value: 1 }); o.shown = 2; return [Object.keys(o).join(), JSON.stringify(o), o.hidden]; });
check('getter setter', () => { const o = { _v: 1, get v() { return this._v * 10; }, set v(x) { this._v = x; } }; o.v = 3; return o.v; });
check('descriptor', () => JSON.stringify(Object.getOwnPropertyDescriptor({ get x() { return 1; } }, 'x'), (k, v) => typeof v === 'function' ? 'fn' : v));
check('prototype chain', () => { function Animal(name) { this.name = name; } Animal.prototype.speak = function() { return this.name + ' speaks'; }; return new Animal('Rex').speak(); });
check('Object.create', () => { const base = { greet() { return 'hi ' + this.n; } }; const o = Object.create(base, { n: { value: 'x', enumerable: true } }); return [o.greet(), Object.keys(o).join()]; });
check('instanceof', () => [[] instanceof Array, [] instanceof Object]);
check('class static', () => { class C { static count = 0; static inc() { return ++C.count; } } C.inc(); return C.inc(); });
check('class getter inheritance', () => { class A { get kind() { return 'A'; } } class B extends A { get kind() { return 'B' + super.kind; } } return new B().kind; });
check('symbols', () => { const s = Symbol('tag'); const o = { [s]: 1, k: 2 }; return [Object.keys(o).length, o[s], s.toString(), s.description]; });
check('Symbol.for', () => Symbol.for('a') === Symbol.for('a'));
check('JSON BigInt', () => JSON.stringify({ n: 1n }));
check('JSON toJSON', () => JSON.stringify({ a: { toJSON() { return 'custom'; } } }));
check('JSON parse error', () => JSON.parse('{bad}'));
check('JSON parse big', () => JSON.parse('12345678901234567890'));
check('Number separators', () => [Number('1_000'), 1_000_000]);
check('parseInt small', () => parseInt(0.0000005));
check('MAX_SAFE', () => [Number.MAX_SAFE_INTEGER, Number.MIN_VALUE > 0, Number.MAX_VALUE > 1e308]);
check('toString radix 36', () => (35).toString(36) + (123456789).toString(36));
check('Math', () => [Math.hypot(3, 4), Math.cbrt(27), Math.log2(8), Math.clz32(1), Math.fround(5.5), Math.trunc(4.7)]);
check('random range', () => { for(let i = 0; i < 100; ++i) { const r = Math.random(); if(r < 0 || r >= 1) return 'out of range'; } return 'ok'; });
check('date local construct', () => { const d = new Date(2020, 0, 31, 13, 45); return [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getDay()]; });
check('date setMonth overflow', () => { const d = new Date(2021, 0, 31); d.setMonth(1); return [d.getMonth(), d.getDate()]; });
check('date difference', () => (new Date(2021, 0, 2) - new Date(2021, 0, 1)) / 86400000);
check('date UTC two digits', () => new Date(Date.UTC(99, 0, 1)).getUTCFullYear());
check('globalThis', () => typeof globalThis);
check('typeof undeclared', () => typeof notDeclaredAnywhere);
check('const reassign', () => { const c = 1; c = 2; });
check('tdz', () => { x; let x = 1; });
check('error cause', () => new Error('outer', { cause: 'inner' }).cause);
check('error keys', () => [Object.keys(new Error('m')).length, JSON.stringify(new TypeError('t')), JSON.stringify({ problem: new RangeError('r') })]);
check('AggregateError', () => { const e = new AggregateError([new Error('a')], 'many'); return [e.name, e.errors.length, e.message]; });
check('string escape', () => JSON.stringify('tab\there "quoted" back\\slash'));
check('string unicode escape', () => '\u{1F600}'.length);
check('localeUpper', () => 'i'.toLocaleUpperCase());
check('normalize', () => ['e\u0301'.normalize() === '\u00e9', '\u00e9'.normalize('NFD').length]);
check('regex unicode class', () => /^\p{L}+$/u.test('héllo'));
check('regex replace $&', () => 'abc'.replace('b', '[$&]'));
check('regex split limit', () => 'a1b2c3'.split(/\d/, 2).join('|'));
check('regex test string', () => /\bword\b/.test('a word here'));
check('regex exec loop', () => { const r = /\d/g; const found = []; let m; while((m = r.exec('a1b2')) !== null) found.push(m[0] + '@' + m.index); return found.join(); });
check('optional catch', () => { try { throw 1; } catch { return 'caught'; } });
check('nullish assign', () => { let a = null; a ??= 5; let b = 0; b ||= 7; let c = 1; c &&= 9; return [a, b, c]; });
check('exponent', () => [2 ** 10, (-2) ** 3, 2 ** -1]);
check('arguments object', () => (function() { return Array.prototype.slice.call(arguments, 1).join(); })(1, 2, 3));
check('bind', () => { function f(a, b) { return this.x + a + b; } return f.bind({ x: 1 }, 2)(3); });
check('apply', () => Math.max.apply(null, [1, 5, 3]));
check('apply array-like', () => [(function() { return arguments.length; }).apply(null, { length: 3 }), Math.max.apply(null, { length: 2, 0: 4, 1: 7 }), (function(a) { return a; }).apply(null, { 0: 'first', length: 1 })]);
check('apply arguments', () => (function() { return Math.min.apply(null, arguments); })(5, 2, 9));
check('apply non-object', () => Math.max.apply(null, 'abc'));
check('closure counter', () => { const make = () => { let n = 0; return () => ++n; }; const c = make(); c(); return c(); });
check('IIFE', () => (function(x) { return x * 2; })(21));
check('recursion', () => { const fact = (n) => n <= 1 ? 1 : n * fact(n - 1); return fact(10); });
check('switch strings', () => { const f = (s) => { switch(s) { case 'a': return 1; case 'b': return 2; default: return 0; } }; return [f('a'), f('b'), f('z')]; });
check('do while', () => { let i = 0; do { ++i; } while(i < 3); return i; });
check('for in array', () => { const keys = []; for(const k in ['x', 'y']) keys.push(typeof k + k); return keys.join(); });
check('for in inherited', () => { const p = { a: 1 }; const o = Object.create(p); o.b = 2; const keys = []; for(const k in o) keys.push(k); return keys.join(); });
check('label block', () => { let s = ''; done: { s += 'a'; break done; } return s; });
check('comma in for', () => { let s = ''; for(let i = 0, j = 5; i < j; ++i, --j) s += i + '' + j; return s; });

// The order of jobs and a timer, then the promise combinators. One timer is
// pending at a time, so the order never depends on two timers (tests/README).
const order = [];

Promise.resolve().then(() => order.push('micro1')).then(() => order.push('micro2'));
queueMicrotask(() => order.push('queued'));
(async () => { order.push('async start'); await null; order.push('async after await'); })();
order.push('sync');

setTimeout(() => {
    order.push('timeout');
    log('event order', order.join(', '));

    Promise.all([1, Promise.resolve(2)])
        .then((values) => {
            log('Promise.all', values.join());

            return Promise.allSettled([Promise.reject(new Error('x')), 1]);
        })
        .then((settled) => {
            log('allSettled', settled.map((s) => s.status).join());

            return Promise.any([Promise.reject(1), Promise.resolve('any')]);
        })
        .then((value) => {
            log('any', value);

            return Promise.race([new Promise(() => { /* INTENTIONALLY LEFT BLANK */ }), Promise.resolve('settled')]);
        })
        .then((value) => log('race', value));
}, 0);
