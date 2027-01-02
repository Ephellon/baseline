// bignum-check.js
// Checks crypto/bignum.esx.js, the public-key algorithms' arithmetic, against Node's
// own BigInt: random numbers of every length up to 4200 bits, the edges of its 26-bit
// limbs and powers of two, through bytes both ways, the four operations, shifts,
// bits, the inverse modulo a number, and Montgomery's multiplication, sums,
// differences and powers modulo an odd number. The module runs under Node here;
// tests/crypto's bignum fixture runs it under cscript too, so the two engines agree.
//
// Usage: node tests/tools/bignum-check.js [rounds]   (rounds: 400)

'use strict';

const path = require('path');
const url  = require('url');

const rounds = Number(process.argv[2] || 400);

let failures = 0, checks = 0, seed = 20270101;

const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// A number's limbs, from a BigInt, and the BigInt back.
const limbsOf = (value) => {
    const limbs = [];

    splitting: for(; value > 0n; value >>= 26n)
        limbs.push(Number(value & 0x3FFFFFFn));

    return limbs;
};

const valueOf = (limbs) => limbs.reduceRight((value, limb) => value << 26n | BigInt(limb), 0n);

const bytesOf = (value, length) => Array.from({ length }, (unused, index) => Number(value >> BigInt(8 * (length - 1 - index)) & 0xFFn));

/*
 * randomBig
 * A non-negative BigInt of up to `bits` bits: an edge of the limbs or of a power of
 * two, or random bits, often with long runs of ones or zeros.
 */
function randomBig(bits) {
    const kind = random();

    if(kind < 0.1)
        return [0n, 1n, 2n, 0x3FFFFFFn, 0x4000000n, 0x4000001n, (1n << 52n) - 1n, 1n << 52n][Math.floor(random() * 8)];

    if(kind < 0.25)
        return (1n << BigInt(Math.floor(random() * bits))) + BigInt(Math.floor(random() * 3)) - 1n;

    const length = 1 + Math.floor(random() * bits);
    let value = 0n;

    bits: for(let index = 0; index < length; ++index) {
        const run = kind < 0.4 ? (random() < 0.5 ? 1n : 0n) : BigInt(Math.floor(random() * 2));

        value = value << 1n | run;
    }

    return value;
}

// An odd number above 1, for a modulus.
const randomOdd = (bits) => {
    const value = randomBig(bits) | 1n;

    return value > 1n ? value : 3n;
};

/*
 * check
 * Counts one check, and prints it when it fails: the first 20 of them.
 */
function check(label, got, wanted) {
    ++checks;

    if(got !== wanted) {
        ++failures;

        if(failures <= 20)
            console.log('FAILED ' + label + ': got ' + got + ', wanted ' + wanted);
    }
}

/*
 * modPowBig
 * base^exponent modulo m, by squaring, on BigInts: the reference for modPow.
 */
function modPowBig(base, exponent, m) {
    let result = 1n;

    base %= m;

    squaring: for(; exponent > 0n; exponent >>= 1n) {
        if(exponent & 1n)
            result = result * base % m;

        base = base * base % m;
    }

    return result % m;
}

/*
 * inverseBig
 * The inverse of a modulo m on BigInts, or null when they share a factor: the
 * reference for modInverse.
 */
function inverseBig(a, m) {
    let [r0, r1, s0, s1] = [m, a % m, 0n, 1n];

    euclid: while(r1 !== 0n) {
        const q = r0 / r1;

        [r0, r1] = [r1, r0 - q * r1];
        [s0, s1] = [s1, s0 - q * s1];
    }

    return r0 === 1n ? ((s0 % m) + m) % m : null;
}

/*
 * main
 * Loads the module and runs the rounds, each at one of the sizes in turn.
 */
