// Iterator (§27.1): the global, Iterator.from, and the helpers on every
// built-in iterator.

function* count(limit) {
    for(let index = 1; index <= limit; ++index)
        yield index;
}

// Lazy helpers chain on array, Map, Set and generator iterators.
log([1, 2, 3, 4].values().map((x, i) => x * 10 + i).toArray().join());
log(count(6).filter((x) => x % 2 === 0).map((x) => x * x).toArray().join());
log(count(Infinity).drop(3).take(4).toArray().join());
log(new Map([['a', 1], ['b', 2]]).keys().map((k) => k.toUpperCase()).toArray().join());
log(new Set([3, 1, 2]).values().reduce((sum, x) => sum + x, 100));
log(count(3).flatMap((x) => [x, -x]).toArray().join());
log(count(2).flatMap((x) => count(x)).toArray().join());
log('héllo'[Symbol.iterator]().take(2).toArray().join('|'));

// The eager helpers.
log(count(5).reduce((a, b) => a * b));
log(count(4).some((x) => x > 3), count(4).every((x) => x > 0), count(4).find((x) => x > 2));
let seen = [];
count(3).forEach((x, i) => seen.push(x + ':' + i));
log(seen.join());

try {
    count(0).reduce((a, b) => a + b);
} catch(error) {
    log(error.constructor === TypeError);
}

// Prototype chain and tags.
log(Object.prototype.toString.call([].values()), Object.prototype.toString.call(count(1).map((x) => x)));
log(Object.prototype.toString.call(new Map().entries()), Object.prototype.toString.call(new Set().values()));
log(Object.prototype.toString.call(''[Symbol.iterator]()), Object.prototype.toString.call(count(1)));
log([].values() instanceof Iterator, count(1) instanceof Iterator, typeof Iterator.prototype.map);
log([].keys().constructor === Iterator, count(1)[Symbol.iterator]() instanceof Iterator);

// Iterator is abstract; subclasses construct.
try {
    new Iterator();
} catch(error) {
    log('abstract', error.constructor === TypeError);
}

class Countdown extends Iterator {
    constructor(from) {
        super();
        this.current = from;
    }

    next() {
        return this.current > 0 ? { value: this.current--, done: false } : { value: undefined, done: true };
    }
}

log(new Countdown(4).map((x) => x * 2).toArray().join());
log(Object.prototype.toString.call(new Countdown(1)));

// The setters that ignore the prototype: an iterator may shadow the tag and
// the constructor that Iterator.prototype provides.
let tagged = new Countdown(1);
tagged[Symbol.toStringTag] = 'Mine';
tagged.constructor = 'replaced';
log(Object.prototype.toString.call(tagged), Object.prototype.toString.call(new Countdown(1)), tagged.hasOwnProperty(Symbol.toStringTag));
let listed = [1].values();
listed.constructor = 'own';
log(listed.constructor, [].values().constructor === Iterator, Object.keys(listed).join(), listed.next().value);

try {
    Iterator.prototype[Symbol.toStringTag] = 'Nope';
} catch(error) {
    log('read only', error.constructor === TypeError);
}

// Iterator.from wraps an iterator that does not inherit Iterator.prototype.
let plain = { index: 0, next() { return this.index < 3 ? { value: this.index++, done: false } : { done: true }; } };
let wrapped = Iterator.from(plain);
log(wrapped instanceof Iterator, wrapped === plain, wrapped.map((x) => x + 1).toArray().join());
let native = [7, 8].values();
log(Iterator.from(native) === native, Iterator.from('ab').toArray().join());
log(Iterator.from({ [Symbol.iterator]: () => count(2) }).toArray().join());
log(Iterator.from(plain).return().done);

try {
    Iterator.from(5);
} catch(error) {
    log('from number', error.constructor === TypeError);
}

// Closing: return() before the first next() closes the underlying iterator;
// at a yield it closes flatMap's inner iterator first.
let events = [];

function tracked(name, values) {
    let index = 0;

    return Iterator.from({
        next() { return index < values.length ? { value: values[index++], done: false } : { value: undefined, done: true }; },
        return() { events.push('close ' + name); return {}; }
    });
}

let early = tracked('outer', [1, 2]).map((x) => x);
log(early.return().done, events.join());

events = [];
let inner = tracked('outer', [1, 2]).flatMap((x) => tracked('inner' + x, [x, x]));
log(inner.next().value);
inner.return();
log(events.join());

events = [];
log(tracked('took', [1, 2, 3]).take(2).toArray().join(), events.join());

events = [];
log(tracked('found', [1, 2, 3]).find((x) => x === 2), events.join());

// A throwing callback closes the iterator; a bad argument closes the receiver.
events = [];

try {
    tracked('mapped', [1]).map(() => { throw new RangeError('boom'); }).next();
} catch(error) {
    log(error.message, events.join());
}

events = [];

try {
    tracked('bad', [1]).map(42);
} catch(error) {
    log(error.constructor === TypeError, events.join());
}

events = [];

try {
    tracked('negative', [1]).take(-1);
} catch(error) {
    log(error.constructor === RangeError, events.join());
}

events = [];

try {
    tracked('nan', [1]).drop(NaN);
} catch(error) {
    log(error.constructor === RangeError, events.join());
}

// A running helper refuses re-entry.
let reentrant;
reentrant = count(3).map((x) => {
    try {
        reentrant.next();
    } catch(error) {
        return 'refused ' + (error.constructor === TypeError);
    }
});
log(reentrant.next().value);

// Helpers are lazy: nothing runs before next().
let calls = 0;
let lazy = count(3).map((x) => ++calls);
log(calls, lazy.next().value, calls);

// flatMap refuses primitives (strings included) but accepts iterators.
try {
    count(1).flatMap(() => 'ab').next();
} catch(error) {
    log('flat string', error.constructor === TypeError);
}

log(count(2).flatMap((x) => ({ left: x, next() { return this.left-- > 0 ? { value: x, done: false } : { done: true }; } })).toArray().join());
