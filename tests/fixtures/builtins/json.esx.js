// JSON (§25.5) and Date.prototype.toISOString / toJSON (§21.4.4.36-37).

const value = { text: 'quote " backslash \\ tab \t line \n', number: -1.5e3, nested: [1, null, true, { deep: 'x' }], empty: {}, list: [] };
const text = JSON.stringify(value);
log(text);
log(JSON.stringify(JSON.parse(text)) === text, JSON.parse(text).nested[3].deep);

// What stringify leaves out, or writes as null.
log(JSON.stringify({ u: undefined, f() {}, s: Symbol('s'), [Symbol('k')]: 1, n: NaN, i: -Infinity, z: -0 }));
log(JSON.stringify([undefined, function() {}, Symbol('s'), NaN]), JSON.stringify(undefined), JSON.stringify(() => 1), JSON.stringify(null));

// Wrapper objects, toJSON, getters, and the replacer and space arguments.
log(JSON.stringify([new Number(3), new String('s'), new Boolean(false)]));
log(JSON.stringify({ toJSON(key) { return 'key is ' + JSON.stringify(key); } }), JSON.stringify({ a: { toJSON(key) { return key + '!'; } } }));
log(JSON.stringify({ get computed() { return 42; }, plain: 1 }));
log(JSON.stringify({ a: 1, b: [2, 3], c: 'x' }, (key, item) => typeof item === 'number' ? item * 10 : item));
log(JSON.stringify({ a: 1, b: 2, c: 3, 1: 'one' }, ['c', 'a', 1, 'c']));
log(JSON.stringify({ a: [1, { b: 2 }], c: {} }, null, 2));
log(JSON.stringify([1, [2]], null, '--'), JSON.stringify({ a: 1 }, null, 20).split('\n')[1].length, JSON.stringify({ a: 1 }, null, new String('\t')));

// Strings: control characters, lone surrogates (well-formed), pairs kept.
log(JSON.stringify('\u0001\u001f\u007f'), JSON.stringify('\ud800'), JSON.stringify('\udc00x'), JSON.stringify('😀') === '"😀"');

// Key order: integer keys first, then insertion order.
log(JSON.stringify({ b: 1, 2: 'two', a: 2, 1: 'one' }));

// Errors.
const errors = [];
const cycle = {};
cycle.self = cycle;

for(const action of [() => JSON.stringify(cycle), () => JSON.stringify({ big: 1n }), () => JSON.parse('{"a":1,}'), () => JSON.parse("{'a':1}"), () => JSON.parse('01'), () => JSON.parse('"\t"'), () => JSON.parse('[1] x'), () => JSON.parse(''), () => new Date(NaN).toISOString()])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// parse: numbers, escapes, duplicates, __proto__ as an own key, the reviver.
log(JSON.parse(' [ -0, 1e2, 0.5, -1E-1 ] ').map((n) => Object.is(n, -0) ? '-0' : n).join(), JSON.parse('"\\u0041\\n\\/"'), JSON.parse('{"a":1,"a":2}').a);
const proto = JSON.parse('{"__proto__": {"x": 1}}');
log(Object.keys(proto).join(), typeof proto.x);
log(JSON.stringify(JSON.parse('{"a":[1,2,{"b":3}],"c":4}', (key, item) => typeof item === 'number' ? item + 100 : key === 'c' ? undefined : item)));
const visits = [];
JSON.parse('{"x":{"y":1},"z":[2]}', function(key, item) { visits.push(key || '(root)'); return item; });
log(visits.join());

// Dates.
const date = new Date(Date.UTC(2026, 11, 23, 4, 5, 6, 7));
log(date.toISOString(), JSON.stringify({ when: date }), new Date(Date.UTC(-1, 0, 1)).toISOString(), new Date(Date.UTC(10000, 0, 1)).toISOString());
log(JSON.stringify(new Date(NaN)), Date.prototype.toJSON.call({ toISOString() { return 'custom'; } }));
log(Object.prototype.toString.call(JSON), typeof JSON.parse, JSON.stringify.length, JSON.parse.length);
