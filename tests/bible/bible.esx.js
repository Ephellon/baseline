// bible.esx.js
// The bible: one program that uses every part of baseline together, run before the
// other tests (tests\all.js). Each book below mixes several parts: the language, its
// built-ins, baseline's additions, and the helper folders (console, fetch, crypto,
// encoding, domparser, jsonl). So one part that breaks another shows here first: a
// fetch that leaves the console's groups wrong, or a decoder thrown off by a typed
// array's offset. The tests of each part then say where.
//
// Each check prints "ok" or "FAIL" and its label, and the last line counts them; a run
// with a failure ends with an error. tests\bible\run.js serves the web requests the
// bible makes, runs it under Node and under xscript, interpreted and compiled, and
// checks what each printed (tests\README.md).
//
// Node runs none of baseline's additions, so a line that uses one ends with a ref
// comment: two slashes, "ref:", and the same line in standard JavaScript, which Node's
// copy runs instead. A line that is only a ref comment runs only under Node, and a ref
// with nothing after it drops its line there.
//
// It runs under "use crypto", so its random bytes come from the secure generator, and
// the arithmetic behind them runs with everything else; Node ignores the flag. Its
// custom statements come from bible.bsl, beside it, which Node's copy doesn't load, so
// each line of a use that holds one of them ends with a ref.
"use crypto";
"use bible.bsl";

const SERVER = 'http://127.0.0.1:47917';

let passed = 0
    , failed = 0;

/*
 * ascii
 * Text with each character outside printable ASCII as a \uXXXX escape, so that every
 * console writes it the same.
 */
function ascii(text) {
    return text.replace(/[^\x20-\x7E]/g, (character, $$, $_) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));
}

// How show() writes each kind of value that is not an object.
const SHOWN = {
    'undefined': () => 'undefined'
    , 'boolean': (value) => String(value)
    , 'number': (value) => Object.is(value, -0) ? '-0' : String(value)
    , 'bigint': (value) => String(value) + 'n'
    , 'string': (value) => ascii(JSON.stringify(value))
    , 'symbol': (value) => ascii(String(value))
    , 'function': (value) => 'function ' + ascii(value.name)
};

/*
 * show
 * A value as text, written the same by every engine: what check() compares and prints.
 */
function show(value) {
    if(value === null)
        return 'null';

    if(typeof value !== 'object')
        return SHOWN[typeof value](value);

    if(Array.isArray(value))
        return '[' + value.map(show).join(', ') + ']';

    if(value instanceof Map)
        return 'Map {' + Array.from(value, ([key, item]) => show(key) + ' => ' + show(item)).join(', ') + '}';

    if(value instanceof Set)
        return 'Set {' + Array.from(value, show).join(', ') + '}';

    if(ArrayBuffer.isView(value) && !(value instanceof DataView))
        return value.constructor.name + ' [' + Array.from(value, show).join(', ') + ']';

    if(value instanceof Error)
        return value.name + ': ' + ascii(value.message);

    return '{' + Object.keys(value).map((key) => ascii(key) + ': ' + show(value[key])).join(', ') + '}';
}

/*
 * hex
 * Bytes as lower-case hexadecimal.
 */
function hex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/*
 * check
 * Prints whether `actual` is `wanted`, compared as show() writes them.
 */
function check(label, actual, wanted) {
    const got  = show(actual)
        , want = show(wanted);

    if(got === want) {
        ++passed;
        console.log('ok    ' + label);
    } else {
        ++failed;
        console.log('FAIL  ' + label + ': got ' + got + ', wanted ' + want);
    }
}

/*
 * thrown
 * The name of the error `run` throws, or "nothing".
 */
function thrown(run) {
    try {
        run();
    } catch(error) {
        return error?.name ?? typeof error;
    }

    return 'nothing';
}

/*
 * rejected
 * The name of the error `promise` rejects with, or "nothing".
 */
async function rejected(promise) {
    try {
        await promise;
    } catch(error) {
        return error?.name ?? typeof error;
    }

    return 'nothing';
}

const books = [];

/*
 * book
 * Adds a book of checks, which main() runs. Compiled code has no top-level await
 * (CONTRACT.md §5), so the books wait their turn there.
 */
function book(name, body) {
    books.push({ name, body });
}

/*
 * main
 * Runs each book inside a console group, then counts the checks. A book that throws
 * counts as a failure, and the books after it still run.
 */
async function main() {
    reading: for(const { name, body } of books) {
        console.group('== ' + name);

        try {
            await body();
        } catch(error) {
            ++failed;
            console.log('FAIL  ' + name + ' stopped: ' + ascii(String(error?.name) + ': ' + String(error?.message)));
        } finally {
            console.groupEnd();
        }
    } // :reading

    console.log('%d checks: %s', passed + failed, failed === 0 ? 'all passed' : failed + ' failed');

    if(failed > 0)
        throw new Error(failed + " of the bible's checks failed");
}

book('the console, with every kind of value', async () => {
    class Point {
        #hidden = 'not shown';
        static ORIGIN = new Point(0, 0);

        constructor(x, y) {
            this.x = x;
            this.y = y;
        }

        get length() {
            return Math.hypot(this.x, this.y);
        }
    }

    const loop  = { name: 'loop' }
        , shelf = new Map([['point', new Point(3, 4)], ['tags', new Set(['a', 'b'])]]);

    loop.self = loop;

    console.log(shelf);
    console.log([-0, , 3], { get size() { return 1; } }, Object.assign(Object.create(null), { key: 1 }));
    console.log(loop);
    console.log({ deep: { a: { b: { c: { d: 1 } } } }, big: 18446744073709551616n, tag: Symbol('tag') });
    console.log(new Uint8Array([1, 128, 255]), new Float64Array([0.5]));
    console.log('%s has %d items and %i%% of %o', 'the shelf', shelf.size, 99.9, { ok: true });
    console.log(Point.ORIGIN, new Point(3, 4).length);
    console.table([{ item: 'tea', cost: 2.25 }, { item: 'coffee', cost: 3.5, hot: true }]);
    console.count('books');
    console.count('books');
    console.countReset('books');
    console.count('books');
    console.group('nested');
    console.log('inside a nested group');
    console.dir({ a: { b: { c: 1 } } }, { depth: 0 });
    console.groupEnd();
    console.log('back in the book');

    check('a class instance keeps its private field to itself', Object.keys(new Point(1, 2)), ['x', 'y']);
    check('a getter through an instance', new Point(3, 4).length, 5);
    check('a static field made from its own class', Point.ORIGIN instanceof Point, true);
});

