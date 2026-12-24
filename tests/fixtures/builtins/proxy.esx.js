// Proxy (§10.5, §28.2): each internal method calls its trap, or with none
// does the same on the target; function proxies call and construct through
// apply and construct; a revoked proxy throws; the invariants hold.

const calls = [];

function name(key) {
    return String(key);
}

function logging(extra) {
    const handler = {
        get(target, key, receiver) { calls.push('get ' + name(key)); return Reflect.get(target, key, receiver); },
        set(target, key, value, receiver) { calls.push('set ' + name(key)); return Reflect.set(target, key, value, receiver); },
        has(target, key) { calls.push('has ' + name(key)); return Reflect.has(target, key); },
        deleteProperty(target, key) { calls.push('delete ' + name(key)); return Reflect.deleteProperty(target, key); },
        ownKeys(target) { calls.push('ownKeys'); return Reflect.ownKeys(target); },
        getOwnPropertyDescriptor(target, key) { calls.push('describe ' + name(key)); return Reflect.getOwnPropertyDescriptor(target, key); },
        defineProperty(target, key, descriptor) { calls.push('define ' + name(key)); return Reflect.defineProperty(target, key, descriptor); },
        getPrototypeOf(target) { calls.push('getPrototypeOf'); return Reflect.getPrototypeOf(target); }
    };

    return Object.assign(handler, extra);
}

function flush() {
    const text = calls.join(', ');

    calls.length = 0;

    return text;
}

// Reads, writes, `in`, `delete`, and method calls.
const tag = Symbol('tag')
    , target = { a: 1, [tag]: 't', greet() { return 'hi ' + this.a; } }
    , proxy = new Proxy(target, logging());

proxy.b = 2;
log(proxy.a, proxy['b'], proxy[tag], 'a' in proxy, 'z' in proxy, delete proxy.b, proxy.b, proxy.greet());
log(flush());

// Enumeration and copying.
log(Object.keys(proxy).join(), JSON.stringify(proxy), Object.entries({ ...proxy }).length);
log(flush());

// (Which traps for-in calls, and when, is the implementation's choice:
// §14.7.5.9 EnumerateObjectProperties.)
const seen = [];

for(const key in proxy)
    seen.push(key);

flush();
log(seen.join(), Object.getOwnPropertyNames(proxy).join(), Object.getOwnPropertySymbols(proxy).length, Reflect.ownKeys(proxy).length);
log(flush());

// Descriptors, definitions, prototypes and integrity.
Object.defineProperty(proxy, 'c', { value: 3, enumerable: true, configurable: true, writable: true });
log(JSON.stringify(Object.getOwnPropertyDescriptor(proxy, 'c')), Object.getPrototypeOf(proxy) === Object.prototype, Object.isExtensible(proxy), Object.hasOwn(proxy, 'c'));
log(flush());

// Defaults: an empty handler forwards everything.
const plain = new Proxy({ x: 1 }, {});

plain.y = 2;
log(plain.x, plain.y, 'y' in plain, delete plain.x, Object.keys(plain).join(), Object.isFrozen(Object.freeze(plain)), Object.isExtensible(plain));

// A getter on the target sees the proxy as `this`; a write with no set trap
// defines the property through the proxy (§10.1.9.2).
const withGetter = { get self() { return this; } }
    , getterProxy = new Proxy(withGetter, {});

log(getterProxy.self === getterProxy);

const defineOnly = new Proxy({}, { defineProperty(t, key, descriptor) { calls.push('define ' + key + ' ' + descriptor.value); return Reflect.defineProperty(t, key, descriptor); } });

defineOnly.k = 5;
log(defineOnly.k, flush());

// A proxy as a prototype: what the child lacks reaches the traps, with the
// child as the receiver.
const child = Object.create(new Proxy({ inherited: 'yes' }, logging()));

child.own = 1;
log(child.inherited, child.own, 'inherited' in child, flush());

// Function proxies.
function base(x) { return x * 2; }

const fn = new Proxy(base, {
    apply(t, self, args) { calls.push('apply'); return t.apply(self, args) + 1; },
    construct(t, args, newTarget) { calls.push('construct ' + (newTarget === fn)); return { made: args[0] }; }
});

log(fn(3), fn.call(null, 4), fn.apply(null, [5]), new fn(6).made, Reflect.construct(fn, [7]).made, typeof fn, fn.length, flush());

// Arrays, iteration, and instanceof.
const list = new Proxy([1, 2, 3], {});

log(Array.isArray(list), list.length, [...list].join(), JSON.stringify(list), Object.prototype.toString.call(list), list instanceof Array);

class Shape {}

const shaped = new Proxy({}, { getPrototypeOf() { return Shape.prototype; } });

log(shaped instanceof Shape, new Proxy(Shape, {}) === Shape, new Shape() instanceof new Proxy(Shape, {}));

// Operators reach the traps through Symbol.toPrimitive, valueOf and toString.
const number = new Proxy({ valueOf() { return 41; }, toString() { return 'forty-one'; } }, logging());

log(number + 1, `${number}`, number * 2, String(number), flush());

// Revocation.
const { proxy: revocable, revoke } = Proxy.revocable({ v: 1 }, {});

log(revocable.v);
revoke();

const failures = [];

function attempt(run) {
    try {
        run();
        failures.push('no throw');
    } catch(error) {
        failures.push(error instanceof TypeError);
    }
}

attempt(() => revocable.v);
attempt(() => { revocable.v = 2; });
attempt(() => 'v' in revocable);
attempt(() => Object.keys(revocable));
log(failures.join(), typeof revocable);

// Errors: the constructor, and broken invariants.
failures.length = 0;
attempt(() => Proxy({}, {}));
attempt(() => new Proxy(1, {}));
attempt(() => Object.isExtensible(new Proxy({}, { isExtensible() { return false; } })));
attempt(() => Object.keys(new Proxy({}, { ownKeys() { return [1]; } })));
attempt(() => Object.keys(new Proxy({}, { ownKeys() { return ['a', 'a']; } })));
attempt(() => new (new Proxy(function() {}, { construct() { return 1; } }))());
attempt(() => Object.getOwnPropertyDescriptor(new Proxy({}, { getOwnPropertyDescriptor() { return 1; } }), 'x'));
attempt(() => { 'use strict'; new Proxy({}, { set() { return false; } }).x = 1; });
attempt(() => { 'use strict'; delete new Proxy({ x: 1 }, { deleteProperty() { return false; } }).x; });
log(failures.join(), typeof Proxy, Proxy.length, Proxy.name, Proxy.prototype, typeof Proxy.revocable);

// A typed array behind a proxy, and Reflect with another receiver: an element
// is read from the array that holds it, and a write with another receiver
// defines the property there (§10.4.5.5-6).
const bytes = new Int8Array([5, 6])
    , byteProxy = new Proxy(bytes, {})
    , other = {};

byteProxy[1] = 7;
log(byteProxy[0], bytes[1], Reflect.get(bytes, 0, other), Reflect.set(bytes, 0, 9, other), other[0], bytes[0]);

// A Symbol-keyed property is enumerable.
const symbolKey = Symbol('key');

log(Object.getOwnPropertyDescriptor({ [symbolKey]: 1 }, symbolKey).enumerable, Object.getOwnPropertyDescriptor(Object.defineProperty({}, symbolKey, { value: 1 }), symbolKey).enumerable);

// A proxy of a proxy.
const inner = new Proxy({ deep: 'value' }, logging())
    , outer = new Proxy(inner, logging());

log(outer.deep, flush());
