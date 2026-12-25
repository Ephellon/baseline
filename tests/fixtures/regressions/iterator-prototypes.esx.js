// Object.getPrototypeOf on each built-in iterator gives its kind's prototype,
// which inherits Iterator.prototype and has no own properties but its methods.
const kinds = {
    array: [][Symbol.iterator](),
    string: ''[Symbol.iterator](),
    map: new Map().entries(),
    set: new Set().values(),
    regexp: 'a'.matchAll(/a/g),
    helper: [1].values().map((x) => x),
    wrapped: Iterator.from({ next() { return { done: true }; } })
};

for(const name of Object.keys(kinds)) {
    const proto = Object.getPrototypeOf(kinds[name]);

    log(name, Object.prototype.toString.call(proto), Object.getPrototypeOf(proto) === Iterator.prototype, Object.getOwnPropertyNames(proto).join('/'), 'undefined' in proto);
}

// Its methods are the ones the iterator uses.
const ArrayIteratorPrototype = Object.getPrototypeOf([].values());
const next = ArrayIteratorPrototype.next;
ArrayIteratorPrototype.next = function() { return { value: 'replaced', done: true }; };
log([1, 2].values().next().value, [...[1, 2].keys()].length);
ArrayIteratorPrototype.next = next;
log([1, 2].values().next().value, Object.getPrototypeOf(ArrayIteratorPrototype) === Iterator.prototype);
