// curve25519.esx.js
// Ed25519 signatures (RFC 8032 §5.1) and the X25519 function (RFC 7748 §5), over
// arrays of byte values, for crypto.subtle: both work modulo the prime p = 2^255 - 19,
// on two forms of one curve. bignum.esx.js does the arithmetic.
//
// A field element is kept in Montgomery's form (bignum's montgomery). Ed25519's
// points are extended twisted Edwards coordinates (X : Y : Z : T), with x = X/Z,
// y = Y/Z and xy = T/Z, whose addition works for every pair of points, the same
// point twice and the neutral point included (RFC 8032 §5.1.4). X25519 climbs
// Montgomery's ladder on u alone (RFC 7748 §5).
//
// Numbers go in and out as RFC 8032's and RFC 7748's little-endian bytes. Nothing
// here runs in constant time.

import { fromBytes, toBytes, fromNumber, bitLength, testBit, compare, add, subtract, multiply, shiftLeft, shiftRight, mod, modInverse, padded, montgomery, montMultiply, toMontgomery, fromMontgomery, modAdd, modSubtract } from './bignum.esx.js';
import { digest } from './hashing.esx.js';

// p = 2^255 - 19, and the field's context.
const P     = subtract(shiftLeft([1], 255), fromNumber(19));
const FIELD = montgomery(P);

// The order of Ed25519's base point, L = 2^252 + 27742317777372353535851937790883648493
// (RFC 8032 §5.1).
const L = fromHex('1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed');

// In Montgomery's form: 0, 1, Ed25519's d = -121665/121666 and 2d, the square root
// of -1 (2^((p - 1)/4)), and X25519's (486662 - 2)/4 = 121665.
const ZERO    = padded([], FIELD.size);
const ONE     = FIELD.one;
const D       = element(fromHex('52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3'));
const D2      = modAdd(FIELD, D, D);
const ROOT    = element(fromHex('2b8324804fc1df0b2b4d00993dfbd7a72f431806ad2fe478c4ee1b274a0ea0b0'));
const A24     = element(fromNumber(121665));

// Ed25519's base point B (RFC 8032 §5.1): y = 4/5, and x the even root.
const BASE = point(fromHex('216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a'), fromHex('6666666666666666666666666666666666666666666666666666666666666658'));

// (p - 5)/8, the exponent of a square root's candidate (RFC 8032 §5.1.3 step 2).
const ROOT_EXPONENT = shiftRight(subtract(P, fromNumber(5)), 3);

/**
 * A number from hex digits.
 *
 * @param {string} hex
 * @returns {number[]}
 */
function fromHex(hex /*:string*/) /*:number[]*/ {
    const bytes = [];

    pairs: for(let index = 0; index < hex.length; index += 2)
        bytes.push(parseInt(hex.slice(index, index + 2), 16));

    return fromBytes(bytes);
}

/**
 * A number below p in the field's form.
 *
 * @param {number[]} limbs
 * @returns {number[]}
 */
function element(limbs /*:number[]*/) /*:number[]*/ {
    return toMontgomery(FIELD, limbs);
}

/**
 * The field's product of two elements.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
function times(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    return montMultiply(FIELD, a, b);
}

/**
 * The field's sum of two elements.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
function plus(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    return modAdd(FIELD, a, b);
}

/**
 * The field's difference of two elements.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
function minus(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    return modSubtract(FIELD, a, b);
}

/**
 * Whether two elements are equal.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {boolean}
 */
function same(a /*:number[]*/, b /*:number[]*/) /*:boolean*/ {
    limbs: for(let index = 0; index < a.length; ++index)
        if(a[index] !== b[index])
            return false;

    return true;
}

/**
 * An element's inverse, by the extended Euclidean algorithm on its value: 0 for 0,
 * as RFC 7748's x^(p - 2) gives.
 *
 * @param {number[]} a
 * @returns {number[]}
 */
function invert(a /*:number[]*/) /*:number[]*/ {
    const inverse = modInverse(fromMontgomery(FIELD, a), P);

    return inverse === null ? ZERO : element(inverse);
}

/**
 * An element to a power, four bits at a time.
 *
 * @param {number[]} base
 * @param {number[]} exponent
 * @returns {number[]}
 */
