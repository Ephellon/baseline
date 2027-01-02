// crypto/bignum.esx.js, the public-key algorithms' arithmetic, in both engines: the
// same numbers through each operation, printed as hex. tests/tools/bignum-check.js
// checks the module against Node's BigInt; this checks that cscript agrees with
// Node. The numbers stay small enough for the interpreter.

import { fromBytes, toBytes, fromNumber, bitLength, testBit, compare, add, subtract, multiply, shiftLeft, shiftRight, divide, mod, modInverse, montgomery, montMultiply, toMontgomery, fromMontgomery, modAdd, modSubtract, modPow } from '../../../crypto/bignum.esx.js';

let seed = 12345;

// Bytes from a linear congruential generator, the same in both engines.
const randomBytes = (length) => Array.from({ length }, () => (seed = (seed * 1103515245 + 12345) % 2147483648) >>> 16 & 0xFF);

const hex = (limbs) => {
    const bytes = toBytes(limbs, Math.max(1, Math.ceil(bitLength(limbs) / 8)));

    return bytes.map((byte) => (byte < 16 ? '0' : '') + byte.toString(16)).join('');
};

const show = (label, limbs) => console.log(label, hex(limbs));

const sizes = [1, 4, 7, 20, 33, 64];

sizing: for(const size of sizes) {
    const a = fromBytes(randomBytes(size))
        , b = fromBytes(randomBytes(Math.max(1, size - 3)))
        , m = fromBytes(randomBytes(size).map((byte, index) => index === size - 1 ? byte | 1 : byte));

    console.log('-- ' + size + ' bytes');
    show('a', a);
    show('b', b);
    console.log('bits', bitLength(a), testBit(a, 3), testBit(a, 8 * size + 5), compare(a, b), compare(b, a), compare(a, a));
    show('a + b', add(a, b));
    show('a * b', multiply(a, b));
    show('a << 37', shiftLeft(a, 37));
    show('a >> 11', shiftRight(a, 11));

    if(compare(a, b) >= 0)
        show('a - b', subtract(a, b));

    if(b.length > 0) {
        const divided = divide(a, b);

        show('a / b', divided.quotient);
        show('a % b', divided.remainder);
    }

    if(compare(m, [1]) > 0) {
        const context = montgomery(m)
            , x       = toMontgomery(context, mod(a, m))
            , y       = toMontgomery(context, mod(b, m))
            , inverse = modInverse(a, m);

        show('m', m);
        show('a * b mod m', fromMontgomery(context, montMultiply(context, x, y)));
        show('a + b mod m', fromMontgomery(context, modAdd(context, x, y)));
        show('a - b mod m', fromMontgomery(context, modSubtract(context, x, y)));
        show('a ^ b mod m', modPow(context, mod(a, m), b.slice(0, 2)));
        console.log('1 / a mod m', inverse === null ? 'none' : hex(inverse));
    }
}

console.log('toBytes short', toBytes(fromNumber(65536), 2));
show('fromNumber', fromNumber(9007199254740991));
