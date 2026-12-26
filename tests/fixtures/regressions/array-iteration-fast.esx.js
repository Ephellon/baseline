// for-of, spread and destructuring over an array step the built-in iterator's
// state directly, and may not make the iterator object at all, while no code can
// tell: each case here changes something they must still see.
const ArrayIteratorPrototype = Object.getPrototypeOf([][Symbol.iterator]());
const IteratorPrototype = Object.getPrototypeOf(ArrayIteratorPrototype);
const builtinNext = ArrayIteratorPrototype.next;

// The length is read at every step, so elements added or removed in the loop count.
const grow = [1, 2, 3], seen = [];
for(const x of grow) {
    seen.push(x);

    if(x < 3)
        grow.push(x + 10);
}
const shrink = [1, 2, 3, 4], kept = [];
for(const x of shrink) {
    kept.push(x);
    shrink.length = 2;
}
log(seen.join(), kept.join());

// Holes read through the prototype chain, and getters run once, in order.
Array.prototype[1] = 'inherited';
log([...[0, , 2]].join());
delete Array.prototype[1];
const guarded = [0, 1, 2];
Object.defineProperty(guarded, 1, { get() { log('get 1'); return 'one'; } });
const [first, second] = guarded;
log(first, second);

// Symbol.iterator is read once for each loop, spread and pattern; an own one wins.
let reads = 0;
const counted = [5, 6];
Object.defineProperty(counted, Symbol.iterator, { get() { ++reads; return Array.prototype.values; } });
for(const x of counted);
const [c1] = counted;
log(reads, [...counted].join(), reads);
const mine = [1, 2];
mine[Symbol.iterator] = function*() { yield 'own'; };
log([...mine].join());

// A replaced next is used; replacing it during a loop changes only later ones.
ArrayIteratorPrototype.next = function() {
    const result = builtinNext.call(this);

    if(!result.done)
        result.value *= 10;

    return result;
};
log([...[1, 2]].join());
const during = [];
for(const x of [1, 2, 3]) {
    during.push(x);
    ArrayIteratorPrototype.next = builtinNext;
}
log(during.join(), [...[1, 2]].join());

// next as a getter is read once for each iterator.
let nextReads = 0;
Object.defineProperty(ArrayIteratorPrototype, 'next', { get() { ++nextReads; return builtinNext; }, configurable: true });
const [a1, a2] = [1, 2];
for(const x of [1, 2, 3]);
log(nextReads, a1, a2);
Object.defineProperty(ArrayIteratorPrototype, 'next', { value: builtinNext, writable: true, enumerable: false, configurable: true });

// return is found when a loop or pattern stops early, on the iterator it made,
// which goes on from where it was left; not when the array runs out, and not
// when next itself threw.
IteratorPrototype.return = function() {
    log('return', Object.getPrototypeOf(this) === ArrayIteratorPrototype, this.next().value);

    return {};
};
const [only] = [7, 8, 9];
for(const x of [1, 2, 3])
    if(x === 2)
        break;
for(const x of [1, 2]);
const [r1, r2] = [1, 2];
log(only, r1, r2);
try {
    for(const x of [1, 2])
        throw new Error('from the body');
} catch(error) {
    log(error.message);
}
const throwing = [1, 2];
Object.defineProperty(throwing, 0, { get() { throw new Error('from a getter'); } });
try {
    for(const x of throwing);
} catch(error) {
    log(error.message);
}
delete IteratorPrototype.return;

// The loop and next() share one position.
const it = [1, 2, 3, 4][Symbol.iterator](), mixed = [];
for(const x of it)
    mixed.push(x + ':' + it.next().value);
log(mixed.join());

// Other iterables over Array.prototype.values, and the built-ins that iterate.
const likeArray = { length: 2, 0: 'a', 1: 'b', [Symbol.iterator]: Array.prototype.values };
log([...likeArray].join(), [...Array.prototype.values.call('hi')].join());
const entries = [];
for(const [index, value] of ['x', 'y'].entries())
    entries.push(index + '=' + value);
function* delegating() { yield* [1, 2]; }
log(entries.join(), [...['p', 'q'].keys()].join(), [...delegating()].join());
log(Array.from([1, 2], (x) => x * 2).join(), [...new Set([1, 1, 2])].join(), new Map([[1, 'a']]).get(1), Math.max(...[3, 9, 4]));
const [head, ...tail] = [1, 2, 3];
const [, , missing = 'default'] = [1, 2];
log(head, tail.join(), missing);

// An array-like's length is read at each step, as the spec reads it: through
// valueOf or a getter each time, and converted by ToLength.
let conversions = 0, gets = 0;
const values = Array.prototype.values;
const converted = { length: { valueOf() { ++conversions; return 2; } }, 0: 'x', 1: 'y', [Symbol.iterator]: values };
const gotten = { 0: 'p', [Symbol.iterator]: values };
Object.defineProperty(gotten, 'length', { get() { ++gets; return 1; } });
log([...converted].join(), conversions, [...gotten].join(), gets);
log([...{ length: 2.5, 0: 'a', 1: 'b', 2: 'c', [Symbol.iterator]: values }].join(), [...{ length: '2', 0: 'a', 1: 'b', [Symbol.iterator]: values }].join(), [...{ length: -1, 0: 'a', [Symbol.iterator]: values }].length);
const inherited = Object.create({ 1: 'from the prototype' });
inherited.length = 2;
inherited[0] = 'own';
inherited[Symbol.iterator] = values;
log([...inherited].join('|'));

// A proxy over an array sees each read the iterator makes.
const order = [];
const proxied = new Proxy([1, 2], {
    get(target, key, receiver) {
        order.push(typeof key === 'symbol' ? key.description : key);

        return Reflect.get(target, key, receiver);
    }
});
log([...proxied].join(), order.join());