function power(base /*:number[]*/, exponent /*:number[]*/) /*:number[]*/ {
    const table = [ONE, base];

    powers: for(let index = 2; index < 16; ++index)
        table.push(times(table[index - 1], base));

    let result = ONE;

    windows: for(let top = Math.ceil(bitLength(exponent) / 4) * 4 - 1; top >= 0; top -= 4) {
        let value = 0;

        squaring: for(let bit = top; bit > top - 4; --bit) {
            result = times(result, result);
            value  = value * 2 + (testBit(exponent, bit) ? 1 : 0);
        }

        result = times(result, table[value]);
    } // :windows

    return result;
}

/**
 * Bytes, little-endian, as a number.
 *
 * @param {number[]} bytes
 * @returns {number[]}
 */
function fromLittle(bytes /*:number[]*/) /*:number[]*/ {
    return fromBytes(bytes.slice().reverse());
}

/**
 * A number as 32 bytes, little-endian.
 *
 * @param {number[]} limbs - below 2^256
 * @returns {number[]}
 */
function toLittle(limbs /*:number[]*/) /*:number[]*/ {
    return toBytes(limbs, 32).reverse();
}

/**
 * The point (x, y), for x and y below p, in extended coordinates.
 *
 * @param {number[]} x
 * @param {number[]} y
 * @returns {object}
 */
function point(x /*:number[]*/, y /*:number[]*/) /*:object*/ {
    const ex = element(x)
        , ey = element(y);

    return { x: ex, y: ey, z: ONE, t: times(ex, ey) };
}

// The neutral point, (0, 1).
const NEUTRAL = { x: ZERO, y: ONE, z: ONE, t: ZERO };

/**
 * The sum of two points (RFC 8032 §5.1.4's addition, for a = -1).
 *
 * @param {object} p
 * @param {object} q
 * @returns {object}
 */
function addPoints(p /*:object*/, q /*:object*/) /*:object*/ {
    const a = times(minus(p.y, p.x), minus(q.y, q.x))
        , b = times(plus(p.y, p.x), plus(q.y, q.x))
        , c = times(times(p.t, D2), q.t)
        , d = times(plus(p.z, p.z), q.z)
        , e = minus(b, a)
        , f = minus(d, c)
        , g = plus(d, c)
        , h = plus(b, a);

    return { x: times(e, f), y: times(g, h), z: times(f, g), t: times(e, h) };
}

/**
 * A point doubled (RFC 8032 §5.1.4's doubling).
 *
 * @param {object} p
 * @returns {object}
 */
function double(p /*:object*/) /*:object*/ {
    const a = times(p.x, p.x)
        , b = times(p.y, p.y)
        , z = times(p.z, p.z)
        , c = plus(z, z)
        , h = plus(a, b)
        , sum = plus(p.x, p.y)
        , e = minus(h, times(sum, sum))
        , g = minus(a, b)
        , f = plus(c, g);

    return { x: times(e, f), y: times(g, h), z: times(f, g), t: times(e, h) };
}

/**
 * The 16 multiples of a point, 0 to 15 times it.
 *
 * @param {object} p
 * @returns {object[]}
 */
function multiples(p /*:object*/) /*:object[]*/ {
    const table = [NEUTRAL, p];

    adding: for(let index = 2; index < 16; ++index)
        table.push(addPoints(table[index - 1], p));

    return table;
}

/**
 * [a]P + [b]Q, four bits of each scalar at a time (Straus's method): a doubling for
 * every bit, and an addition for each window of either.
 *
 * @param {number[]} a
 * @param {object} p
 * @param {number[]} b - or null, for [a]P alone
 * @param {object} q
 * @returns {object}
 */
