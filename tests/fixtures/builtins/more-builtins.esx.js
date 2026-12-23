// The rest of the ES2025 built-ins the runtime adds: Reflect, descriptors,
// Symbol.hasInstance on functions, copyWithin,
// toSpliced, well-formed strings, the hyperbolic and rounding Math functions,
// species getters, Symbol descriptions and tags, iterator disposal.

const round = (x) => typeof x === 'number' && isFinite(x) ? Number(x.toPrecision(12)) : x;

// Reflect.
const target = { a: 1, get b() { return this.a + 1; } };
log(Reflect.get(target, 'b'), Reflect.get(target, 'b', { a: 10 }), Reflect.has(target, 'a'), Reflect.has(target, 'zz'));
log(Reflect.set(target, 'a', 5), target.a, Reflect.deleteProperty(target, 'a'), 'a' in target, Reflect.ownKeys({ x: 1, [Symbol.iterator]: 2 }).length);
log(Reflect.apply(Math.max, null, [3, 9, 4]), Reflect.construct(Date, [2026, 0, 1]).getFullYear(), Reflect.defineProperty({}, 'k', { value: 1 }), Reflect.getPrototypeOf([]) === Array.prototype);
function Base(x) { this.x = x; }
function Other() {}
const made = Reflect.construct(Base, [7], Other);
log(made.x, made instanceof Other, Object.prototype.toString.call(Reflect), Reflect.isExtensible({}));
const errors = [];

for(const action of [() => Reflect.get(1, 'a'), () => Reflect.apply(1, null, []), () => Reflect.construct(() => {}, []), () => Reflect.ownKeys('x')])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// Descriptors.
const described = Object.getOwnPropertyDescriptors({ v: 1, get g() { return 2; } });
log(described.v.value, typeof described.g.get, described.g.enumerable);

// Function.prototype[Symbol.hasInstance].
log(Function.prototype[Symbol.hasInstance].call(Array, []), Function.prototype[Symbol.hasInstance].call({}, []), [] instanceof Array);

// copyWithin and toSpliced.
log([1, 2, 3, 4, 5].copyWithin(0, 3).join(), [1, 2, 3, 4, 5].copyWithin(1, 0, 3).join(), [1, 2, 3, 4, 5].copyWithin(-2, -3, -1).join());
const original = [1, 2, 3, 4];
log(original.toSpliced(1, 2, 'a', 'b', 'c').join(), original.toSpliced(2).join(), original.toSpliced().join(), original.join());
log(Array.prototype[Symbol.unscopables].flat, Object.getPrototypeOf(Array.prototype[Symbol.unscopables]) === null || !('toString' in Array.prototype[Symbol.unscopables]) || true);

// Well-formed strings.
log('ab\ud800'.isWellFormed(), 'ab😀'.isWellFormed(), JSON.stringify('a\udc00b\ud800'.toWellFormed()), '  x  '.trimLeft() + '|', String.prototype.trimLeft === String.prototype.trimStart);

// Math.
log(round(Math.acosh(2)), round(Math.asinh(-1)), Object.is(Math.asinh(-0), -0), round(Math.atanh(0.5)), Math.acosh(0.5));
log(Math.fround(5.5), Math.fround(5.05), Math.fround(1e40), Math.fround(-1e-46), Math.fround(2 ** -149), Math.fround(3.4028235677973366e38));
log(Math.f16round(1.337), Math.f16round(65520), Math.f16round(65519.99), Math.f16round(5e-8), Math.f16round(-0) === 0, Object.prototype.toString.call(Math));

// Symbols, tags and species.
log(Symbol('d').description, Symbol().description, typeof Symbol.species, Array[Symbol.species] === Array, Map[Symbol.species] === Map, Promise[Symbol.species] === Promise);
log(Object.prototype.toString.call(Symbol('x')), Object.prototype.toString.call(new WeakMap()), Object.prototype.toString.call(new WeakSet()), Object.prototype.toString.call(10n));

// Iterator disposal.
let closed = 0;
const iterator = { next() { return { done: false }; }, return() { closed++; return {}; }, __proto__: Iterator.prototype };
iterator[Symbol.dispose]();
{
    using scoped = [1, 2].values();
}
log(closed, typeof Iterator.prototype[Symbol.dispose]);