async function main() {
    // The module is ESX, a .js file Node reads as a module only after trying it as a
    // script, which it warns about.
    process.removeAllListeners('warning');

    const big = await import(url.pathToFileURL(path.join(__dirname, '..', '..', 'crypto', 'bignum.esx.js')).href);
    const sizes = [8, 30, 60, 130, 260, 530, 1100, 2100, 4200];

    rounding: for(let round = 0; round < rounds; ++round) {
        const bits = sizes[round % sizes.length]
            , a    = randomBig(bits)
            , b    = randomBig(bits)
            , la   = limbsOf(a)
            , lb   = limbsOf(b);

        // Bytes, both ways, with room to spare and with none.
        const length = Math.ceil(big.bitLength(la) / 8) + Math.floor(random() * 3);

        check('fromBytes ' + a, valueOf(big.fromBytes(bytesOf(a, length))), a);
        check('toBytes ' + a, String(big.toBytes(la, length)), String(bytesOf(a, length)));

        if(a > 255n)
            check('toBytes short ' + a, big.toBytes(la, Math.ceil(a.toString(2).length / 8) - 1), null);

        check('bitLength ' + a, big.bitLength(la), a === 0n ? 0 : a.toString(2).length);
        check('compare ' + a + ' ' + b, big.compare(la, lb), a < b ? -1 : a > b ? 1 : 0);
        check('add ' + a + ' ' + b, valueOf(big.add(la, lb)), a + b);
        check('multiply ' + a + ' ' + b, valueOf(big.multiply(la, lb)), a * b);

        if(a >= b)
            check('subtract ' + a + ' ' + b, valueOf(big.subtract(la, lb)), a - b);

        const shift = Math.floor(random() * 90);

        check('shiftLeft ' + a + ' ' + shift, valueOf(big.shiftLeft(la, shift)), a << BigInt(shift));
        check('shiftRight ' + a + ' ' + shift, valueOf(big.shiftRight(la, shift)), a >> BigInt(shift));

        const bit = Math.floor(random() * (bits + 30));

        check('testBit ' + a + ' ' + bit, big.testBit(la, bit), (a >> BigInt(bit) & 1n) === 1n);

        // A divisor shorter than the dividend, more often than not.
        const divisor = b === 0n ? 7n : random() < 0.7 ? b >> BigInt(Math.floor(random() * bits)) || 3n : b
            , divided = big.divide(limbsOf(a), limbsOf(divisor));

        check('quotient ' + a + ' ' + divisor, valueOf(divided.quotient), a / divisor);
        check('remainder ' + a + ' ' + divisor, valueOf(divided.remainder), a % divisor);

        // Modulo an odd number: Montgomery's form, and powers.
        const m       = randomOdd(Math.min(bits, 2100))
            , context = big.montgomery(limbsOf(m))
            , x       = a % m
            , y       = b % m
            , R       = 1n << BigInt(26 * context.size)
            , mx      = big.toMontgomery(context, limbsOf(x))
            , my      = big.toMontgomery(context, limbsOf(y));

        check('toMontgomery ' + x + ' ' + m, valueOf(mx), x * R % m);
        check('montMultiply ' + x + ' ' + y + ' ' + m, valueOf(big.fromMontgomery(context, big.montMultiply(context, mx, my))), x * y % m);
        check('modAdd ' + x + ' ' + y + ' ' + m, valueOf(big.fromMontgomery(context, big.modAdd(context, mx, my))), (x + y) % m);
        check('modSubtract ' + x + ' ' + y + ' ' + m, valueOf(big.fromMontgomery(context, big.modSubtract(context, mx, my))), ((x - y) % m + m) % m);

        const exponent = round % 5 === 0 ? randomBig(bits) : randomBig(Math.min(bits, 300));

        check('modPow ' + x + ' ' + exponent + ' ' + m, valueOf(big.modPow(context, limbsOf(x), limbsOf(exponent))), modPowBig(x, exponent, m));

        if(m > 1n) {
            const inverse = big.modInverse(limbsOf(a), limbsOf(m));

            check('modInverse ' + a + ' ' + m, inverse === null ? null : valueOf(inverse), inverseBig(a, m));
        }
    } // :rounding

    console.log(checks + ' checks, ' + failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
