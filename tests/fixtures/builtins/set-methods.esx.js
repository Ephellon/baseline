// The Set methods (§24.2.4) and Map.groupBy / Object.groupBy (§24.1.2.1, §20.1.2.12).

const show = (set) => [...set].join() + ' (' + set.size + ')';

const a = new Set([1, 2, 3, 4]);
const b = new Set([3, 4, 5]);

log(show(a.union(b)), show(a.intersection(b)), show(a.difference(b)), show(a.symmetricDifference(b)));
log(show(b.union(a)), show(b.intersection(a)), show(b.difference(a)), show(b.symmetricDifference(a)));
log(a.isSubsetOf(b), new Set([3]).isSubsetOf(b), a.isSupersetOf(new Set([1, 4])), a.isSupersetOf(b));
log(a.isDisjointFrom(b), a.isDisjointFrom(new Set([9])), new Set().isSubsetOf(new Set()));

// The results are new plain Sets; the receivers are unchanged.
const union = a.union(b);
log(union instanceof Set, union !== a, show(a), show(b));

// -0 and NaN as keys.
const negativeZero = { size: 1, has: () => false, keys: () => [-0].values() };
log(show(new Set([0, NaN]).union(new Set([-0, NaN]))), Object.is([...new Set([1]).union(negativeZero)][1], 0));
log(Object.is([...new Set([2]).symmetricDifference(negativeZero)][1], 0));

// Set-like arguments: size, has and keys, read once in that order. The smaller
// side decides whether has() or keys() is used.
function setLike(values, size, trace) {
    return {
        get size() { trace.push('size'); return size; },
        get has() { trace.push('has'); return (value) => { trace.push('has ' + value); return values.includes(value); }; },
        get keys() {
            trace.push('keys');

            return () => {
                let index = 0;

                trace.push('keys()');

                return {
                    next() { return index < values.length ? { value: values[index++], done: false } : { value: undefined, done: true }; },
                    return() { trace.push('return'); return {}; }
                };
            };
        }
    };
}

let trace = [];
log(show(new Set([1, 2]).intersection(setLike([2, 3, 4], 3, trace))), trace.join());

trace = [];
log(show(new Set([1, 2, 3, 4]).intersection(setLike([2, 9], 2, trace))), trace.join());

trace = [];
log(show(new Set([1, 2, 3]).difference(setLike([2], 1, trace))), trace.join());

trace = [];
log(new Set([1, 2, 3]).isSupersetOf(setLike([1, 7, 2], 3, trace)), trace.join());

trace = [];
log(new Set([1, 2, 3]).isDisjointFrom(setLike([5, 2, 6], 3, trace)), trace.join());

trace = [];
log(new Set([1, 2]).isSubsetOf(setLike([1, 2, 3], 3, trace)), trace.join());

// Invalid set-likes.
const errors = [];

for(const bad of [null, 5, {}, { size: NaN, has() {}, keys() {} }, { size: -1, has() {}, keys() {} }, { size: 1, has: 1, keys() {} }, { size: 1, has() {}, keys: null }, [1, 2]])
    try {
        new Set([1]).union(bad);
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

try {
    Set.prototype.union.call(new Map(), new Set());
} catch(error) {
    log('receiver', error.constructor === TypeError);
}

// has() that grows the receiver: the walk sees the added element.
const growing = new Set([1, 2]);
let added = false;
log(show(growing.intersection({ size: 10, has(value) { if(!added) { added = true; growing.add(3); } return true; }, keys() { return [].values(); } })));

// groupBy.
const inventory = [{ name: 'asparagus', type: 'vegetables' }, { name: 'bananas', type: 'fruit' }, { name: 'goat', type: 'meat' }, { name: 'cherries', type: 'fruit' }];
const byType = Object.groupBy(inventory, ({ type }) => type);
log(Object.keys(byType).join(), byType.fruit.map((item) => item.name).join());

const byParity = Map.groupBy([1, 2, 3, 4, 5], (x, i) => x % 2 === 0 ? 'even' : i < 3 ? 'early odd' : 'late odd');
log([...byParity.keys()].join(), byParity.get('even').join(), byParity instanceof Map);

const zeros = Map.groupBy([-0, 0, 1], (x) => x === 1 ? 1 : x);
log(zeros.size, Object.is([...zeros.keys()][0], 0));

const order = [];

try {
    Object.groupBy(null, () => 0);
} catch(error) {
    order.push(error.constructor.name);
}

try {
    Map.groupBy([1], 'nope');
} catch(error) {
    order.push(error.constructor.name);
}

let closed = false;

try {
    Map.groupBy({ [Symbol.iterator]() { return { next() { return { value: 1, done: false }; }, return() { closed = true; return {}; } }; } }, () => { throw new SyntaxError('key'); });
} catch(error) {
    order.push(error.constructor.name, closed);
}

log(order.join());
