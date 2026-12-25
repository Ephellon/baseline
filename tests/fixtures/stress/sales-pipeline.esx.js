// Stress: a sales report built as a data pipeline, through the built-ins'
// less travelled paths. Array methods borrowed onto strings and array-likes,
// holes kept and skipped, reduce with and without a start, sorting that must be
// stable, property order with integer-like keys, every replacement pattern of
// replace, split with captures and limits, and JSON with replacer arrays,
// long indents, toJSON and revivers that delete.
const csv = `region,rep,amount
north,Ada,120
south,Bo,80
north,Cy,120
east,Di,45
south,Ed,80
north,Fa,7`;

const [header, ...rows] = csv.split('\n').map((line) => line.split(','));
const sales = rows.map((cells) => Object.fromEntries(cells.map((cell, i) => [header[i], i === 2 ? Number(cell) : cell])));

// A stable sort: equal amounts keep their input order.
log('stable', sales.toSorted((a, b) => b.amount - a.amount).map((s) => s.rep).join());
log('by region', JSON.stringify(Object.groupBy(sales, (s) => s.region), ['north', 'east', 'rep']));

const totals = sales.reduce((acc, { region, amount }) => (acc[region] = (acc[region] ?? 0) + amount, acc), {});

log('totals', JSON.stringify(totals), [7].reduce((a, b) => a + b), [].reduce((a, b) => a + b, 'start'), [1, 2, 3].reduceRight((a, b) => a + '<' + b));

try {
    [].reduce((a, b) => a + b);
} catch(error) {
    log('empty reduce', error.name);
}

// Integer-like keys come first, ascending; the rest keep insertion order.
const ranked = { b: 1, 10: 'ten', a: 2, 2: 'two', '-1': 'neg', 1.5: 'frac', '01': 'padded', 4294967295: 'max' };

log('key order', Object.keys(ranked).join(), JSON.stringify(ranked).length);

const keysIn = [];

for(const key in Object.assign(Object.create({ inherited: 1, 0: 'shadowed' }), { 0: 'own', z: 1 }))
    keysIn.push(key);

log('for in', keysIn.join());

// Borrowed methods, holes and array-likes.
const like = { length: 3, 0: 'x', 2: 'z' };

log('borrowed', Array.prototype.map.call('abc', (c) => c + c).join(''), Array.prototype.join.call(like, '-'), Array.from(like).join('-'), [].concat.call(1, 2).length);
log('holes', [, 1, , 2].length, Object.keys([, 1, , 2]).join(), 0 in [, 1].map((x) => x), [, 'a'].findIndex((x) => x === undefined), [, 'a'].indexOf(undefined), [...[, 'a']].includes(undefined));
log('flat', [1, [2, [3, [4]]]].flat(Infinity).join(), [[1], 2].flatMap((x) => x).join(), [1, 2, 3, 4, 5].copyWithin(0, 3).join(), [1, 2, 3].fill(0, -1).join(), [1, 2, 3].at(-1), [1, 2, 3].with(-1, 9).join());
log('splice', [1, 2, 3, 4].toSpliced(-2, 1, 'x').join(), [1, 2, 3].slice(-0).join(), [3, 1, 2].findLast((x) => x < 3), String([null, undefined, [], [[]], [1, [2]]]), Array(3).toString());

// Every replacement pattern, and a replacer that reads the named groups.
const memo = 'Ada sold 120; Cy sold 120.';

log('replace', memo.replace('sold', '[$&]'), memo.replace(/(\w+) sold/, "$1's ($`|$')"), memo.replace(/(\d)/, '$$1 $10 $2'), memo.replace(/(?<who>\w+) sold (?<n>\d+)/g, '$<n> by $<who>'));
log('replacer', memo.replace(/(?<who>[A-Z]\w)(\w)/g, (match, p1, p2, offset, whole, groups) => `${groups.who}|${p2}@${offset}/${whole.length}`), 'aaa'.replaceAll('a', (m, i) => i), 'x'.replace('x', '$\''));
log('split', 'a1b2c'.split(/(\d)/).join('|'), 'a1b2c'.split(/\d/, 2).join('|'), 'abc'.split('', 2).join('|'), 'abc'.split(undefined).length, ''.split(',').length, ''.split('').length);

// JSON: replacer arrays with numbers, indents past ten, toJSON's key, and revivers.
log('json', JSON.stringify({ 1: 'one', a: 'kept', b: 'dropped' }, [1, 'a']), JSON.stringify([1], null, 20).split('\n')[1].length, JSON.stringify({ a: 1 }, null, '--------------!!').split('\n')[1]);
log('json values', JSON.stringify([undefined, () => 0, Symbol('s'), NaN, -0, new Date(0)]), JSON.stringify({ u: undefined, f() {}, d: { toJSON(key) { return 'key:' + key; } } }));
log('revive', JSON.stringify(JSON.parse('{"a":1,"b":{"c":2,"drop":3},"d":[4,5]}', function(key, value) {
    if(key === 'drop')
        return undefined;

    return Array.isArray(value) ? value.length : typeof value === 'number' ? value * 10 : value;
})), JSON.parse(' [1 , "\\u0041" ] ')[1], JSON.parse('"\\ud83d\\ude00"').length);

// Strings, padded and sliced at the edges.
log('strings', 'abc'.padStart(8, '12').padEnd(10, '!'), 'abc'.substring(2, 0), 'abc'.substr(-2, 1), 'abc'.slice(2, 0), 'abc'.at(-4), 'a-b_c'.split(/[-_]/).reverse().join(), 'Ab'.localeCompare === undefined, ' \t x \n'.trim().length);