book('the language, in a tangle', async () => {
    const handlers = [];

    turns: for(let at = 0; at < 3; ++at)
        handlers.push(() => at * 10);

    check('each turn of a loop has its own binding', handlers.map((handler) => handler()), [0, 10, 20]);

    const settings = { retries: 0, name: '', nested: null };

    settings.retries ||= 3;
    settings.name ??= 'unused';
    settings.nested ??= { depth: 1 };
    settings.nested.depth &&= settings.nested.depth + 1;

    check('logical assignment', settings, { retries: 3, name: '', nested: { depth: 2 } });
    check('optional chains', [settings.missing?.deep.deeper, settings.nested?.['depth'], settings.run?.(), typeof settings.nested.toString?.()], [void null, 2, void null, 'string']);

    const base    = { greet() { return 'hello'; } }
        , derived = { __proto__: base, greet() { return super.greet() + ' again'; }, ['key' + 1]: 'computed', get both() { return this.key1 + '!'; } };

    check('an object literal with super, a computed key and a getter', [derived.greet(), derived.key1, derived.both], ['hello again', 'computed', 'computed!']);

    const describe = (name, { size = 'small', tags: [first = 'none', ...others] = [] } = {}, ...rest) => `${name}:${size}:${first}:${others.length}:${rest.length}`;

    check('parameters with defaults and patterns', [describe('a'), describe('b', { size: 'big', tags: ['x', 'y', 'z'] }, 1, 2)], ['a:small:none:0:0', 'b:big:x:2:2']);

    let kind;

    switch(true) {
        case settings.retries > 5: {
            kind = 'many'
        } break;

        case settings.retries > 1: {
            kind = 'some'
        } break;

        default: {
            kind = 'none'
        } break;
    }

    check('switch (true)', kind, 'some');
    check('typeof an undeclared name, and delete', [typeof notDeclaredAnywhere, delete settings.name, 'name' in settings], ['undefined', true, false]);
    check('spread into new and into calls', [new Date(...[2026, 0, 2]).getFullYear(), Math.max(...[1, 5, 3], ...new Set([9]))], [2026, 9]);
    check('exponents and the comma', [2 ** 3 ** 2, (1, 2), -(2 ** 2)], [512, 2, -4]);
    check('the registered symbols', [Symbol.for('bible') === Symbol.for('bible'), Symbol.keyFor(Symbol.for('bible')), Symbol('bible').description], [true, 'bible', 'bible']);
});

