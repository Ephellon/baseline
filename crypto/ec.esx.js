// ec.esx.js
// ECDSA and ECDH (RFC 6090 §4 and §5.4) on NIST's curves P-256, P-384 and P-521 (FIPS
// 186-5, with SEC 2's domain parameters), over arrays of byte values, for
// crypto.subtle. bignum.esx.js does the arithmetic.
//
// A curve is y^2 = x^3 - 3x + b modulo a prime p, with a base point G of prime order
// n. Field elements are kept in Montgomery's form (bignum's montgomery), and points in
// Jacobian coordinates (X : Y : Z), with x = X/Z^2 and y = Y/Z^3, so that adding and
// doubling need no inverse; the point at infinity, the neutral point, has Z = 0.
//
// An ECDSA signature's k is RFC 6979's, derived from the private key and the
// message's hash by HMAC_DRBG, so that no signature rests on the random source.
// Points go in and out as SEC 1's octet strings (§2.3.3, §2.3.4): 04, then x and y, or
// 02 or 03, then x alone. Nothing here runs in constant time.

import { fromBytes, toBytes, fromNumber, bitLength, testBit, compare, add, subtract, multiply, shiftLeft, shiftRight, mod, modInverse, padded, montgomery, montMultiply, toMontgomery, fromMontgomery, modAdd, modSubtract } from './bignum.esx.js';
import { digest, hmacKey, hmac } from './hashing.esx.js';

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
 * A curve's domain parameters (SEC 2 §2.4.2, §2.5.1, §2.6.1), with its field's and its
 * order's contexts, and its base point in Jacobian coordinates.
 *
 * @param {string} name
 * @param {object} hex - p, b, x and y of G, n, in hex
 * @returns {object}
 */
function curve(name /*:string*/, hex /*:object*/) /*:object*/ {
    const p     = fromHex(hex.p)
        , field = montgomery(p)
        , n     = fromHex(hex.n)
        , one   = field.one
        , three = toMontgomery(field, fromNumber(3));

    return {
        name
        , p
        , field
        , n
        , bytes:  Math.ceil(bitLength(p) / 8)
        , size:   Math.ceil(bitLength(n) / 8)
        , bits:   bitLength(n)
        , b:      toMontgomery(field, fromHex(hex.b))
        , three
        , zero:   padded([], field.size)
        , one
        , base:   { x: toMontgomery(field, fromHex(hex.x)), y: toMontgomery(field, fromHex(hex.y)), z: one }
        // (p + 1)/4, a square root's exponent, since p is 3 modulo 4.
        , root:   shiftRight(add(p, [1]), 2)
    };
}

// P-256, P-384 and P-521 (SEC 2's secp256r1, secp384r1 and secp521r1), in hex. Each
// is made the first time it is asked for, since a curve's contexts take a while to
// work out, interpreted.
const PARAMETERS = {
    'P-256': {
        p:   'ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'
        , b: '5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'
        , x: '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
        , y: '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        , n: 'ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'
    }
    , 'P-384': {
        p:   'fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000ffffffff'
        , b: 'b3312fa7e23ee7e4988e056be3f82d19181d9c6efe8141120314088f5013875ac656398d8a2ed19d2a85c8edd3ec2aef'
        , x: 'aa87ca22be8b05378eb1c71ef320ad746e1d3b628ba79b9859f741e082542a385502f25dbf55296c3a545e3872760ab7'
        , y: '3617de4a96262c6f5d9e98bf9292dc29f8f41dbd289a147ce9da3113b5f0b8c00a60b1ce1d7e819d7a431d7c90ea0e5f'
        , n: 'ffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973'
    }
    , 'P-521': {
        p:   '01ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'
        , b: '0051953eb9618e1c9a1f929a21a0b68540eea2da725b99b315f3b8b489918ef109e156193951ec7e937b1652c0bd3bb1bf073573df883d2c34f1ef451fd46b503f00'
        , x: '00c6858e06b70404e9cd9e3ecb662395b4429c648139053fb521f828af606b4d3dbaa14b5e77efe75928fe1dc127a2ffa8de3348b3c1856a429bf97e7e31c2e5bd66'
        , y: '011839296a789a3bc0045c8a5fb42c7d1bd998f54449579b446817afbd17273e662c97ee72995ef42640c550b9013fad0761353c7086a272c24088be94769fd16650'
        , n: '01fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffa51868783bf2f966b7fcc0148f709a5d03bb5c9b8899c47aebb6fb71e91386409'
    }
};

