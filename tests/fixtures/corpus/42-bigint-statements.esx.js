// BigInt arithmetic on the right of `~=` and `~:` (GRAMMAR.md §6.8). 42-bigint-statements.ref.js
// is the reference: there, `~=` is `=` and `~:` is `:`. Outside `~=`, BigInt operators throw (CONTRACT.md D5), so every
// value is logged through String().
const sum ~= 24n + 45n;
log(String(sum));

// A FILETIME, 100 ns ticks since 1601, from two 32-bit halves, as ms since 1970.
const high = 30000000, low = 123456789;
const ticks  ~= (BigInt(high) << 32n) | BigInt(low);
const unixMs ~= (ticks - 116444736000000000n) / 10000n;
log(String(ticks), String(unixMs), Number(unixMs));

// Arithmetic: / truncates toward zero, % takes the dividend's sign, ** and the shifts.
const results ~= [7n / 2n, -7n / 2n, -7n % 3n, 2n ** 100n, -1n << 70n, (-1n << 70n) >> 69n, 12345678901234567890n * 98765432109876543210n];
log(results.map(String).join());

// Bits on two's complement, and unary minus and ~.
const bits ~= [12n & -5n, 12n | -5n, 12n ^ -5n, ~5n, -(-5n)];
log(bits.map(String).join());

// Comparisons with BigInts, Numbers and strings, by mathematical value.
const compared ~= [2n ** 64n > 2n ** 53n, 10n == 10, 10n == "10", 1n == true, 2n < 2.5, 3n > "2", 1n <= NaN, 10n != 11];
log(compared.join());

// Tests: 0n is false, in conditions, !, && and ||.
const tests ~= [0n ? "yes" : "no", !0n, 0n || 5n, 3n && 0n, 7n && 8n];
log(tests.map(String).join());

// ++, -- and the compound assignments, on names and members.
let i = 5n;
const stepped ~= i++ + ++i;
const box = { n: 10n };
box.n ~= (box.n *= 3n, box.n -= 1n, box.n--, box.n);
log(String(i), String(stepped), String(box.n));

// Numbers keep their own meaning, and a string joins.
const numbers ~= 7 / 2 + 2 ** 3;
const joined ~= "total " + 10n;
log(numbers, joined);

// Functions written after ~= keep BigInt operators wherever they run, statements' tests included.
const big ~= {
    half: (n) => n / 2n,
    sum: (list) => list.reduce((a, b) => a + b, 0n),
    count(n) {
        let steps = 0;

        while(n) {
            n -= 1n;
            steps++;
        }

        return steps;
    },
    sign(n) {
        if(n > 0n)
            return "positive";

        return n ? "negative" : "zero";
    }
};
log(String(big.half(101n)), String(big.sum([1n, 2n, 3n])), big.count(4n), big.sign(0n), big.sign(-3n));

// Class fields, and an assignment to a pattern.
class Disk {
    free ~= 2n ** 40n;
    static LIMIT ~= 2n ** 64n - 1n;
}

let low32, high32;
[low32, high32] ~= [Disk.LIMIT & 0xFFFFFFFFn, Disk.LIMIT >> 32n];
log(String(new Disk().free), String(Disk.LIMIT), String(low32), String(high32));

// Properties of an object literal, with `~:`: a computed key, a function written
// after it, `__proto__`, which still sets the prototype, and `:` beside them.
const base = { kind: "disk" };
const sizes = {
    kib ~: 2n ** 10n,
    ["mi" + "b"] ~: 2n ** 20n,
    total ~: 3n * 2n ** 30n + 5n,
    halve ~: (n) => n / 2n,
    __proto__ ~: base,
    plain: 7
};
log(String(sizes.kib), String(sizes.mib), String(sizes.total), String(sizes.halve(9n)), sizes.kind, sizes.plain);

// The spec's errors: mixing types, dividing by zero, a negative exponent, >>>.
function attempt(run) {
    try {
        return String(run());
    } catch(error) {
        return error.name;
    }
}

const errors ~= [attempt(() => 1n + 1), attempt(() => 1n / 0n), attempt(() => 2n ** -1n), attempt(() => 5n >>> 1n), attempt(() => +1n)];
log(errors.join());

// A generator and an async function.
function* doubler() {
    const value ~= (yield "ready") * 2n;

    return value;
}

const doubling = doubler();
doubling.next();
log(String(doubling.next(21n).value));

async function addOne(promise) {
    const value ~= (await promise) + 1n;

    return value;
}

addOne(Promise.resolve(41n)).then((value) => log("async", String(value)));