book('classes, private names and proxies', async () => {
    class Account {
        static #opened = 0;
        #cents = 0;

        static {
            Account.kind = 'account';
        }

        constructor(owner) {
            this.owner = owner;
            this.made  = new.target.name;
            ++Account.#opened;
        }

        static get opened() {
            return Account.#opened;
        }

        static holds(value) {
            return #cents in value;
        }

        get balance() {
            return this.#cents / 100;
        }

        deposit(cents) {
            this.#cents += cents;

            return this;
        }

        get [Symbol.toStringTag]() {
            return 'Account';
        }

        [Symbol.toPrimitive](hint) {
            return hint === 'number' ? this.#cents : this.owner + ': ' + this.balance.toFixed(2);
        }
    }

    class Savings extends Account {
        #rate;

        constructor(owner, rate) {
            super(owner);
            this.#rate = rate;
        }

        get balance() {
            return Math.round(super.balance * (1 + this.#rate) * 100) / 100;
        }
    }

    const plain   = new Account('Ada').deposit(1050)
        , savings = new Savings('Grace', 0.5).deposit(200);

    check('new.target in the base class', [plain.made, savings.made], ['Account', 'Savings']);
    check('a static private count', Account.opened, 2);
    check('a static block', Account.kind, 'account');
    check('super through a getter', savings.balance, 3);
    check('the three hints', [`${plain}`, +savings, plain + ''], ['Ada: 10.50', 200, 'Ada: 10.50']);
    check('toStringTag', Object.prototype.toString.call(savings), '[object Account]');
    check('#name in', [Account.holds(plain), Account.holds({})], [true, false]);

    const reads   = []
        , watched = new Proxy(plain, {
            get(target, key, receiver) {
                if(typeof key === 'string')
                    reads.push(key);

                return Reflect.get(target, key, receiver);
            }
            , has(target, key) {
                return key === 'secret' || Reflect.has(target, key);
            }
        });

    check('a proxy passes plain reads', watched.owner, 'Ada');
    check('a getter run on a proxy cannot read a private name', thrown(() => watched.balance), 'TypeError');
    check('what the proxy saw', reads, ['owner', 'balance']);
    check('a has trap', ['secret' in watched, 'owner' in watched, 'nothing' in watched], [true, true, false]);
    check('#name in a proxy', Account.holds(watched), false);
    check('Reflect.ownKeys', Reflect.ownKeys(savings), ['owner', 'made']);

    const registry = new WeakMap([[plain, 'first']])
        , held     = new WeakRef(savings);

    check('a WeakMap keyed by an instance', registry.get(plain), 'first');
    check('a WeakRef', held.deref() === savings, true);
    check('Object.entries leaves out accessors', Object.entries(plain), [['owner', 'Ada'], ['made', 'Account']]);
});

book('generators, iterators and collections', async () => {
    const steps = [];

    function* count(from, to) {
        try {
            counting: for(let at = from; at <= to; ++at)
                yield at;

            return 'done';
        } finally {
            steps.push('closed at ' + to);
        }
    }

    rows: for(const row of count(1, 3)) {
        columns: for(const column of count(1, 4)) {
            if(column === 2)
                continue rows;

            if(row === 3)
                break rows;

            steps.push(row + '.' + column);
        } // :columns
    } // :rows

    check('labeled loops close their generators in order', steps, ['1.1', 'closed at 4', '2.1', 'closed at 4', 'closed at 4', 'closed at 3']);

    const [first, , third = 'none', ...rest] = count(10, 14);

    check('destructuring a generator', [first, third, rest], [10, 12, [13, 14]]);
    check('iterator helpers', Iterator.from(count(1, 10)).filter((n) => n % 2 === 1).map((n) => n * n).drop(1).take(3).toArray(), [9, 25, 49]);
    check('flatMap and reduce on an iterator', count(1, 3).flatMap((n) => [n, -n]).reduce((sum, n) => sum + Math.abs(n), 0), 12);

    const june = new Set(['pay', 'rent', 'june'])
        , food = new Set(['food', 'pay']);

    check('the Set methods', [[...june.union(food)], [...june.intersection(food)], [...june.difference(food)], [...june.symmetricDifference(food)], june.isSubsetOf(june.union(food)), food.isDisjointFrom(new Set(['rent']))], [['pay', 'rent', 'june', 'food'], ['pay'], ['rent', 'june'], ['rent', 'june', 'food'], true, true]);

    const entries  = [{ kind: 'in', cents: 5 }, { kind: 'out', cents: 4 }, { kind: 'in', cents: 7 }]
        , byKind   = Object.groupBy(entries, (entry) => entry.kind)
        , byParity = Map.groupBy(entries, (entry) => entry.cents % 2 === 1);

    check('Object.groupBy', Object.keys(byKind).map((key) => key + ':' + byKind[key].length), ['in:2', 'out:1']);
    check('Map.groupBy', [...byParity].map(([odd, group]) => odd + ':' + group.length), ['true:2', 'false:1']);

    const prices = [3.5, 2.25, 4.75, 2.25];

    check('the copying methods', [prices.toSorted((a, b) => a - b), prices.toReversed().at(0), prices.with(1, 9), prices.toSpliced(1, 2)], [[2.25, 2.25, 3.5, 4.75], 2.25, [3.5, 9, 4.75, 2.25], [3.5, 2.25]]);
    check('the original is unchanged', prices, [3.5, 2.25, 4.75, 2.25]);
    check('findLast and the searches', [prices.findLast((price) => price < 3), prices.findLastIndex((price) => price > 4), prices.indexOf(2.25, 2), [NaN].includes(NaN), [NaN].indexOf(NaN)], [2.25, 2, 3, true, -1]);
    check('flat and fill', [[1, [2, [3, [4]]]].flat(2), new Array(3).fill(0).map((_, at) => at * at)], [[1, 2, 3, [4]], [0, 1, 4]]);
    check('a string iterates by code point', [...'a\u{1F600}b'].length, 3);

    const stock = new Map(Object.entries({ tea: 2, coffee: 5 }));

    stock.set('juice', 0).delete('tea');

    check('a Map and back', Object.fromEntries(stock), { coffee: 5, juice: 0 });
});

book('strings, regular expressions and JSON', async () => {
    const line    = 'Coffee $3.50, Tea $2.25, Juice $4.75'
        , pattern = /(?<item>[A-Z][a-z]+) \$(?<dollars>\d+)\.(?<cents>\d\d)/g;

    check('matchAll with named groups', [...line.matchAll(pattern)].map((match) => match.groups.item + '=' + (Number(match.groups.dollars) * 100 + Number(match.groups.cents))), ['Coffee=350', 'Tea=225', 'Juice=475']);
    check('replace with named groups', 'Coffee $3.50'.replace(/\$(?<d>\d+)\.(?<c>\d+)/, '$<c> cents and $<d> dollars'), 'Coffee 50 cents and 3 dollars');
    check('replaceAll with a function', line.replaceAll(/\$(\d+\.\d+)/g, (_, amount, offset) => '[' + amount + '@' + offset + ']'), 'Coffee [3.50@7], Tea [2.25@18], Juice [4.75@31]');
    check('lookbehind and lookahead', line.match(/(?<=\$)\d+(?=\.)/g), ['3', '2', '4']);
    check('the s flag and a named backreference', [/<b>(?<inner>.+)<\/b>/s.exec('<b>two\nlines</b>').groups.inner, /(?<quote>['"]).*?\k<quote>/.exec('say "hi" now')[0], String(/a.c/gs), /x/s.dotAll], ['two\nlines', '"hi"', '/a.c/gs', true]);
    check('Unicode properties', ['Caf\xE9 \u{2603} \u{1F600}'.match(/\p{L}+/gu), /^\p{Emoji_Presentation}$/u.test('\u{1F600}')], [['Caf\xE9'], true]);
    check('case-insensitive Greek, Romanian and Deseret', [/σ/i.test('ς'), /ΣΑΣ/i.exec('σας')?.[0], 'Ș'.search(/ș/i), /(.)\1/i.test('σς'), /\u{10400}/iu.test('\u{10428}')], [true, 'σας', 0, true, true]);
    check('a class with set subtraction', [/^[\p{L}--[a-z]]+$/v.test('ABC'), /^[\p{L}--[a-z]]+$/v.test('AbC')], [true, false]);

    const tokens = []
        , lexer  = /\s*(\d+|[-+*/()])/y;

    let match;

    tokens: while((match = lexer.exec('12 + 3*(4 - 1)')) !== null)
        tokens.push(match[1]);

    check('a sticky tokenizer', tokens.join(' '), '12 + 3 * ( 4 - 1 )');
    check('it stopped where it failed', lexer.lastIndex, 0);
    check('match indices', /(?<year>\d{4})/d.exec('in 2026').indices.groups.year, [3, 7]);

    const tag = (strings, ...values) => strings.raw.map((raw, at) => raw + (at < values.length ? '<' + values[at] + '>' : '')).join('');

    check('a tagged template sees the raw text', tag`a\n${1}b\t${'two'}c`, 'a\\n<1>b\\t<two>c');
    check('String.raw', String.raw`C:\new\table${'!'}`, 'C:\\new\\table!');

    const accent = String.fromCharCode(0x301)
        , broken = 'a' + String.fromCharCode(0xD800) + 'b';

    check('normalize', [('Cafe' + accent).normalize('NFC') === 'Caf\xE9', '\xE9'.normalize('NFD').length], [true, 2]);
    check('well-formed strings', [broken.isWellFormed(), broken.toWellFormed()], [false, 'a' + String.fromCharCode(0xFFFD) + 'b']);
    check('code points', [String.fromCodePoint(0x1F600).length, String.fromCodePoint(0x1F600).codePointAt(0), '\u{1F600}'.at(-1) === String.fromCharCode(0xDE00)], [2, 128512, true]);
    check('padding and the rest', ['7'.padStart(3, '0'), 'ab'.padEnd(5, '-+'), 'hello'.at(-1), '-'.repeat(3), '  x  '.trimEnd() + '|', 'a1b22c333d'.split(/\d+/, 3)], ['007', 'ab-+-', 'o', '---', '  x|', ['a', 'b', 'c']]);
    check('RegExp.escape', [RegExp.escape('1.5*x'), new RegExp(RegExp.escape('1.5*x')).test('a 1.5*x')], ['\\x31\\.5\\*x', true]);

    const visited = []
        , revived = JSON.parse('{"a":[1,{"b":2}],"c":"3"}', function(key, value) {
            visited.push(key);

            return typeof value === 'number' ? value * 10 : value;
        });

    check('a reviver, and the order it saw the keys', [revived, visited], [{ a: [10, { b: 20 }], c: '3' }, ['0', 'b', '1', 'a', 'c', '']]);
    check('stringify with a list of keys, and a lone surrogate', [JSON.stringify({ b: 1, a: 2, c: 3 }, ['a', 'b']), JSON.stringify(String.fromCharCode(0xDEAD))], ['{"a":2,"b":1}', '"\\udead"']);

    const when = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));

    check('stringify with a Date, holes and an indent', JSON.stringify({ when, list: [void null, () => 1, NaN], skip: void null, nested: { b: 2, a: 1 } }, null, 1), '{\n "when": "2026-01-02T03:04:05.000Z",\n "list": [\n  null,\n  null,\n  null\n ],\n "nested": {\n  "b": 2,\n  "a": 1\n }\n}');
});

book('numbers, BigInts and binary data', async () => {
    const buffer = new ArrayBuffer(16)
        , view   = new DataView(buffer, 4, 12)
        , bytes  = new Uint8Array(buffer);

    view.setFloat64(0, Math.PI, true);
    view.setUint16(8, 0xBEEF);
    view.setInt8(10, -2);

    check('a DataView writes at its offset', hex(bytes), '00000000182d4454fb210940beeffe00');

    view.setBigUint64(0, 0xFFFFFFFFFFFFFFFEn);

    check('a 64-bit field read both ways', [view.getBigInt64(0), view.getBigUint64(0), view.getUint8(7)], [BigInt(-2), 18446744073709551614n, 0xFE]);

    const whole  = new Uint16Array([1, 2, 3, 4])
        , middle = whole.subarray(1, 3)
        , copy   = whole.slice(2);

    middle[0] = 20;
    copy[0]   = 30;

    check('a subarray shares, a slice copies', [[...whole], [...copy], middle.byteOffset], [[1, 20, 3, 4], [30, 4], 2]);
    check('a clamped array rounds half to even', [...Uint8ClampedArray.from([300, -5, 1.5, 2.5])], [255, 0, 2, 2]);
    check('float32 and float16', [new Float32Array([0.1])[0], new Float16Array([1.337])[0], Math.f16round(65520)], [0.10000000149011612, 1.3369140625, Infinity]);

    const shared = new Int32Array(new SharedArrayBuffer(8));

    Atomics.add(shared, 0, 5);
    Atomics.sub(shared, 0, 2);

    check('Atomics', [Atomics.load(shared, 0), Atomics.compareExchange(shared, 1, 0, 9), shared[1]], [3, 0, 9]);
    check('numbers as text', [(1.005).toFixed(2), (255).toString(16), (0.5).toString(2), (1e21).toString(), (123.456).toPrecision(4), (0.00001).toExponential(1)], ['1.00', 'ff', '0.1', '1e+21', '123.5', '1.0e-5']);
    check('the edges of numbers', [Number.MAX_SAFE_INTEGER + 2, 2 ** -1, Math.sign(-0), Math.trunc(-4.7), Number.parseFloat('3.14abc'), parseInt('0x1F'), 1_000_000], [9007199254740992, 0.5, -0, -4, 3.14, 31, 1000000]);
    check('Math', [Math.hypot(3, 4), Math.clz32(1), Math.imul(0xFFFFFFFF, 5), Math.cbrt(27), Math.log2(8), Math.max(), Math.min(-0, 0)], [5, 31, -5, 3, 3, -Infinity, -0]);
    check('radix-36 and radix fractions', [0_bible, 0x1.8, 0b0.01], [19330610, 1.5, 0.25]); // ref: check('radix-36 and radix fractions', [parseInt('bible', 36), 1.5, 0.25], [19330610, 1.5, 0.25]);

    const factor ~= 2n ** 70n; // ref: const factor = 2n ** 70n;
    const parts  ~= [factor / 3n, factor % 3n, -factor >> 60n, factor > 10n ** 21n]; // ref: const parts  = [factor / 3n, factor % 3n, -factor >> 60n, factor > 10n ** 21n];

    check('BigInt arithmetic after ~=', parts, [393530540239137101141n, 1n, BigInt(-1024), true]);

    const sizes = { kib ~: 2n ** 10n, ['mi' + 'b'] ~: factor >> 50n, plain: 7 }; // ref: const sizes = { kib: 2n ** 10n, ['mi' + 'b']: factor >> 50n, plain: 7 };

    check('BigInt arithmetic after ~:', [sizes.kib, sizes.mib, sizes.plain], [1024n, 1048576n, 7]);
    check('BigInt conversions', [BigInt.asUintN(8, 257n), BigInt.asIntN(8, 255n), BigInt('0x1f'), (255n).toString(2), typeof factor], [1n, BigInt(-1), 31n, '11111111', 'bigint']);
    check('a BigInt beside a Number', thrown(() => { const mixed ~= 1n + 1; }), 'TypeError'); // ref: check('a BigInt beside a Number', thrown(() => { const mixed = 1n + 1; }), 'TypeError');
});

book('promises, timers and the order of things', async () => {
    const order  = []
        , timers = new Promise((resolve) => {
            setTimeout(() => {
                order.push('timer 1');
                setTimeout(() => {
                    order.push('timer 2');
                    resolve();
                }, 5);
            }, 0);
        });

    queueMicrotask(() => order.push('microtask'));
    Promise.resolve().then(() => order.push('then')).then(() => order.push('then then'));
    (async () => {
        order.push('async start');
        await null;
        order.push('async after await');
    })();
    order.push('sync');

    const cancelled = setTimeout(() => order.push('cancelled'), 0);

    clearTimeout(cancelled);
    await timers;

    check('jobs before timers, in order', order, ['async start', 'sync', 'microtask', 'then', 'async after await', 'then then', 'timer 1', 'timer 2']);

    const ticks = await new Promise((resolve) => {
        let count = 0;

        const interval = setInterval(() => {
            if(++count === 3) {
                clearInterval(interval);
                resolve(count);
            }
        }, 1);
    });

    check('an interval, cleared', ticks, 3);

    const { promise, resolve } = Promise.withResolvers();

    setTimeout(resolve, 1, 'late');

    const settled  = await Promise.allSettled([promise, Promise.reject(new RangeError('no')), 3])
        , anyError = await Promise.any([Promise.reject(new Error('a')), Promise.reject(new Error('b'))]).catch((error) => error);

    check('allSettled', settled.map((result) => result.status + ':' + (result.value ?? result.reason.name)), ['fulfilled:late', 'rejected:RangeError', 'fulfilled:3']);
    check('any rejects with an AggregateError', [anyError.name, anyError.errors.map((error) => error.message)], ['AggregateError', ['a', 'b']]);
    check('race', await Promise.race([new Promise(() => { /* INTENTIONALLY LEFT BLANK */ }), Promise.resolve('fast')]), 'fast');
    check('Promise.try', await Promise.try(() => { throw new TypeError("at once"); }).catch((error) => error.name), 'TypeError');

    async function* feed() {
        yield* [1, 2];
        yield await new Promise((settle) => setTimeout(settle, 1, 3));
        yield Promise.resolve(4);
    }

    const fed = [];

    feeding: for await(const value of feed())
        fed.push(value);

    check('an async generator', fed, [1, 2, 3, 4]);

    const wrapped = new Error('outer', { cause: new TypeError('inner') });

    check('an error with a cause', [wrapped.cause.name, 'cause' in new Error('x'), Object.keys(wrapped)], ['TypeError', false, []]);

    const disposed = [];

    disposing: {
        using first  = { [Symbol.dispose]() { disposed.push('first'); } };
        using second = { [Symbol.dispose]() { disposed.push('second'); } };

        disposed.push('body');
    } // :disposing

    check('using disposes in reverse', disposed, ['body', 'second', 'first']);

    const stack = new DisposableStack();

    stack.defer(() => disposed.push('deferred'));
    stack.use({ [Symbol.dispose]() { disposed.push('used'); } });
    stack.dispose();

    check('a DisposableStack', [disposed.slice(3), stack.disposed], [['used', 'deferred'], true]);
    check('a throw from a dispose is suppressed', thrown(() => {
        using broken = { [Symbol.dispose]() { throw new RangeError("in dispose"); } };

        throw new TypeError("in the body");
    }), 'SuppressedError');

    const later = [];

    await (async () => {
        await using closing = {
            async [Symbol.asyncDispose]() {
                await null;
                later.push('disposed');
            }
        };

        later.push('body');
    })();

    check('await using', later, ['body', 'disposed']);
});

book('encoding, base64 and crypto', async () => {
    const text    = 'Caf\xE9 \u{2603} \u{1F600}'
        , encoded = new TextEncoder().encode(text)
        , room    = new Uint8Array(6)
        , into    = new TextEncoder().encodeInto(text, room);

    check('TextEncoder', hex(encoded), '436166c3a920e2988320f09f9880');
    check('encodeInto stops before a character that does not fit', [into.read, into.written, hex(room)], [5, 6, '436166c3a920']);

    const decoder = new TextDecoder()
        , pieces  = [encoded.subarray(0, 4), encoded.subarray(4, 12), encoded.subarray(12)];

    check('a decoder streams across split characters', pieces.map((piece) => decoder.decode(piece, { stream: true })).join('') + decoder.decode() === text, true);
    check('a fatal decoder', thrown(() => new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0xC3, 0x28]))), 'TypeError');
    check('the replacement character', new TextDecoder().decode(new Uint8Array([0x61, 0xFF, 0x62])), 'a' + String.fromCharCode(0xFFFD) + 'b');
    check('a BOM is dropped unless asked', [new TextDecoder().decode(new Uint8Array([0xEF, 0xBB, 0xBF, 0x41])), new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array([0xEF, 0xBB, 0xBF, 0x41])).length], ['A', 2]);
    check('UTF-16 and windows-1252', [new TextDecoder('utf-16le').decode(new Uint8Array([0x3D, 0xD8, 0x00, 0xDE])) === '\u{1F600}', new TextDecoder('windows-1252').decode(new Uint8Array([0x80, 0x41])) === '\u{20AC}A', new TextDecoder('latin1').encoding], [true, true, 'windows-1252']);

    const base64 = btoa(String.fromCharCode(...encoded));

    check('btoa of UTF-8 bytes', base64, 'Q2Fmw6kg4piDIPCfmIA=');
    check('atob back', Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)).join() === encoded.join(), true);
    check('btoa refuses a wide character', thrown(() => btoa('\u{100}')), 'InvalidCharacterError');
    check('atob skips spaces and refuses bad padding', [atob(' QU JD '), thrown(() => atob('QQ=A'))], ['ABC', 'InvalidCharacterError']);

    const pool = new Uint8Array(16)
        , view = new Uint8Array(pool.buffer, 4, 8);

    check('getRandomValues returns its view', crypto.getRandomValues(view) === view, true);
    check('and fills only the view', [[...pool.subarray(0, 4), ...pool.subarray(12)].every((byte) => byte === 0), view.some((byte) => byte !== 0)], [true, true]);
    check('a request too large', thrown(() => crypto.getRandomValues(new Uint8Array(65537))), 'QuotaExceededError');
    check('a float array refused', thrown(() => crypto.getRandomValues(new Float32Array(1))), 'TypeMismatchError');
    check('randomUUID', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(crypto.randomUUID()), true);
    check('"use crypto": the folder took the seed', baseline.secureSeed(), null); // ref: check('"use crypto": the folder took the seed', null, null);

    const accented = await crypto.subtle.digest('SHA-256', new DataView(encoded.buffer, encoded.byteOffset + 3, 2));

    check('SHA-256 of a view into a buffer', hex(new Uint8Array(accented)), '4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c');

    const key       = await crypto.subtle.importKey('raw', new TextEncoder().encode('key'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
        , signature = await crypto.subtle.sign('HMAC', key, encoded);

    check('HMAC-SHA-256', hex(new Uint8Array(signature)), '30f7d4bb5576a4d09af8c5f04a8bdbbe4c689efc7eddd97fbb5578f4ce049de4');
    check('verify', [await crypto.subtle.verify('HMAC', key, signature, encoded), await crypto.subtle.verify('HMAC', key, signature, encoded.subarray(1))], [true, false]);

    const aes    = await crypto.subtle.importKey('raw', Uint8Array.from({ length: 16 }, (_, at) => at), 'AES-GCM', true, ['encrypt', 'decrypt'])
        , iv     = new Uint8Array(12).fill(7)
        , sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoded.subarray(0, 3) }, aes, encoded);

    check('AES-GCM seals', [sealed.byteLength, hex(new Uint8Array(sealed))], [30, 'd22d321ec89b22a1746bd25c8739c867f2aedb14a6649ee938dface6b248']);
    check('and opens', new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoded.subarray(0, 3) }, aes, sealed)) === text, true);

    const tampered = new Uint8Array(sealed);

    tampered[0] ^= 1;

    check('a changed byte is refused', await rejected(crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoded.subarray(0, 3) }, aes, tampered)), 'OperationError');

    const exported = await crypto.subtle.exportKey('jwk', aes);

    check('a JSON Web Key', [exported.kty, exported.alg, exported.k, exported.key_ops], ['oct', 'A128GCM', 'AAECAwQFBgcICQoLDA0ODw', ['encrypt', 'decrypt']]);

    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode('password'), 'PBKDF2', false, ['deriveBits'])
        , bits     = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode('salt'), iterations: 2, hash: 'SHA-1' }, material, 160);

    check('PBKDF2 (RFC 6070)', hex(new Uint8Array(bits)), 'ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957');

    // RFC 8032's first Ed25519 public key, through its formats: DER and base64url only,
    // since the curve's arithmetic would take minutes interpreted.
    const edwards  = Uint8Array.from('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a'.match(/../g), (pair) => parseInt(pair, 16))
        , verifier = await crypto.subtle.importKey('raw', edwards, 'Ed25519', true, ['verify'])
        , spki     = new Uint8Array(await crypto.subtle.exportKey('spki', verifier))
        , again    = await crypto.subtle.importKey('spki', spki, { name: 'Ed25519' }, true, ['verify']);

    check('an Ed25519 public key in DER', hex(spki.subarray(0, 12)), '302a300506032b6570032100');
    check('and back, as a JWK', [(await crypto.subtle.exportKey('jwk', again)).x, again.type, again.usages], ['11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo', 'public', ['verify']]);
    check('a public key cannot sign', await rejected(crypto.subtle.importKey('raw', edwards, 'Ed25519', true, ['sign'])), 'SyntaxError');

    // RFC 6979's P-256 public key, a point checked on its curve: a few multiplications.
    const point = Uint8Array.from(('04' + '60fed4ba255a9d31c961eb74c6356d68c049b8923b61fa6ce669622e60f29fb6' + '7903fe1008b8bc99a41ae9e95628bc64f2f1b20c2d7e9f5177a3c294d4462299').match(/../g), (pair) => parseInt(pair, 16))
        , nist  = await crypto.subtle.importKey('raw', point, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);

    check('a P-256 public key, as a JWK', [(await crypto.subtle.exportKey('jwk', nist)).y, nist.algorithm.namedCurve], ['eQP-EAi4vJmkGunpVii8ZPLxsgwtfp9Rd6PClNRGIpk', 'P-256']);
    check('a point off the curve', await rejected(crypto.subtle.importKey('raw', point.map((byte, at) => at === 64 ? byte ^ 1 : byte), { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify'])), 'DataError');

    // An RSA public key of 1024 bits, from a JWK to DER: no powers taken.
    const modulus = 'vVpGfvTJa03FMqEtr39NsVA8s8lLo7CP6-CFT5BDayHCsleLVTqx2hwIklM-fL7SywNYQi8u1VseCyMv6OKPbq75uyWy2fmr7U1kv6kF_nlNuBIae9TZGXWlUETDSXxOxEokWC1he7eB1_WD5m3RjWizydmYbfwaax3m0SEat10'
        , rsa     = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: modulus, e: 'AQAB' }, { name: 'RSA-PSS', hash: 'SHA-256' }, true, ['verify'])
        , rsaSpki = new Uint8Array(await crypto.subtle.exportKey('spki', rsa));

    check('an RSA public key', [rsa.algorithm.modulusLength, Array.from(rsa.algorithm.publicExponent), (await crypto.subtle.exportKey('jwk', rsa)).alg], [1024, [1, 0, 1], 'PS256']);
    check('in DER', [rsaSpki.length, hex(rsaSpki.subarray(0, 8))], [162, '30819f300d06092a']);
});