// The curves made so far, by name.
const CURVES = {};

/**
 * A curve by its name, "P-256", "P-384" or "P-521".
 *
 * @param {string} name
 * @returns {object}
 */
export function curveOf(name /*:string*/) /*:object*/ {
    if(!(name in CURVES))
        CURVES[name] = curve(name, PARAMETERS[name]);

    return CURVES[name];
}

/**
 * A private key's number from bytes of the size of n, drawn at random (FIPS 186-5
 * §A.2.2, rejection sampling): the bits above n's cleared, or null when what is left is
 * 0 or n or more, for the caller to draw again.
 *
 * @param {object} c - the curve
 * @param {number[]} bytes
 * @returns {?number[]}
 */
export function privateScalar(c /*:object*/, bytes /*:number[]*/) /*:?number[]*/ {
    const kept = bytes.slice();

    kept[0] &= 0xFF >>> c.size * 8 - c.bits;

    const d = fromBytes(kept);

    return validScalar(c, d) ? d : null;
}

/**
 * Whether an element is 0.
 *
 * @param {number[]} a
 * @returns {boolean}
 */
function isZero(a /*:number[]*/) /*:boolean*/ {
    limbs: for(let index = 0; index < a.length; ++index)
        if(a[index] !== 0)
            return false;

    return true;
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
 * A point doubled (the "dbl-2001-b" formulas for a = -3, of the Explicit-Formulas
 * Database): 3 multiplications and 5 squarings.
 *
 * @param {object} c - the curve
 * @param {object} p
 * @returns {object}
 */
function double(c /*:object*/, p /*:object*/) /*:object*/ {
    const f = c.field;

    if(isZero(p.z))
        return p;

    const delta  = montMultiply(f, p.z, p.z)
        , gamma  = montMultiply(f, p.y, p.y)
        , beta   = montMultiply(f, p.x, gamma)
        , alpha  = montMultiply(f, c.three, montMultiply(f, modSubtract(f, p.x, delta), modAdd(f, p.x, delta)))
        , beta4  = modAdd(f, modAdd(f, beta, beta), modAdd(f, beta, beta))
        , x      = modSubtract(f, montMultiply(f, alpha, alpha), modAdd(f, beta4, beta4))
        , sum    = modAdd(f, p.y, p.z)
        , z      = modSubtract(f, modSubtract(f, montMultiply(f, sum, sum), gamma), delta)
        , gamma2 = montMultiply(f, gamma, gamma)
        , gamma8 = modAdd(f, modAdd(f, modAdd(f, gamma2, gamma2), modAdd(f, gamma2, gamma2)), modAdd(f, modAdd(f, gamma2, gamma2), modAdd(f, gamma2, gamma2)))
        , y      = modSubtract(f, montMultiply(f, alpha, modSubtract(f, beta4, x)), gamma8);

    return { x, y, z };
}

/**
 * The sum of two points (the "add-2007-bl" formulas): the neutral point and a point
 * added to itself taken apart, since the formulas do not cover them.
 *
 * @param {object} c - the curve
 * @param {object} p
 * @param {object} q
 * @returns {object}
 */
function addPoints(c /*:object*/, p /*:object*/, q /*:object*/) /*:object*/ {
    const f = c.field;

    if(isZero(p.z))
        return q;

    if(isZero(q.z))
        return p;

    const z1z1 = montMultiply(f, p.z, p.z)
        , z2z2 = montMultiply(f, q.z, q.z)
        , u1   = montMultiply(f, p.x, z2z2)
        , u2   = montMultiply(f, q.x, z1z1)
        , s1   = montMultiply(f, montMultiply(f, p.y, q.z), z2z2)
        , s2   = montMultiply(f, montMultiply(f, q.y, p.z), z1z1);

    if(same(u1, u2))
        return same(s1, s2) ? double(c, p) : { x: c.one, y: c.one, z: c.zero };

    const h  = modSubtract(f, u2, u1)
        , h2 = modAdd(f, h, h)
        , i  = montMultiply(f, h2, h2)
        , j  = montMultiply(f, h, i)
        , rr = modSubtract(f, s2, s1)
        , r  = modAdd(f, rr, rr)
        , v  = montMultiply(f, u1, i)
        , x  = modSubtract(f, modSubtract(f, montMultiply(f, r, r), j), modAdd(f, v, v))
        , sj = montMultiply(f, s1, j)
        , y  = modSubtract(f, montMultiply(f, r, modSubtract(f, v, x)), modAdd(f, sj, sj))
        , zs = modAdd(f, p.z, q.z)
        , z  = montMultiply(f, modSubtract(f, modSubtract(f, montMultiply(f, zs, zs), z1z1), z2z2), h);

    return { x, y, z };
}

/**
 * The 16 multiples of a point, 0 to 15 times it.
 *
 * @param {object} c - the curve
 * @param {object} p
 * @returns {object[]}
 */
function multiples(c /*:object*/, p /*:object*/) /*:object[]*/ {
    const table = [{ x: c.one, y: c.one, z: c.zero }, p];

    adding: for(let index = 2; index < 16; ++index)
        table.push(index % 2 === 0 ? double(c, table[index / 2]) : addPoints(c, table[index - 1], p));

    return table;
}

/**
 * [a]P + [b]Q, four bits of each scalar at a time (Straus's method); b may be null, for
 * [a]P alone.
 *
 * @param {object} c - the curve
 * @param {number[]} a
 * @param {object} p
 * @param {?number[]} b
 * @param {?object} q
 * @returns {object}
 */
function multiplyPoints(c /*:object*/, a /*:number[]*/, p /*:object*/, b /*:?number[]*/, q /*:?object*/) /*:object*/ {
    const first  = multiples(c, p)
        , second = b === null ? null : multiples(c, q)
        , bits   = b === null || bitLength(a) > bitLength(b) ? bitLength(a) : bitLength(b);

    let result = first[0];

    windows: for(let top = Math.ceil(bits / 4) * 4 - 1; top >= 0; top -= 4) {
        let x = 0
            , y = 0;

        doubling: for(let bit = top; bit > top - 4; --bit) {
            result = double(c, result);
            x = x * 2 + (testBit(a, bit) ? 1 : 0);
            y = b === null ? 0 : y * 2 + (testBit(b, bit) ? 1 : 0);
        }

        if(x !== 0)
            result = addPoints(c, result, first[x]);

        if(y !== 0)
            result = addPoints(c, result, second[y]);
    } // :windows

    return result;
}

/**
 * A point's affine coordinates, as numbers, or null for the neutral point.
 *
 * @param {object} c - the curve
 * @param {object} p
 * @returns {?object} { x, y }
 */
function affine(c /*:object*/, p /*:object*/) /*:?object*/ {
    if(isZero(p.z))
        return null;

    const f       = c.field
        , inverse = toMontgomery(f, modInverse(fromMontgomery(f, p.z), c.p))
        , square  = montMultiply(f, inverse, inverse);

    return { x: fromMontgomery(f, montMultiply(f, p.x, square)), y: fromMontgomery(f, montMultiply(f, p.y, montMultiply(f, square, inverse))) };
}

/**
 * Whether (x, y), below p, is on the curve: y^2 = x^3 - 3x + b.
 *
 * @param {object} c   - the curve
 * @param {number[]} x - in the field's form
 * @param {number[]} y - in the field's form
 * @returns {boolean}
 */
function onCurve(c /*:object*/, x /*:number[]*/, y /*:number[]*/) /*:boolean*/ {
    const f     = c.field
        , right = modAdd(f, montMultiply(f, modSubtract(f, montMultiply(f, x, x), c.three), x), c.b);

    return same(montMultiply(f, y, y), right);
}

/**
 * A point as SEC 1's uncompressed octet string (§2.3.3): 04, then x and y.
 *
 * @param {object} c     - the curve
 * @param {object} point - its affine { x, y }
 * @returns {number[]}
 */
export function encodePoint(c /*:object*/, point /*:object*/) /*:number[]*/ {
    return [4, ...toBytes(point.x, c.bytes), ...toBytes(point.y, c.bytes)];
}

/**
 * A point from SEC 1's octet string (§2.3.4), uncompressed or compressed, or null for
 * one that is not a point of the curve, or is the point at infinity.
 *
 * @param {object} c - the curve
 * @param {number[]} bytes
 * @returns {?object} its affine { x, y }, as numbers
 */
export function decodePoint(c /*:object*/, bytes /*:number[]*/) /*:?object*/ {
    const f = c.field;

    if(bytes.length === 1 + 2 * c.bytes && bytes[0] === 4) {
        const x = fromBytes(bytes.slice(1, 1 + c.bytes))
            , y = fromBytes(bytes.slice(1 + c.bytes));

        if(false
            || compare(x, c.p) >= 0
            || compare(y, c.p) >= 0
            || !onCurve(c, toMontgomery(f, x), toMontgomery(f, y))
        )
            return null;

        return { x, y };
    }

    if(bytes.length !== 1 + c.bytes || bytes[0] !== 2 && bytes[0] !== 3)
        return null;

    const x = fromBytes(bytes.slice(1));

    if(compare(x, c.p) >= 0)
        return null;

    // y is the square root of x^3 - 3x + b whose low bit the first byte gives.
    const mx    = toMontgomery(f, x)
        , right = modAdd(f, montMultiply(f, modSubtract(f, montMultiply(f, mx, mx), c.three), mx), c.b)
        , root  = power(c, right, c.root);

    if(!same(montMultiply(f, root, root), right))
        return null;

    let y = fromMontgomery(f, root);

    if((testBit(y, 0) ? 3 : 2) !== bytes[0])
        y = y.length === 0 ? y : subtract(c.p, y);

    return { x, y };
}

/**
 * An element to a power, four bits at a time.
 *
 * @param {object} c - the curve
 * @param {number[]} base
 * @param {number[]} exponent
 * @returns {number[]}
 */
function power(c /*:object*/, base /*:number[]*/, exponent /*:number[]*/) /*:number[]*/ {
    const f     = c.field
        , table = [c.one, base];

    powers: for(let index = 2; index < 16; ++index)
        table.push(montMultiply(f, table[index - 1], base));

    let result = c.one;

    windows: for(let top = Math.ceil(bitLength(exponent) / 4) * 4 - 1; top >= 0; top -= 4) {
        let value = 0;

        squaring: for(let bit = top; bit > top - 4; --bit) {
            result = montMultiply(f, result, result);
            value  = value * 2 + (testBit(exponent, bit) ? 1 : 0);
        }

        result = montMultiply(f, result, table[value]);
    } // :windows

    return result;
}

/**
 * A point in Jacobian coordinates, from affine numbers.
 *
 * @param {object} c     - the curve
 * @param {object} point - { x, y }
 * @returns {object}
 */
function jacobian(c /*:object*/, point /*:object*/) /*:object*/ {
    return { x: toMontgomery(c.field, point.x), y: toMontgomery(c.field, point.y), z: c.one };
}

/**
 * The public point of a private key d: [d]G, affine.
 *
 * @param {object} c - the curve
 * @param {number[]} d
 * @returns {object}
 */
export function publicPoint(c /*:object*/, d /*:number[]*/) /*:object*/ {
    return affine(c, multiplyPoints(c, d, c.base, null, null));
}

/**
 * Whether a private key's number is one: from 1 to n - 1.
 *
 * @param {object} c - the curve
 * @param {number[]} d
 * @returns {boolean}
 */
export function validScalar(c /*:object*/, d /*:number[]*/) /*:boolean*/ {
    return d.length !== 0 && compare(d, c.n) < 0;
}

/**
 * A private key's number from the bytes a key format holds, or null when it is not
 * one: 0, or n or more.
 *
 * @param {object} c - the curve
 * @param {number[]} bytes
 * @returns {?number[]}
 */
export function importedScalar(c /*:object*/, bytes /*:number[]*/) /*:?number[]*/ {
    const d = fromBytes(bytes);

    return validScalar(c, d) ? d : null;
}

/**
 * A private key's number as the bytes of n's size, for its formats (RFC 5915 §3, JWA
 * §6.2.2.1).
 *
 * @param {object} c - the curve
 * @param {number[]} d
 * @returns {number[]}
 */
export function encodeScalar(c /*:object*/, d /*:number[]*/) /*:number[]*/ {
    return toBytes(d, c.size);
}

/**
 * The ECDH primitive (RFC 6090 §4): x of [d]Q, as the field's octets (§6.2), or null
 * when [d]Q is the point at infinity.
 *
 * @param {object} c     - the curve
 * @param {number[]} d   - the private key
 * @param {object} point - the public point, affine
 * @returns {?number[]}
 */
export function ecdh(c /*:object*/, d /*:number[]*/, point /*:object*/) /*:?number[]*/ {
    const shared = affine(c, multiplyPoints(c, d, jacobian(c, point), null, null));

    return shared === null ? null : toBytes(shared.x, c.bytes);
}

/**
 * RFC 6979's bits2int (§2.3.2): the leftmost bits of some bytes, as many as n has.
 *
 * @param {object} c - the curve
 * @param {number[]} bytes
 * @returns {number[]}
 */
function bitsToInteger(c /*:object*/, bytes /*:number[]*/) /*:number[]*/ {
    const value = fromBytes(bytes);

    return bytes.length * 8 > c.bits ? shiftRight(value, bytes.length * 8 - c.bits) : value;
}

/**
 * RFC 6979's k for a private key and a message's hash (§3.2): HMAC_DRBG, with the
 * signature's hash, seeded with the key and the hash reduced modulo n, giving bits until
 * they make a number from 1 to n - 1.
 *
 * @param {object} c         - the curve
 * @param {string} hash      - the hash's name
 * @param {number[]} d       - the private key
 * @param {number[]} message - the message's hash
 * @returns {number[]}
 */
function deterministicK(c /*:object*/, hash /*:string*/, d /*:number[]*/, message /*:number[]*/) /*:number[]*/ {
    const reduced = mod(bitsToInteger(c, message), c.n)
        , seed    = [...toBytes(d, c.size), ...toBytes(reduced, c.size)]
        , size    = digest(hash, []).length;

    let v   = new Array(size).fill(1)
        , k = new Array(size).fill(0);

    k = hmac(hmacKey(hash, k), [...v, 0, ...seed]);
    v = hmac(hmacKey(hash, k), v);
    k = hmac(hmacKey(hash, k), [...v, 1, ...seed]);
    v = hmac(hmacKey(hash, k), v);

    drawing: for(;;) {
        let bits = [];

        filling: while(bits.length * 8 < c.bits) {
            v    = hmac(hmacKey(hash, k), v);
            bits = [...bits, ...v];
        }

        const candidate = bitsToInteger(c, bits);

        if(validScalar(c, candidate))
            return candidate;

        k = hmac(hmacKey(hash, k), [...v, 0]);
        v = hmac(hmacKey(hash, k), v);
    } // :drawing
}

/**
 * An ECDSA signature (RFC 6090 §5.4.2), with RFC 6979's k: r, then s, each as n's
 * number of bytes.
 *
 * @param {object} c         - the curve
 * @param {string} hash      - the hash's name
 * @param {number[]} d       - the private key
 * @param {number[]} message
 * @returns {number[]}
 */
export function ecdsaSign(c /*:object*/, hash /*:string*/, d /*:number[]*/, message /*:number[]*/) /*:number[]*/ {
    const hashed = digest(hash, message)
        , e      = bitsToInteger(c, hashed);

    signing: for(;;) {
        const k     = deterministicK(c, hash, d, hashed)
            , point = publicPoint(c, k)
            , r     = mod(point.x, c.n);

        // With RFC 6979, a k that gives r or s of 0 gives it every time; the chance
        // is about 2^-256, and the loop stands for the standard's "choose another".
        if(r.length === 0)
            continue signing;

        const s = mod(multiply(modInverse(k, c.n), add(e, multiply(r, d))), c.n);

        if(s.length === 0)
            continue signing;

        return [...toBytes(r, c.size), ...toBytes(s, c.size)];
    } // :signing
}

/**
 * Whether an ECDSA signature, r then s, is a message's (RFC 6090 §5.4.3).
 *
 * @param {object} c         - the curve
 * @param {string} hash      - the hash's name
 * @param {object} point     - the public point, affine
 * @param {number[]} signature
 * @param {number[]} message
 * @returns {boolean}
 */
export function ecdsaVerify(c /*:object*/, hash /*:string*/, point /*:object*/, signature /*:number[]*/, message /*:number[]*/) /*:boolean*/ {
    if(signature.length !== 2 * c.size)
        return false;

    const r = fromBytes(signature.slice(0, c.size))
        , s = fromBytes(signature.slice(c.size));

    if(!validScalar(c, r) || !validScalar(c, s))
        return false;

    const e   = bitsToInteger(c, digest(hash, message))
        , w   = modInverse(s, c.n)
        , sum = affine(c, multiplyPoints(c, mod(multiply(e, w), c.n), c.base, mod(multiply(r, w), c.n), jacobian(c, point)));

    return sum !== null && compare(mod(sum.x, c.n), r) === 0;
}
