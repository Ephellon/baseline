// The typed arrays: each element type at its conversion edges, every way to
// construct one, %TypedArray%.from / of and the species constructor, each
// method of %TypedArray%.prototype, iteration, and the rules for numeric keys
// (descriptors, defineProperty, freeze, Reflect). Elements are logged through
// Array.from, since a typed array logged whole shows its markers (CONTRACT.md D30).

// A fraction is shown with all 17 digits, which toPrecision writes exactly.
const show = (array) => Array.from(array, (x) => typeof x === 'bigint' ? String(x) + 'n' : Object.is(x, -0) ? '-0' : x === Math.floor(x) || x !== x ? String(x) : x.toPrecision(17)).join();

// Conversions.
log(show(new Int8Array([127, 128, -129, 255, 1.9, -1.9, NaN, Infinity])), show(new Uint8Array([256, -1, 3.7, '9', null, undefined])));
log(show(new Uint8ClampedArray([300, -5, 0.5, 1.5, 2.5, 254.5, 255.5, NaN, Infinity])), show(new Int16Array([32768, -32769, 65535])), show(new Uint16Array([65536, -1])));
log(show(new Int32Array([2 ** 31, -(2 ** 31) - 1, 4294967295, 2 ** 53])), show(new Uint32Array([-1, 2 ** 32 + 5, -0])));
log(show(new Float32Array([1.1, 16777217, 3.4028235677973366e38, 1e-46, -0, 2 ** -149])), show(new Float64Array([0.1, -0, NaN, 5e-324, -Infinity])));
log(show(new Float16Array([1.337, 65504, 65520, 5.960464477539063e-8, 2.9e-8, 0.1])));
log(show(new BigInt64Array([BigInt('9223372036854775808'), BigInt(-1), BigInt('18446744073709551617')])), show(new BigUint64Array([BigInt(-1), BigInt('18446744073709551616')])));

// The bytes behind them are little-endian.
log(show(new Uint8Array(new Float64Array([1.5]).buffer)), show(new Uint8Array(new Float32Array([-2]).buffer)), show(new Uint8Array(new Int16Array([-2]).buffer)), show(new Uint8Array(new BigInt64Array([BigInt(-2)]).buffer)));

// Construction.
const buffer = new ArrayBuffer(8);

log(new Uint8Array().length, new Uint8Array(3).length, new Uint8Array(undefined).length, new Int32Array(buffer).length, new Int32Array(buffer, 4).length, new Int16Array(buffer, 2, 2).byteOffset, new Uint8Array(buffer, 8).length);
log(show(new Int16Array(new Float32Array([1.5, -40000]))), show(new Uint8Array(new Set([5, 6]))), show(new Uint8Array({ length: 2, 0: 7 })), show(new Float64Array('12'.split(''))), show(new Uint8Array(new Int8Array([-1]))));
log(Object.getPrototypeOf(Int8Array) === Object.getPrototypeOf(Float64Array), Object.getPrototypeOf(Uint8Array.prototype) === Object.getPrototypeOf(Int8Array.prototype), new Uint8Array(new Int8Array([1, 2])).buffer !== undefined, new Int32Array(buffer).buffer === buffer, Int32Array.BYTES_PER_ELEMENT, new Float64Array(1).BYTES_PER_ELEMENT, BigInt64Array.BYTES_PER_ELEMENT, Uint8ClampedArray.name, Float16Array.length);

// from and of.
log(show(Uint8Array.from([1, 2, 3], function(x, index) { return x * this.k + index; }, { k: 10 })), show(Int16Array.from({ length: 2, 1: 5 })), show(Float32Array.of(1, 2.5)), show(Uint8Array.from('34')), Uint8Array.from === Int8Array.from, Uint8Array.of(1).constructor === Uint8Array);

// The methods.
const numbers = new Int16Array([5, -2, 9, -2, 0]);

log(numbers.at(-1), numbers.at(9), numbers.includes(-2), numbers.includes(-2, 4), numbers.indexOf(-2), numbers.lastIndexOf(-2), numbers.indexOf(7), new Float32Array([NaN]).includes(NaN), new Float32Array([NaN]).indexOf(NaN));
log(numbers.every((x) => x < 10), numbers.some((x) => x > 8), numbers.find((x) => x < 0), numbers.findIndex((x) => x < 0), numbers.findLast((x) => x < 0), numbers.findLastIndex((x) => x > 100));
log(numbers.reduce((a, b) => a + b), numbers.reduceRight((a, b) => a + ',' + b, 'r'), numbers.join(), numbers.join(' '), numbers.toString(), String(new Float64Array([1, 0.5])));

const visited = [];