book('fetch, with JSON, streams and the console', async () => {
    console.group('requests');

    const response = await fetch(SERVER + '/ledger.json');

    console.log('fetched the ledger: %d %s', response.status, response.headers.get('content-type'));

    const copy    = response.clone()
        , reviver = (key, value) => key === 'amount' ? Math.round(Number(value) * 100) : key === 'big' ? BigInt(value) : key === 'opened' ? new Date(value) : value
        , ledger  = JSON.parse(await response.text(), reviver);

    console.log('still in the group after an await');
    console.groupEnd();

    class Entry {
        static #seen = new Set();

        constructor({ id, kind, amount, tags = [] }) {
            if(Entry.#seen.has(id))
                throw new Error("twice: " + id);

            Entry.#seen.add(id);
            Object.assign(this, { id, kind, cents: kind === 'deposit' ? amount : -amount, tags });
        }
    }

    const entries = ledger.entries.map((data) => new Entry(data));

    console.table(entries, ['id', 'cents']);

    check('JSON through a reviver into classes', entries.map((entry) => entry.cents), [12050, -2025, 75, -10000]);
    check('the reviver made a BigInt and a Date', [typeof ledger.big, ledger.opened.getUTCHours(), ledger.opened.toISOString()], ['bigint', 3, '2026-01-02T03:04:05.000Z']);

    const lines = JSONL.stringify(ledger.entries.map(({ id, kind }) => ({ id, kind })));

    check('the entries as JSON Lines, and back through CRLF', [lines.split('\n').length - 1, JSONL.parse(lines.replace(/\n/g, '\r\n')).map((line) => line.id).join() === entries.map((entry) => entry.id).join(), thrown(() => JSONL.parse(lines + '{oops}'))], [4, true, 'SyntaxError']);

    const reader = copy.body.getReader()
        , chunks = [];

    reading: for(let part = await reader.read(); !part.done; part = await reader.read())
        chunks.push(...part.value);

    check('the clone streams the same body', JSON.parse(new TextDecoder().decode(new Uint8Array(chunks))).owner, 'Ada Lovelace');
    check('a used body cannot be read again', await rejected(response.text()), 'TypeError');

    const posted = await fetch(SERVER + '/echo', {
            method: 'post'
            , headers: { 'Content-Type': 'application/json', 'X-Test': 'bible' }
            , body: JSON.stringify({ total: entries.reduce((sum, entry) => sum + entry.cents, 0) })
        })
        , echo   = await posted.json();

    check('a POST and its echo', [echo.method, echo.type, echo.test, echo.body], ['POST', 'application/json', 'bible', '{"total":100}']);

    const bytes  = new Uint8Array(await (await fetch(SERVER + '/bytes')).arrayBuffer())
        , local  = Uint8Array.from({ length: 256 }, (_, at) => at)
        , hashes = await Promise.all([crypto.subtle.digest('SHA-256', bytes), crypto.subtle.digest('SHA-256', local)]);

    check('bytes from the network hash as bytes made here', [bytes.length, hex(new Uint8Array(hashes[0])) === hex(new Uint8Array(hashes[1]))], [256, true]);

    const missing = await fetch(SERVER + '/status?code=404')
        , moved   = await fetch(SERVER + '/redirect');

    check('a 404 is a response', [missing.ok, missing.status, await missing.text()], [false, 404, 'status 404']);
    check('a redirect is followed', [moved.redirected, moved.url.endsWith('/ledger.json'), moved.status], [true, true, 200]);

    const headers = new Headers({ 'X-B': '2', 'x-a': '1' });

    headers.append('X-A', 'again');

    check('Headers sort and combine', [...headers], [['x-a', '1, again'], ['x-b', '2']]);
    check('a Request upper-cases its method', new Request(SERVER + '/echo', { method: 'post' }).method, 'POST');
    check('a GET with a body is refused', thrown(() => new Request(SERVER, { body: 'x' })), 'TypeError');

    const made = new Response(JSON.stringify({ ok: 1 }), { status: 201, headers: { 'Content-Type': 'application/json' } });

    check('a Response made here', [made.status, made.ok, (await made.json()).ok], [201, true, 1]);
    check('Response.json', await Response.json({ a: [1] }).text(), '{"a":[1]}');

    const during = []
        , timer  = new Promise((resolve) => setTimeout(() => {
            during.push('timer');
            resolve();
        }, 10))
        , slow   = fetch(SERVER + '/slow').then((answer) => answer.text()).then((body) => during.push(body));

    await Promise.all([timer, slow]);

    check('a timer runs while a request waits', during, ['timer', 'slow']);
    console.log('the console still writes after %d requests', 7);
});

book('documents, from the web to XML and back', async () => {
    const html = await (await fetch(SERVER + '/page.html')).text()
        , page = new DOMParser().parseFromString(html, 'text/html')
        , rows = page.querySelectorAll('#prices > tbody > tr[data-price]:not(.sold)');

    check('the title, its entity decoded', page.title, 'Price list & notes');
    check('text outside ASCII through fetch and the parser', page.querySelector('h1').textContent, 'Caf\xE9 menu');
    check('the parser adds a tbody, and selectors find the rows', rows.map((row) => row.getAttribute('data-price')), ['3.50', '4.75']);
    check('text with entities', rows.at(-1).firstElementChild.textContent, 'Juice <fresh>');
    check('a child selector and closest', [page.querySelectorAll('ul > li')[1].textContent, page.querySelector('td').closest('table').id], ['two', 'prices']);
    check('sibling combinators and :nth-child', [page.querySelector('tr.hot + tr').getAttribute('data-price'), page.querySelectorAll('tr:first-child ~ tr').length, page.querySelector('li:nth-child(2n+1 of li):last-child').textContent], ['2.25', 2, 'three']);
    check(':has, :is and :where', [page.querySelectorAll(':is(h1, p):has(br)').length, page.querySelector('tbody:has(> .cold)').parentNode.id, page.querySelectorAll(':where(ul, table) :last-child').length], [1, 'prices', 6]);
    check('an attribute value in any case', page.querySelector('[class~=SOLD i]').firstElementChild.textContent, 'Tea');
    check('a pre drops its first line break', page.querySelector('pre').textContent, '  kept spaces');
    check('a script is raw text', page.querySelector('script').textContent, 'if (a < b && c > d) { note("</p>"); }');
    check('prices from the page', rows.map((row) => Number(row.lastElementChild.textContent)).reduce((sum, price) => sum + price, 0), 8.25);
    check('innerHTML writes void elements', page.querySelector('p').innerHTML, 'Snow: \u{2603}<br>Total: <b>10.50</b>');

    const inventory = new DOMParser().parseFromString('<?xml version="1.0"?><inventory xmlns="urn:shop"/>', 'application/xml');

    items: for(const row of rows) {
        const item = inventory.createElementNS('urn:shop', 'item');

        item.setAttribute('price', row.getAttribute('data-price'));
        item.setAttribute('note', 'a "quoted" <note> & more');
        item.textContent = row.firstElementChild.textContent;
        inventory.documentElement.appendChild(item);
    } // :items

    const xml = new XMLSerializer().serializeToString(inventory);

    console.log(xml);

    check('XML made from the page, as a browser writes it', xml, '<?xml version="1.0"?><inventory xmlns="urn:shop"><item price="3.50" note="a &quot;quoted&quot; &lt;note&gt; &amp; more">Coffee</item><item price="4.75" note="a &quot;quoted&quot; &lt;note&gt; &amp; more">Juice &lt;fresh&gt;</item></inventory>');
    check('the XML hashes the same everywhere', hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xml)))), '9edcb0f0d649eb079725abb97cb9aedc0bb012ccd6b8d092cdb2e488668a3a72');
    check('bad XML gives a parsererror', new DOMParser().parseFromString('<a><b></a>', 'application/xml').getElementsByTagName('parsererror').length > 0, true);
});

