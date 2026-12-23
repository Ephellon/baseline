// The Object and Reflect members other fixtures leave out (not the writable
// attribute, which is not enforced: CONTRACT.md D27), the Set and RegExp
// species getters, Symbol.prototype.description read through its descriptor,
// and Function.prototype.bind with partial arguments and `new`.

log(Object.values({ a: 1, b: [2], c: 'x' }).length, Object.values('ab').join(), Object.values({ get g() { return 'got'; } }).join(), Object.values([7, , 8]).join());

// A String object's indices are its characters to the built-ins (§10.4.3), though
// JScript gives it none (CONTRACT.md D29).
log(Object.keys(new String('ab')).join(), Object.entries(Object('xy')).join('|'), ({ ...new String('ab') })[1], Array.from(new String('cd')).join(), Array.prototype.indexOf.call(new String('ef'), 'f'));

// assign reads getters on the sources, runs setters on the target, and skips null and undefined.
const merged = Object.assign({ a: 0 }, { a: 1, b: 2 }, null, undefined, 'xy', { c: 3 });
let assigned = null;

Object.assign({ set g(value) { assigned = value; } }, { get g() { return 'from the getter'; } });
log(merged.a, merged.b, merged.c, merged[0], merged[1], Object.keys(merged).sort().join(), assigned);

const fromEntries = Object.fromEntries([['a', 1], ['b', 2], ['a', 3]])
    , fromMap     = Object.fromEntries(new Map([['k', 'v']]));

log(fromEntries.a + fromEntries.b, fromMap.k, Object.keys(Object.fromEntries([])).length);
log(Object.hasOwn({ a: undefined }, 'a'), Object.hasOwn({}, 'toString'), Object.hasOwn([1], 0), Object.hasOwn('ab', 'length'), Object.hasOwn([1], 1));

const defined = Object.defineProperties({}, {
    x: { value: 1, enumerable: true }
    , y: { value: 2 }
    , z: { get() { return this.x + 10; }, enumerable: true }
});

log(defined.x, defined.y, defined.z, Object.keys(defined).join(), Object.getOwnPropertyDescriptor(defined, 'y').enumerable);

// Reflect's descriptor and prototype members.
const descriptor = Reflect.getOwnPropertyDescriptor({ a: 1 }, 'a')
    , fixed      = { a: 1 };

log(descriptor.value, descriptor.writable, descriptor.enumerable, descriptor.configurable, Reflect.getOwnPropertyDescriptor({}, 'a'));
log(Reflect.preventExtensions(fixed), Object.isExtensible(fixed), Reflect.isExtensible(fixed), Reflect.setPrototypeOf(fixed, Object.prototype), Reflect.setPrototypeOf([], Array.prototype));

// Species getters and the description getter.
const description = Object.getOwnPropertyDescriptor(Symbol.prototype, 'description').get;

log(Set[Symbol.species] === Set, RegExp[Symbol.species] === RegExp, description.call(Symbol('d')), description.call(Symbol()), description.call(Symbol.iterator), description.call(Symbol('')));

// bind: the bound this, leading arguments, name and length, and `new`.
function point(x, y) {
    return [this.tag, x, y].join();
}

function Pair(a, b) {
    this.sum = a + b;
}

const bound     = point.bind({ tag: 't' }, 1)
    , BoundPair = Pair.bind({ ignored: true }, 10)
    , pair      = new BoundPair(5);

log(bound(2), bound(3, 4), bound.name, bound.length, point.bind(null).length, point.bind(null, 1, 2, 3).length, bound.bind(null, 2)());
log(pair.sum, pair instanceof Pair, pair instanceof BoundPair, pair.ignored);

const errors = [];

for(const action of [() => Reflect.getOwnPropertyDescriptor(1, 'a'), () => Reflect.setPrototypeOf({}, 1), () => Reflect.preventExtensions(1), () => Object.defineProperties({}, { x: 1 }), () => Object.assign(null), () => Object.fromEntries([1]), () => Object.hasOwn(null, 'a'), () => Function.prototype.bind.call({}), () => description.call('s')])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