function multiplyPoints(a /*:number[]*/, p /*:object*/, b /*:?number[]*/, q /*:?object*/) /*:object*/ {
    const first  = multiples(p)
        , second = b === null ? null : multiples(q)
        , bits   = b === null || bitLength(a) > bitLength(b) ? bitLength(a) : bitLength(b);

    let result = NEUTRAL;

    windows: for(let top = Math.ceil(bits / 4) * 4 - 1; top >= 0; top -= 4) {
        let x = 0
            , y = 0;

        doubling: for(let bit = top; bit > top - 4; --bit) {
            result = double(result);
            x = x * 2 + (testBit(a, bit) ? 1 : 0);
            y = b === null ? 0 : y * 2 + (testBit(b, bit) ? 1 : 0);
        }

        if(x !== 0)
            result = addPoints(result, first[x]);

        if(y !== 0)
            result = addPoints(result, second[y]);
    } // :windows

    return result;
}

/**
 * Whether two points are one (X1·Z2 = X2·Z1 and Y1·Z2 = Y2·Z1).
 *
 * @param {object} p
 * @param {object} q
 * @returns {boolean}
 */
function samePoint(p /*:object*/, q /*:object*/) /*:boolean*/ {
    return same(times(p.x, q.z), times(q.x, p.z)) && same(times(p.y, q.z), times(q.y, p.z));
}

/**
 * Whether a point's order divides 8: [8]P is the neutral point.
 *
 * @param {object} p
 * @returns {boolean}
 */
function smallOrder(p /*:object*/) /*:boolean*/ {
    const eight = double(double(double(p)));

    return same(eight.x, ZERO) && same(eight.y, eight.z);
}

/**
 * A point as 32 bytes (RFC 8032 §5.1.2): y, little-endian, with x's low bit on top.
 *
 * @param {object} p
 * @returns {number[]}
 */
function encodePoint(p /*:object*/) /*:number[]*/ {
    const inverse = invert(p.z)
        , x       = fromMontgomery(FIELD, times(p.x, inverse))
        , bytes   = toLittle(fromMontgomery(FIELD, times(p.y, inverse)));

    if(testBit(x, 0))
        bytes[31] |= 0x80;

    return bytes;
}

/**
 * A point from its 32 bytes (RFC 8032 §5.1.3), or null for bytes that encode none.
 *
 * @param {number[]} bytes
 * @returns {?object}
 */
function decodePoint(bytes /*:number[]*/) /*:?object*/ {
    const sign  = bytes[31] >>> 7
        , low   = bytes.slice();

    low[31] &= 0x7F;

    const y = fromLittle(low);

    if(compare(y, P) >= 0)
        return null;

    // x^2 = (y^2 - 1) / (d·y^2 + 1) = u/v: its candidate root is u·v^3·(u·v^7)^((p - 5)/8).
    const ey  = element(y)
        , y2  = times(ey, ey)
        , u   = minus(y2, ONE)
        , v   = plus(times(D, y2), ONE)
        , v3  = times(times(v, v), v)
        , v7  = times(times(v3, v3), v);

    let x = times(times(u, v3), power(times(u, v7), ROOT_EXPONENT));

    const check = times(v, times(x, x));

    if(!same(check, u)) {
        if(!same(check, minus(ZERO, u)))
            return null;

        x = times(x, ROOT);
    }

    const value = fromMontgomery(FIELD, x);

    if(value.length === 0 && sign === 1)
        return null;

    if((testBit(value, 0) ? 1 : 0) !== sign)
        x = minus(ZERO, x);

    return { x, y: ey, z: ONE, t: times(x, ey) };
}

/**
 * SHA-512 of some byte strings one after another, as a number modulo L, read
 * little-endian (RFC 8032 §5.1.6 steps 2 and 4).
 *
 * @param {number[][]} parts
 * @returns {number[]}
 */
function hashScalar(...parts /*:number[][]*/) /*:number[]*/ {
    return mod(fromLittle(digest('SHA-512', [].concat(...parts))), L);
}

/**
 * A private key's secret scalar s and its prefix (RFC 8032 §5.1.5): SHA-512 of the
 * 32-byte seed, its first half pruned.
 *
 * @param {number[]} seed
 * @returns {object} { scalar, prefix }
 */
function expandSeed(seed /*:number[]*/) /*:object*/ {
    const hash  = digest('SHA-512', seed)
        , first = hash.slice(0, 32);

    first[0]  &= 0xF8;
    first[31]  = first[31] & 0x7F | 0x40;

    return { scalar: fromLittle(first), prefix: hash.slice(32) };
}