book("baseline's additions, mixed with the rest", async () => {
    const owner = SERVER + '/ledger.json' |> await fetch(%) |> await %.json() |> %.owner; // ref: const owner = (await (await fetch(SERVER + '/ledger.json')).json()).owner;
    const ledger = await (await fetch(SERVER + '/ledger.json')).json();
    const cents = ledger.entries |> %.map((entry) => Math.round(Number(entry.amount) * 100)) |> %.reduce((sum, value) => sum + value, 0); // ref: const cents = ledger.entries.map((entry) => Math.round(Number(entry.amount) * 100)).reduce((sum, value) => sum + value, 0);

    check('pipes through fetch and JSON', [owner, cents], ['Ada Lovelace', 24150]);

    const big     = BigInt(ledger.big);
    const tripled ~= big * 3n + BigInt(cents); // ref: const tripled = big * 3n + BigInt(cents);
    const ratio   ~= big / 0n catch -1n; // ref: const ratio = (() => { try { return big / 0n; } catch { return -1n; } })();

    check('~= with a BigInt from the web, and a catch', [tripled, ratio], [370370367037037036703703727820n, BigInt(-1)]);

    const parsed  = JSON.parse('{bad') catch 'fallback'; // ref: const parsed = (() => { try { return JSON.parse('{bad'); } catch { return 'fallback'; } })();
    const notJson = await (await fetch(SERVER + '/status?code=404')).json() catch null; // ref: const notJson = await (async () => { try { return await (await fetch(SERVER + '/status?code=404')).json(); } catch { return null; } })();

    check('the catch operator, plain and awaited', [parsed, notJson], ['fallback', null]);

    const folder = @"C:\Users\new\table"; // ref: const folder = "C:\\Users\\new\\table";
    const quoted = @'it''s'; // ref: const quoted = "it's";

    check('raw strings', [folder.split('\\'), quoted], [['C:', 'Users', 'new', 'table'], "it's"]);

    let words = '  Ada Lovelace  ';

    words .= trim(); // ref: words = words.trim();
    words .= split(' '); // ref: words = words.split(' ');

    check('.= on a string, then on an array', words, ['Ada', 'Lovelace']);

    enum Kind { Deposit = 'deposit', Withdrawal = 'withdrawal' } // ref: const Kind = Object.freeze({ __proto__: null, Deposit: 'deposit', Withdrawal: 'withdrawal', *[Symbol.iterator]() { for(const name of Object.keys(this)) yield [name, this[name]]; } });
    enum Step { Start, Stop, Skip = Stop + 10 } // ref: const Step = Object.freeze({ __proto__: null, Start: 0, Stop: 1, Skip: 11 });

    check('an enum of the kinds in the ledger', [ledger.entries.filter((entry) => entry.kind === Kind.Deposit).length, [...Kind].map(([name]) => name), Object.isFrozen(Kind), [Step.Stop, Step.Skip]], [2, ['Deposit', 'Withdrawal'], true, [1, 11]]);

    const need = (value) => value ?? throw new TypeError("needed"); // ref: const need = (value) => value ?? (() => { throw new TypeError("needed"); })();

    check('a throw expression', [need(0), thrown(() => need(null))], [0, 'TypeError']);

    const calls = [];

    function logged(method, context) {
        return function(...args) {
            calls.push(context.kind + ' ' + String(context.name) + '(' + args.join() + ')');

            return method.apply(this, args);
        };
    }

    class Teller {
        #cash = 0;

        @logged // ref:
        pay(amount) {
            this.#cash += amount;

            return this.#cash;
        }
    }

    // ref: Teller.prototype.pay = logged(Teller.prototype.pay, { kind: 'method', name: 'pay' });

    const teller = new Teller();

    check('a decorated method keeps its private name', [teller.pay(5), teller.pay(7)], [5, 12]);
    check('the decorator saw each call', calls, ['method pay(5)', 'method pay(7)']);

    let deposits = 0;

    forKind(entry of ledger.entries where Kind.Deposit) { // ref: for(const entry of ledger.entries) if(entry.kind === Kind.Deposit) {
        if(entry.amount === '0.75')
            continue;

        deposits += inCents(entry.amount); // ref: deposits += Math.round(Number(entry.amount) * 100);
    }

    check('a custom loop of an enum\'s kind, with a get inside it', [deposits, ledger.entries.map((entry) => inCents(entry.amount))], [12050, [12050, 2025, 75, 10000]]); // ref: check('a custom loop of an enum\'s kind, with a get inside it', [deposits, ledger.entries.map((entry) => Math.round(Number(entry.amount) * 100))], [12050, [12050, 2025, 75, 10000]]);
    check('a custom statement checks a slot when it runs', thrown(() => { forKind(entry of ledger.owner where Kind.Deposit) console.log(entry); }), 'TypeError'); // ref: check('a custom statement checks a slot when it runs', thrown(() => { if(!Array.isArray(ledger.owner)) throw new TypeError('forKind: list must be an array'); }), 'TypeError');

    const owners = [];

    grouped('custom statements') { // ref: console.group('custom statements'); try {
        fetched(json from SERVER + '/ledger.json') { // ref: await (async () => { const json = await fetch(SERVER + '/ledger.json').then((response) => response.json());
            owners.push(json.owner |> %.split(' ') |> %[0]); // ref: owners.push(json.owner.split(' ')[0]);
            console.log('the owner, fetched: %s', json.owner);
        } // ref: })();
    } // ref: } finally { console.groupEnd(); }

    check('an awaited statement inside a group, with a pipe', owners, ['Ada']);
});

