// Corpus §8: array destructuring, nested patterns, and patterns in parameters.
const [fa, fb, fc]          = [10, 20, 30];
const [, skip1, skip2]      = [1, 2, 3];
const [head, ...tail]       = [1, 2, 3, 4, 5];
const [withDef = 99]        = [];
const [ea = 0, eb = 0]      = [7];
const [[aa, ab], [ac, ad]]  = [[1, 2], [3, 4]];

log(fa, fb, fc, skip1, skip2, head, tail, withDef, ea, eb, aa, ab, ac, ad);

function dParams({ x: px = 0, y: py = 0 } = {}) {
    return px + py;
}

function dArray([first = -1, second = -1] = []) {
    return first * second;
}

log(dParams(), dParams({ x: 3 }), dArray(), dArray([4, 5]));

// Array patterns use the iterator protocol, so strings work too.
var [s1, s2] = "hi";
log(s1, s2);

let p = 1, q = 2;
[p, q] = [q, p];
log(p, q);
