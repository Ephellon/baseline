// Corpus §20: for...of over arrays, strings, entries, generators, Maps.
const foArr = [];
for (const v of [1, 2, 3]) foArr.push(v);

const foStr = [];
for (const ch of "hello") foStr.push(ch);

for (const [k, v] of [["a", 1], ["b", 2]]) {
    foArr.push(`${k}:${v}`);
}

function* counter(start, end) {
    for (let i = start; i <= end; i++) yield i;
}

for (const v of counter(1, 3)) foArr.push(v);

log(foArr, foStr);

const pairs = [];
for (const [k, v] of new Map([["x", 1], ["y", 2]])) pairs.push(k + v);
log(pairs);

// Strings iterate by code point, so an astral character is one step of length 2.
const lengths = [];
for (const ch of "a\u{1F600}b") lengths.push(ch.length);
log(lengths);
