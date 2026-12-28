// bigint-check.js
// Checks the runtime's numeric operators for the right of `~=` (baseline.math*,
// baseline.truthy; GRAMMAR.md §6.8, R-BIGINT-2) against Node's own BigInt
// arithmetic: random values of every size and sign, the edges of its 10^7 limbs
// and powers of two, through every binary, relational, shift, unary and update
// operator; BigInts against Numbers and strings, both ways round; the spec's
// errors (mixing types, dividing by zero, a negative exponent, >>>); and Numbers
// alone, which keep their own meaning. baseline.js runs in a vm context.
//
// Usage: node tests/tools/bigint-check.js [rounds]   (rounds: 3000)

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const context = vm.createContext({});

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'baseline.js'), 'utf8'), context);

const bl     = vm.runInContext('baseline', context);
const rounds = Number(process.argv[2] || 3000);

const BINARY    = { '+': 'mathAdd', '-': 'mathSubtract', '*': 'mathMultiply', '/': 'mathDivide', '%': 'mathRemainder', '&': 'mathAnd', '|': 'mathOr', '^': 'mathXor' };
const RELATIONS = { '<': 'mathLess', '>': 'mathGreater', '<=': 'mathLessEqual', '>=': 'mathGreaterEqual', '==': 'mathEqual', '!=': 'mathNotEqual' };

// Node's operators, by name, for the reference.
const NATIVE = {
    '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b
    , '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b
    , '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b
    , '==': (a, b) => a == b, '!=': (a, b) => a != b
};

let failures = 0, checks = 0, seed = 20261227;

const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

/*
 * randomBig
 * A BigInt: small and edge values, powers of two and of 10^7 around their
 * neighbors, or random digits, short ones more often than long ones.
 */
function randomBig() {
    const kind = random();

    if(kind < 0.1)
        return [0n, 1n, -1n, 2n, -2n, 9999999n, 10000000n, -10000000n, 10000001n][Math.floor(random() * 9)];

    if(kind < 0.2)
        return (random() < 0.5 ? -1n : 1n) * (2n ** BigInt(Math.floor(random() * 200)) + BigInt(Math.floor(random() * 3)) - 1n);

    if(kind < 0.3)
        return (random() < 0.5 ? -1n : 1n) * (10000000n ** BigInt(Math.floor(random() * 6)) - BigInt(Math.floor(random() * 2)));

    const digits = 1 + Math.floor(random() * (random() < 0.7 ? 30 : 200));
    let text = String(1 + Math.floor(random() * 9));

    counting: for(let index = 1; index < digits; ++index)
        text += Math.floor(random() * 10);

    return (random() < 0.5 ? -1n : 1n) * BigInt(text);
}

const ours = (value) => bl.bigint(String(value));
const back = (value) => bl.typeOf(value) === 'bigint' ? BigInt(String(value)) : value;

/*
 * outcome
 * A run's value, or the name of the error it threw.
 */
function outcome(run) {
    try {
        return { value: run() };
    } catch(error) {
        return { error: error.name };
    }
}

/*
 * check
 * Compares one of the runtime's results with Node's, printing the first twenty
 * that differ.
 */
function check(name, expected, actual, operands) {
    const want = outcome(expected)
        , got  = outcome(() => back(actual()))
        , same = want.error != null ? got.error === want.error : got.error == null && (got.value === want.value || (Number.isNaN(want.value) && Number.isNaN(got.value)));

    checks++;

    if(!same && failures++ < 20)
        console.log('FAIL  ' + name + ' ' + operands.map(String).join(', ') + ': expected ' + (want.error || String(want.value)) + ', got ' + (got.error || String(got.value)));
}

rounds: for(let round = 0; round < rounds; ++round) {
    const x = randomBig()
        , y = randomBig()
        , n = random() < 0.5 ? Number(y) : [NaN, Infinity, -Infinity, 0.5, -0.5, 1e300, Number(x) + 0.5, Number(x)][Math.floor(random() * 8)]
        , s = random() < 0.5 ? String(y) : ['', ' 12 ', '0x1f', 'abc', '1e3', String(x)][Math.floor(random() * 6)]
        , shift    = BigInt(Math.floor(random() * 300) - 150)
        , exponent = BigInt(Math.floor(random() * 12) - 1);

    operators: for(const operator in BINARY)
        check(operator, () => NATIVE[operator](x, y), () => bl[BINARY[operator]](ours(x), ours(y)), [x, y]);

    operators: for(const operator in RELATIONS) {
        check(operator, () => NATIVE[operator](x, y), () => bl[RELATIONS[operator]](ours(x), ours(y)), [x, y]);
        check(operator + ' Number', () => NATIVE[operator](x, n), () => bl[RELATIONS[operator]](ours(x), n), [x, n]);
        check(operator + ' Number first', () => NATIVE[operator](n, x), () => bl[RELATIONS[operator]](n, ours(x)), [n, x]);
        check(operator + ' string', () => NATIVE[operator](x, s), () => bl[RELATIONS[operator]](ours(x), s), [x, JSON.stringify(s)]);
        check(operator + ' string first', () => NATIVE[operator](s, x), () => bl[RELATIONS[operator]](s, ours(x)), [JSON.stringify(s), x]);
    }

    check('+ string', () => x + s, () => bl.mathAdd(ours(x), s), [x, JSON.stringify(s)]);
    check('* Number', () => x * 1, () => bl.mathMultiply(ours(x), 1), [x]);
    check('<<', () => x << shift, () => bl.mathShiftLeft(ours(x), ours(shift)), [x, shift]);
    check('>>', () => x >> shift, () => bl.mathShiftRight(ours(x), ours(shift)), [x, shift]);
    check('>>>', () => x >>> shift, () => bl.mathShiftRightUnsigned(ours(x), ours(shift)), [x, shift]);
    check('**', () => x ** exponent, () => bl.mathExponent(ours(x), ours(exponent)), [x, exponent]);
    check('unary -', () => -x, () => bl.mathNegate(ours(x)), [x]);
    check('~', () => ~x, () => bl.mathNot(ours(x)), [x]);
    check('++', () => x + 1n, () => bl.mathStep(ours(x), true), [x]);
    check('--', () => x - 1n, () => bl.mathStep(ours(x), false), [x]);
    check('ToBoolean', () => !!x, () => bl.truthy(ours(x)), [x]);
    check('unary +', () => +x, () => bl.mathPlus(ours(x)), [x]);
}

// Numbers, and values that convert to them, keep their own meaning.
looping: for(const [a, b] of [[7, 2], [-7, 2], [2, 10], [1, 0], ['3', 4], [true, 2], [null, 5], [undefined, 1]]) {
    operators: for(const operator in BINARY)
        check(operator + ' Numbers', () => NATIVE[operator](a, b), () => bl[BINARY[operator]](a, b), [a, b]);

    operators: for(const operator in RELATIONS)
        check(operator + ' Numbers', () => NATIVE[operator](a, b), () => bl[RELATIONS[operator]](a, b), [a, b]);

    check('** Numbers', () => a ** b, () => bl.mathExponent(a, b), [a, b]);
}

console.log(checks + ' checks, ' + failures + ' failure(s)');
process.exitCode = failures === 0 ? 0 : 1;