numbers.forEach(function(x, index, array) { visited.push(x + '@' + index + (array === numbers) + this.mark); }, { mark: '!' });
log(visited.join(' '));
log(show(numbers.map((x) => x * 1000)), show(numbers.filter((x) => x !== -2)), show(numbers.slice(1, -1)), show(numbers.slice(-2)), show(numbers.subarray(1, 3)), numbers.subarray(2).byteOffset);
log(show(numbers.toSorted()), show(numbers.toSorted((a, b) => b - a)), show(numbers.toReversed()), show(numbers.with(-1, 77)), show(numbers));
log(show(new Int16Array(numbers).sort()), show(new Int16Array(numbers).reverse()), show(new Int16Array(numbers).fill(4, 1, -1)), show(new Int16Array(numbers).fill(1)), show(new Int16Array(numbers).copyWithin(0, 3)), show(new Int16Array(numbers).copyWithin(1, 0, 3)));
log(show(new Float64Array([3, NaN, -0, 0, -Infinity, 1]).sort()), show(new BigInt64Array([BigInt(3), BigInt(-10), BigInt(2)]).sort()), new Uint8Array([1, 2]).toLocaleString().length > 0);

// set, with overlapping ranges, other types and array-likes.
const target = new Uint8Array(6);

target.set([1, 2, 3]);
target.set(new Int8Array([-1, -2]), 3);
target.set(target.subarray(0, 3), 1);
log(show(target), show(new Float32Array(new Uint8Array([0, 0, 192, 63]).buffer, 0, 1).subarray(0)));

const shared = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
    , wide   = new Uint16Array(shared.buffer, 2, 2);

shared.set(wide, 1);
log(show(shared));

// Iteration.
log([...numbers.keys()].join(), [...numbers.entries()].slice(0, 2).join('|'), [...numbers].length, numbers[Symbol.iterator] === numbers.values, Object.prototype.toString.call(numbers.values()));

// Getters and tags.
const typedArrayPrototype = Object.getPrototypeOf(Int8Array.prototype)
    , tag = Object.getOwnPropertyDescriptor(typedArrayPrototype, Symbol.toStringTag).get;

log(numbers.length, numbers.byteLength, numbers.byteOffset, numbers.buffer instanceof ArrayBuffer, tag.call(numbers), tag.call([]), tag.call(3), Object.prototype.toString.call(new BigUint64Array(1)));

// Subclasses and species.
class Bytes extends Uint8Array {
    total() { return this.reduce((sum, x) => sum + x, 0); }
}

const bytes = new Bytes([1, 2, 3]);

log(bytes.total(), bytes.map((x) => x * 2) instanceof Bytes, bytes.filter((x) => x > 1).total(), bytes.slice(1) instanceof Bytes, bytes.subarray(1).total(), bytes.toReversed() instanceof Bytes, Bytes.from([4]) instanceof Bytes);

// Numeric keys.
const keys = new Uint8Array([10, 20]);
const element = Object.getOwnPropertyDescriptor(keys, '1');

log(element.value, element.writable, element.enumerable, element.configurable, Object.getOwnPropertyDescriptor(keys, '2'), Object.keys(keys).join(), JSON.stringify(keys), 1 in keys, 2 in keys, '-0' in keys);
Object.defineProperty(keys, '0', { value: 300 });
log(keys[0], Reflect.defineProperty(keys, '1', { value: 1, enumerable: false }), Reflect.defineProperty(keys, '1', { get() {} }), Reflect.defineProperty(keys, '5', { value: 1 }), keys[1]);
log(Reflect.set(keys, 1, 99), keys[1], Reflect.set(keys, 7, 1), Reflect.get(keys, 7), Reflect.has(keys, 1), Reflect.has(keys, '1.5'), Reflect.deleteProperty(keys, 0), Reflect.deleteProperty(keys, 9), keys[0]);
log(Object.isFrozen(Object.freeze(new Uint8Array(0))), Object.isExtensible(Object.preventExtensions(new Uint8Array(2))), Reflect.preventExtensions(new Uint8Array(new ArrayBuffer(2, { maxByteLength: 4 }))));

const child = Object.create(keys);

child[1] = 5;
log(child[1], keys[1], Object.keys(child).join(), child[0]);

const errors = [];

for(const action of [
    () => Uint8Array(1)
    , () => new Int16Array(new ArrayBuffer(3))
    , () => new Int16Array(buffer, 1)
    , () => new Int32Array(buffer, 4, 2)
    , () => new Uint8Array(-1)
    , () => new BigInt64Array([1])
    , () => new Int8Array(new BigInt64Array(1))
    , () => new Float32Array([1]).set(new BigInt64Array(1))
    , () => new Uint8Array(2).set([1, 2, 3])
    , () => new Uint8Array(2).set([1], -1)
    , () => numbers.with(5, 0)
    , () => numbers.reduce.call(new Uint8Array(0), (a, b) => a)
    , () => numbers.map.call([1], (x) => x)
    , () => Object.getPrototypeOf(Int8Array.prototype).constructor()
    , () => Object.freeze(new Uint8Array(1))
    , () => Object.seal(new Uint8Array(1))
    , () => Object.defineProperty(new Uint8Array(1), '0', { value: 1, writable: false })
    , () => Uint8Array.from.call(Object, [1])
    , () => new Uint8Array(1).sort('x')
])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