/**
 * The public key of a 32-byte Ed25519 private key: A = [s]B, encoded.
 *
 * @param {number[]} seed
 * @returns {number[]}
 */
export function ed25519PublicKey(seed /*:number[]*/) /*:number[]*/ {
    return encodePoint(multiplyPoints(expandSeed(seed).scalar, BASE, null, null));
}

/**
 * An Ed25519 signature (RFC 8032 §5.1.6): R, then S, 64 bytes.
 *
 * @param {number[]} seed      - the private key
 * @param {number[]} publicKey - its public key, encoded
 * @param {number[]} message
 * @returns {number[]}
 */
export function ed25519Sign(seed /*:number[]*/, publicKey /*:number[]*/, message /*:number[]*/) /*:number[]*/ {
    const expanded = expandSeed(seed)
        , r        = hashScalar(expanded.prefix, message)
        , encoded  = encodePoint(multiplyPoints(r, BASE, null, null))
        , k        = hashScalar(encoded, publicKey, message)
        , s        = mod(add(r, multiply(k, expanded.scalar)), L);

    return [...encoded, ...toLittle(s)];
}

/**
 * Whether an Ed25519 signature is a message's (RFC 8032 §5.1.7, and the Web
 * Cryptography API's §25.3.2): false for a public key or an R that is no point or has
 * a small order, for an S of L or more, or when [S]B is not R + [k]A, the cofactorless
 * equation, tested as [S]B + [k](-A) = R.
 *
 * @param {number[]} publicKey - 32 bytes
 * @param {number[]} signature
 * @param {number[]} message
 * @returns {boolean}
 */
export function ed25519Verify(publicKey /*:number[]*/, signature /*:number[]*/, message /*:number[]*/) /*:boolean*/ {
    if(publicKey.length !== 32 || signature.length !== 64)
        return false;

    const a = decodePoint(publicKey);

    if(a === null || smallOrder(a))
        return false;

    const encoded = signature.slice(0, 32)
        , r       = decodePoint(encoded);

    if(r === null || smallOrder(r))
        return false;

    const s = fromLittle(signature.slice(32));

    if(compare(s, L) >= 0)
        return false;

    const k        = hashScalar(encoded, publicKey, message)
        , negative = { x: minus(ZERO, a.x), y: a.y, z: a.z, t: minus(ZERO, a.t) };

    return samePoint(multiplyPoints(s, BASE, k, negative), r);
}

/**
 * The X25519 function (RFC 7748 §5): a 32-byte scalar, pruned, times the point whose
 * u, little-endian with its top bit dropped, is given; u itself, 32 bytes.
 *
 * @param {number[]} scalar
 * @param {number[]} coordinate
 * @returns {number[]}
 */
export function x25519(scalar /*:number[]*/, coordinate /*:number[]*/) /*:number[]*/ {
    const k = scalar.slice()
        , u = coordinate.slice();

    k[0]  &= 0xF8;
    k[31]  = k[31] & 0x7F | 0x40;
    u[31] &= 0x7F;

    const bits = fromLittle(k)
        , x1   = element(mod(fromLittle(u), P));

    let x2     = ONE
        , z2   = ZERO
        , x3   = x1
        , z3   = ONE
        , swap = false;

    ladder: for(let bit = 254; bit >= 0; --bit) {
        const set = testBit(bits, bit);

        if(swap !== set) {
            [x2, x3] = [x3, x2];
            [z2, z3] = [z3, z2];
        }

        swap = set;

        const a  = plus(x2, z2)
            , aa = times(a, a)
            , b  = minus(x2, z2)
            , bb = times(b, b)
            , e  = minus(aa, bb)
            , c  = plus(x3, z3)
            , d  = minus(x3, z3)
            , da = times(d, a)
            , cb = times(c, b)
            , sum        = plus(da, cb)
            , difference = minus(da, cb);

        x3 = times(sum, sum);
        z3 = times(x1, times(difference, difference));
        x2 = times(aa, bb);
        z2 = times(e, plus(aa, times(A24, e)));
    } // :ladder

    if(swap) {
        x2 = x3;
        z2 = z3;
    }

    return toLittle(fromMontgomery(FIELD, times(x2, invert(z2))));
}
