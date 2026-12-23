// The Array members the runtime installs that other fixtures leave out:
// searching, reduceRight, every, at, fill, flat / flatMap, entries, the
// copying methods (toReversed, toSorted, with), Array.of and Array.from, at
// their edges: negative and fractional positions, holes, NaN and -0.

const list = [3, NaN, 7, 3, -0];

// indexOf and lastIndexOf compare strictly: no NaN, and -0 equals 0.
log(list.indexOf(3), list.indexOf(3, 1), list.indexOf(3, -2), list.indexOf(NaN), list.indexOf(0), list.indexOf(3, 99));
log(list.lastIndexOf(3), list.lastIndexOf(3, -3), list.lastIndexOf(9), list.lastIndexOf(3, -99), [1, 2, 1].lastIndexOf(1, 1.5));

// The find family sees holes as undefined; every skips them.
log(list.find((x) => x > 5), list.findIndex((x) => x !== x), list.findLast((x) => x === 3), list.findLastIndex((x) => x > 100), [].find(() => true));
log([1, , 3].findIndex((x) => x === undefined), [1, , 3].findLast((x, index) => index === 1), [1, , 3].every((x) => x !== undefined));
log([2, 4, 6].every((x) => x % 2 === 0), [2, 5].every((x, index, array) => array.length === 2 && x < 5), [].every(() => false), [1].every(function() { return this.ok; }, { ok: true }));

// reduceRight goes from the end, skipping holes.
log([1, 2, 3, 4].reduceRight((sum, x) => sum + x), ['a', 'b', 'c'].reduceRight((text, x, index) => text + x + index, ''), [[1], [2]].reduceRight((a, b) => a.concat(b)).join(), [, 'x', , 'y'].reduceRight((a, b) => a + b));

// at, fill.
log([1, 2, 3].at(-1), [1, 2, 3].at(5), [1, 2, 3].at(1.7), [1, 2, 3].at(-4), [1, 2, 3].at());
log([1, 2, 3, 4, 5].fill(0, 1, -1).join(), [1, 2, 3].fill(9, -5).join(), Array(3).fill('x').join(), [1, 2, 3].fill(7, 1, 1).join(), [1, 2, 3].fill(7, NaN, 2).join());

// flat and flatMap.
log([1, [2, [3, [4]]]].flat().length, JSON.stringify([1, [2, [3, [4]]]].flat(Infinity)), JSON.stringify([1, [2, [3]]].flat(0)), [1, , 3].flat().length, JSON.stringify([[1, [2]]].flat(-1)));
log(JSON.stringify([1, 2].flatMap((x) => [x, [x * 10]])), [1, 2, 3].flatMap((x, index) => index % 2 ? [] : x).join(), [1].flatMap(function(x) { return [x, this.k]; }, { k: 'k' }).join());

// splice: one argument removes the rest, none removes nothing, and counts clamp.
const spliced = (array, ...args) => { const removed = array.splice(...args); return JSON.stringify([removed, array]); };

log(spliced([1, 2, 3, 4, 5], -2), spliced([1, 2, 3], 1), spliced([1, 2, 3]), spliced([1, 2, 3], 1, undefined), spliced([1, 2, 3], -99, 1));
log(spliced([1, 2, 3], 1, -1), spliced([1, 2, 3], 1, Infinity), spliced([1, 2, 3], 1, 1, 'a', 'b'), spliced([1, 2], 5, 0, 'end'), spliced([1, 2, 3], 0.9, 1.9));
log(JSON.stringify(Array.prototype.splice.call({ length: 3, 0: 'a', 1: 'b', 2: 'c' }, 1, 1)));

// entries, and the copying methods, which leave the original alone and turn holes into undefined.
log(JSON.stringify([...['a', 'b'].entries()]), JSON.stringify(Array.from([, 'x'].entries())));

const numbers = [10, 9, 1, 100];

log(numbers.toReversed().join(), numbers.toSorted().join(), numbers.toSorted((a, b) => a - b).join(), numbers.with(-1, 0).join(), numbers.with(1.5, 'w').join(), numbers.join());
log(JSON.stringify([, 1].toReversed()), JSON.stringify([3, , 1].toSorted()), JSON.stringify([, 2].with(1, 5)));

// Array.of and Array.from.
log(Array.of(7).length, Array.of(1, 2).join(), Array.of().length, Array.from('a😀').length, Array.from({ length: 2, 0: 'x' }).join('|'), Array.from(new Set([1, 1, 2])).join());
log(Array.from([1, 2], function(x) { return x * this.k; }, { k: 3 }).join(), Array.from(new Map([['k', 1]])).join(), Array.from({ length: 3 }, (_, index) => index * index).join(), Array.from({ length: -1 }).length);

const errors = [];

for(const action of [() => [].reduceRight((a, b) => a), () => numbers.with(4, 0), () => numbers.with(-5, 0), () => Array.from(null), () => Array.from([1], 'not a function'), () => [1].find('x'), () => [1].flatMap(null)])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