book('everything at once', async () => {
    async function* documents(...paths) {
        paths: for(const path of paths) {
            const response = await fetch(SERVER + path);

            yield { path, type: response.headers.get('content-type'), text: await response.text() };
        } // :paths
    }

    const report = new Map();

    pages: for await(const { path, type, text } of documents('/ledger.json', '/page.html')) {
        console.group(path);

        const amounts = type.startsWith('application/json')
            ? JSON.parse(text).entries.map((entry) => entry.amount)
            : [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('[data-price]')].map((row) => row.getAttribute('data-price'));
        const cents   = amounts.values().map((amount) => Math.round(Number(amount) * 100)).toArray();
        const sum    ~= cents.reduce((total, value) => total + BigInt(value), 0n); // ref: const sum = cents.reduce((total, value) => total + BigInt(value), 0n);
        const digest  = hex(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(cents.join())))).slice(0, 8);

        report.set(path, { count: cents.length, sum, digest, encoded: btoa(String(sum)) });
        console.log('%s: %d values, %s in all', path, cents.length, String(sum));
        console.groupEnd();
    } // :pages

    check('JSON and HTML through one pipeline', [...report.values()].map(({ count, sum, encoded }) => count + '/' + sum + '/' + encoded), ['4/24150/MjQxNTA=', '3/1050/MTA1MA==']);

    const summary = JSON.stringify([...report], (key, value) => typeof value === 'bigint' ? value.toString() + 'n' : value);

    check('a fingerprint of the run', hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(summary)))), 'f17b20d119c04fa1fc81970ed4e8086bc0affb81f1727316352261dac447e5b1');
});

main();
