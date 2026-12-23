// The Map, Set, WeakMap and WeakSet members other fixtures leave out: has,
// delete, clear, forEach (which sees entries added while it runs), values and
// entries, the size getters read through their descriptors, and the weak
// collections' refusal of primitives.

const map = new Map([['a', 1], ['b', 2], [NaN, 3]]);

log(map.has('a'), map.has(NaN), map.has('z'), map.delete('a'), map.delete('a'), map.size, [...map.values()].join());

const seen = [];

map.forEach(function(value, key, owner) {
    seen.push(String(key) + '=' + value + (owner === map) + this.tag);

    if(key === 'b')
        owner.set('c', 4);
}, { tag: '!' });

log(seen.join());

const mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get;

log(mapSize.call(map), map.clear(), map.size, map.has(NaN), mapSize.call(map));

// A Set keeps -0 as +0; forEach passes the value twice.
const set = new Set(['x', 'y', -0]);

log(set.has(0), set.delete(0), set.has(-0), set.delete('nope'), set.size, JSON.stringify([...set.entries()]));

const order = [];

set.forEach(function(value, again, owner) {
    order.push(value + again + (owner === set));

    if(value === 'x')
        set.add('z');

    if(value === 'y')
        set.delete('x');
});

log(order.join(), Object.getOwnPropertyDescriptor(Set.prototype, 'size').get.call(set), set.clear(), set.size, [...set].length);

// The weak collections.
const key = {}
    , other = {}
    , weak = new WeakMap([[key, 'v']]);

log(weak.has(key), weak.has(other), weak.delete(key), weak.has(key), weak.delete(key), weak.has(1), weak.delete(1));

const weakSet = new WeakSet();

log(weakSet.add(key) === weakSet, weakSet.has(key), weakSet.has(other), weakSet.delete(key), weakSet.has(key), weakSet.delete(1), weakSet.has('x'));

const errors = [];

for(const action of [() => mapSize.call({}), () => mapSize.call(new Set()), () => weakSet.add(1), () => Map.prototype.forEach.call(map, 'f'), () => Set.prototype.clear.call(map), () => WeakMap.prototype.has.call({}, key)])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
