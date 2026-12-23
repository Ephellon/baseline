// Corpus §7: object destructuring.
const { x: ox, y: oy = 10 }             = { x: 5 };
const { a: da, ...dRest }               = { a: 1, b: 2, c: 3 };
const { p: { q: nested1 } }             = { p: { q: 42 } };
const { fn: dFn = () => "default" }     = {};

let dObj = { alpha: 1, beta: 2, gamma: 3 };
const { alpha, beta, ...dTail } = dObj;

log(ox, oy, da, dRest, nested1, dFn(), alpha, beta, dTail);

// Properties are read once each, in pattern order.
var order = [];
var source = {
    get a() { order.push('a'); return 1; },
    get b() { order.push('b'); return 2; }
};
var { b: rb, a: ra } = source;

log(order, ra, rb);

try {
    const { missing } = null;
} catch(e) {
    log(e);
}
