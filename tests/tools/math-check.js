// math-check.js
// Checks the Math functions baseline installs against Node's. The spec lets
// them approximate (§21.3.2) but lists exact results (the sign of zero, the
// infinities, NaN); those must match exactly, and so must exact powers for
// log2 / log10 and exact cubes for cbrt. On random inputs of every magnitude
// the distance from Node's result is measured in ulps. baseline.js runs in a vm
// context, where its Math functions replace the engine's.
//
// Usage: node tests/tools/math-check.js [rounds] [limit]   (rounds: 200000, limit: 3 ulps)
//
// Under cscript the exact cases depend on JScript's own Math.pow and Math.log
// as well; the number-math fixture checks them there.

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const context = vm.createContext({});

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'baseline.js'), 'utf8'), context);

const ours   = vm.runInContext('Math', context);
const rounds = Number(process.argv[2] || 200000);
const limit  = Number(process.argv[3] || 3);
const view   = new DataView(new ArrayBuffer(8));
const SINGLE = ['cbrt', 'log2', 'log10', 'log1p', 'expm1', 'sinh', 'cosh', 'tanh', 'acosh', 'asinh', 'atanh', 'trunc', 'sign'];
const EDGES  = [0, -0, Infinity, -Infinity, NaN, 1, -1, 0.5, -0.5, 2, 1e-300, 5e-324, -5e-324, Number.MAX_VALUE, -Number.MAX_VALUE, 1e-10, -1e-10, 20, 21.5, 22.5, 700, 709.5, 710, -710, 711];

let failures = 0;

/*
 * ulps
 * How many representable doubles lie between two results; 0 when they are the
 * same value (NaN equals NaN, and -0 differs from +0), Infinity when their
 * signs or finiteness differ.
 */
function ulps(a, b) {
    if(Object.is(a, b))
        return 0;

    if(false
        || !Number.isFinite(a)
        || !Number.isFinite(b)
        || Math.sign(a) !== Math.sign(b)
        || Object.is(a, -0) !== Object.is(b, -0)
    )
        return Infinity;

    view.setFloat64(0, a);
    const x = view.getBigInt64(0);
    view.setFloat64(0, b);
    const y = view.getBigInt64(0);

    return Number(x > y ? x - y : y - x);
}

/*
 * report
 * Prints a failure, the first twenty in full.
 */
function report(text) {
    if(failures++ < 20)
        console.log('FAIL  ' + text);
}

let seed = 20261223;

const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const any    = () => (random() < 0.5 ? -1 : 1) * random() * Math.pow(10, Math.floor(random() * 80) - 40);

names: for(const name of SINGLE) {
    let worst = 0;

    edges: for(const x of EDGES)
        if(!Object.is(ours[name](x), Math[name](x)) && ulps(ours[name](x), Math[name](x)) > limit)
            report(`${name}(${x}): expected ${Math[name](x)}, got ${ours[name](x)}`);

    counting: for(let index = 0; index < rounds; index++) {
        const x = any(), distance = ulps(ours[name](x), Math[name](x));

        worst = Math.max(worst, distance);

        if(distance > limit)
            report(`${name}(${x}): expected ${Math[name](x)}, got ${ours[name](x)} (${distance} ulps)`);
    }

    console.log(`${name.padEnd(6)} worst ${worst} ulps over ${rounds} random inputs`);
}

// Exact zeros and infinities must match bit for bit.
names: for(const name of SINGLE)
    exact_values: for(const x of [0, -0, Infinity, -Infinity, NaN])
        if(!Object.is(ours[name](x), Math[name](x)))
            report(`${name}(${x}): expected ${Math[name](x)}, got ${ours[name](x)}`);

// Exact powers and cubes.
counting: for(let k = -1074; k <= 1023; k++)
    if(ours.log2(Math.pow(2, k)) !== k)
        report(`log2(2^${k}) is ${ours.log2(Math.pow(2, k))}`);

counting: for(let k = -22; k <= 22; k++)
    if(ours.log10(Number('1e' + k)) !== k)
        report(`log10(1e${k}) is ${ours.log10(Number('1e' + k))}`);

integers: for(let n = -100000; n <= 100000; n++)
    if(!Object.is(ours.cbrt(n * n * n), n === 0 ? 0 : n))
        report(`cbrt(${n}^3) is ${ours.cbrt(n * n * n)}`);

// hypot: every argument converted, an infinity before NaN, no overflow or underflow.
let worst = 0;

counting: for(let index = 0; index < rounds; index++) {
    const a = (random() - 0.5) * Math.pow(10, Math.floor(random() * 600) - 300);
    const b = (random() - 0.5) * Math.pow(10, Math.floor(random() * 600) - 300);
    const distance = ulps(ours.hypot(a, b), Math.hypot(a, b));

    worst = Math.max(worst, distance);

    if(distance > limit)
        report(`hypot(${a}, ${b}): expected ${Math.hypot(a, b)}, got ${ours.hypot(a, b)} (${distance} ulps)`);
}

argses: for(const args of [[], [-0], [NaN, Infinity], [Infinity, NaN], [-Infinity], [NaN, 1], [3, 4], [1e300, 1e300], [1e-300, 1e-300], [0, -0]])
    if(!Object.is(ours.hypot(...args), Math.hypot(...args)))
        report(`hypot(${args.join(', ')}): expected ${Math.hypot(...args)}, got ${ours.hypot(...args)}`);

if(ours.hypot.length !== 2)
    report(`hypot.length is ${ours.hypot.length}`);

console.log(`hypot  worst ${worst} ulps over ${rounds} random pairs`);

// round is exact: a half rounds up, and neither 0.49999999999999994 nor an odd
// integer above 2^52 moves.
edges: for(const x of [...EDGES, 0.49999999999999994, -0.49999999999999994, 4503599627370497, -4503599627370497, 4503599627370495.5, -4503599627370495.5, 2 ** 53 - 1, -0.4, 1.5, -1.5, 2.5, -2.5])
    if(!Object.is(ours.round(x), Math.round(x)))
        report(`round(${x}): expected ${Math.round(x)}, got ${ours.round(x)}`);

counting: for(let index = 0; index < rounds; index++) {
    const half = (Math.floor(random() * 2 ** 53) - 2 ** 52) / 2, x = any();

    values: for(const value of [half, x, half + 2 ** 52])
        if(!Object.is(ours.round(value), Math.round(value)))
            report(`round(${value}): expected ${Math.round(value)}, got ${ours.round(value)}`);
}

// max and min convert every argument first; NaN wins, and +0 is above -0.
argses: for(const args of [[], ['5'], ['7', '10'], [[2], '3'], [-0, 0], [0, -0], [-0], [NaN, 1], [1, NaN], [null], [undefined], [true], [Infinity, -Infinity], [3, 1, 2]])
    names: for(const name of ['max', 'min'])
        if(!Object.is(ours[name](...args), Math[name](...args)))
            report(`${name}(${args.map((a) => JSON.stringify(a)).join(', ')}): expected ${Math[name](...args)}, got ${ours[name](...args)}`);

let calls = 0;
const counted = { valueOf: () => ++calls };

ours.max(counted, NaN, counted);
ours.min(counted, NaN, counted);

if(calls !== 4)
    report(`max and min converted ${calls} of 4 arguments`);

names: for(const name of ['max', 'min'])
    if(ours[name].length !== 2)
        report(`${name}.length is ${ours[name].length}`);

console.log('round, max and min checked exactly');
console.log(failures ? `${failures} failures` : 'every check passes');
process.exitCode = failures ? 1 : 0;
