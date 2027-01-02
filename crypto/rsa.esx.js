// rsa.esx.js
// RSA (PKCS #1 v2.2, RFC 8017, which the Web Cryptography API cites as RFC 3447) for
// crypto.subtle: keys made of two probable primes (FIPS 186-5 §A.1.3), the public and
// private operations (RFC 8017 §5), the latter by the Chinese remainder theorem, and
// the schemes on them: RSASSA-PKCS1-v1_5 (§8.2), RSASSA-PSS (§8.1) and RSAES-OAEP
// (§7.1), with MGF1 (§B.2.1). Over arrays of byte values; bignum.esx.js does the
// arithmetic.
//
// A key is an object of numbers (bignum's limbs): n and e, and for a private key d, p,
// q, dp, dq and qi too. Its Montgomery contexts are made the first time it is used. An
// operation that cannot be done with its key or its data (a message too long, a
// ciphertext that does not decrypt) gives null, which crypto.subtle makes an
// OperationError, or for verify, false. Nothing here runs in constant time.

import { fromBytes, toBytes, fromNumber, bitLength, testBit, compare, add, subtract, multiply, shiftLeft, shiftRight, divide, mod, modInverse, remainderSmall, montgomery, modPow } from './bignum.esx.js';
import { digest } from './hashing.esx.js';

// The DER of a DigestInfo up to the hash itself (RFC 8017 §9.2, note 1), by hash.
const DIGEST_INFO = {
    'SHA-1':     [0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14]
    , 'SHA-256': [0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20]
    , 'SHA-384': [0x30, 0x41, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x02, 0x05, 0x00, 0x04, 0x30]
    , 'SHA-512': [0x30, 0x51, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x03, 0x05, 0x00, 0x04, 0x40]
};

// The odd primes below 2000, for sieving a prime's candidates.
const SMALL_PRIMES = [];

sieving: for(let number = 3; number < 2000; number += 2) {
    if(SMALL_PRIMES.every((prime) => prime * prime > number || number % prime !== 0))
        SMALL_PRIMES.push(number);
}

/**
 * A number as big-endian bytes, as few as hold it, for a key's formats.
 *
 * @param {number[]} limbs
 * @returns {number[]}
 */
export function numberBytes(limbs /*:number[]*/) /*:number[]*/ {
    return toBytes(limbs, Math.max(1, Math.ceil(bitLength(limbs) / 8)));
}

/**
 * A key's numbers from big-endian bytes: each member of an object of them.
 *
 * @param {object} bytes - { n, e, … }
 * @returns {object}
 */
export function numbersOf(bytes /*:object*/) /*:object*/ {
    const key = {};

    members: for(const member in bytes)
        key[member] = fromBytes(bytes[member]);

    return key;
}

/**
 * How many bits a number takes: a modulus's length.
 *
 * @param {number[]} limbs
 * @returns {number}
 */
export function bits(limbs /*:number[]*/) /*:number*/ {
    return bitLength(limbs);
}

/**
 * The public exponent generateKey is given, as a number, or null when the Web
 * Cryptography API's validation refuses it with the modulus length (§20.5): a length
 * below 4, or an exponent below 3, even, or 2^length - 1 or more.
 *
 * @param {number} length
 * @param {number[]} bytes - the exponent, big-endian
 * @returns {?number[]}
 */
export function generationExponent(length /*:number*/, bytes /*:number[]*/) /*:?number[]*/ {
    const e = fromBytes(bytes);

    if(false
        || length < 4
        || compare(e, [3]) < 0
        || !testBit(e, 0)
        || bitLength(e) > length
    )
        return null;

    // 2^length - 1 is all ones, so an exponent of that length is it or below.
    return bitLength(e) === length && compare(e, subtract(shiftLeft([1], length), [1])) >= 0 ? null : e;
}

/**
 * A key's length in bytes, k (RFC 8017 §2).
 *
 * @param {object} key
 * @returns {number}
 */
export function byteLength(key /*:object*/) /*:number*/ {
    return Math.ceil(bitLength(key.n) / 8);
}

/**
 * The Montgomery context of one of a key's moduli, made once.
 *
 * @param {object} key
 * @param {string} name - "n", "p" or "q"
 * @returns {object}
 */
function contextOf(key /*:object*/, name /*:string*/) /*:object*/ {
    const slot = name + 'Context';

    if(key[slot] === void null)
        key[slot] = montgomery(key[name]);

    return key[slot];
}

/**
 * RSAEP and RSAVP1 (RFC 8017 §5.1.1, §5.2.2): m^e modulo n, for m below n.
 *
 * @param {object} key
 * @param {number[]} m
 * @returns {number[]}
 */
function publicOperation(key /*:object*/, m /*:number[]*/) /*:number[]*/ {
    return modPow(contextOf(key, 'n'), m, key.e);
}

/**
 * RSADP and RSASP1 (RFC 8017 §5.1.2, §5.2.1) by the Chinese remainder theorem: c^dp
 * modulo p and c^dq modulo q, put back together with qi.
 *
 * @param {object} key - a private key
 * @param {number[]} c - below n
 * @returns {number[]}
 */
function privateOperation(key /*:object*/, c /*:number[]*/) /*:number[]*/ {
    const m1 = modPow(contextOf(key, 'p'), mod(c, key.p), key.dp)
        , m2 = modPow(contextOf(key, 'q'), mod(c, key.q), key.dq)
        , h  = mod(multiply(key.qi, compare(m1, m2) >= 0 ? subtract(m1, m2) : subtract(add(m1, key.p), mod(m2, key.p))), key.p);

    return add(m2, multiply(h, key.q));
}

/**
 * MGF1 (RFC 8017 §B.2.1): a mask of `length` bytes, the hashes of the seed and each
 * 4-byte counter, one after another.
 *
 * @param {string} hash
 * @param {number[]} seed
 * @param {number} length
 * @returns {number[]}
 */
function mgf1(hash /*:string*/, seed /*:number[]*/, length /*:number*/) /*:number[]*/ {
    let mask = [];

    counting: for(let counter = 0; mask.length < length; ++counter)
        mask = mask.concat(digest(hash, [...seed, counter >>> 24 & 0xFF, counter >>> 16 & 0xFF, counter >>> 8 & 0xFF, counter & 0xFF]));

    return mask.slice(0, length);
}

/**
 * Two byte strings of one length, XORed.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
function xor(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    return a.map((byte, index) => byte ^ b[index]);
}

/**
 * Whether two byte strings are the same, every byte compared.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {boolean}
 */
function sameBytes(a /*:number[]*/, b /*:number[]*/) /*:boolean*/ {
    let difference = a.length ^ b.length;

    bytes: for(let index = 0; index < a.length && index < b.length; ++index)
        difference |= a[index] ^ b[index];

    return difference === 0;
}

/**
 * EMSA-PKCS1-v1_5 (RFC 8017 §9.2): 00 01, FF bytes, 00, then the hash's DigestInfo.
 *
 * @param {string} hash
 * @param {number[]} message
 * @param {number} length - the encoding's, k
 * @returns {?number[]} null when the key is too short for the hash
 */
function pkcs1Encoding(hash /*:string*/, message /*:number[]*/, length /*:number*/) /*:?number[]*/ {
    const t = [...DIGEST_INFO[hash], ...digest(hash, message)];

    if(length < t.length + 11)
        return null;

    return [0, 1, ...new Array(length - t.length - 3).fill(0xFF), 0, ...t];
}

/**
 * An RSASSA-PKCS1-v1_5 signature (RFC 8017 §8.2.1).
 *
 * @param {object} key - a private key
 * @param {string} hash
 * @param {number[]} message
 * @returns {?number[]}
 */
export function pkcs1Sign(key /*:object*/, hash /*:string*/, message /*:number[]*/) /*:?number[]*/ {
    const k  = byteLength(key)
        , em = pkcs1Encoding(hash, message, k);

    return em === null ? null : toBytes(privateOperation(key, fromBytes(em)), k);
}

/**
 * The message representative a signature gives (RSAVP1), as `length` bytes, or null
 * for a signature that is not k bytes, or not below n.
 *
 * @param {object} key
 * @param {number[]} signature
 * @param {number} length
 * @returns {?number[]}
 */
function opened(key /*:object*/, signature /*:number[]*/, length /*:number*/) /*:?number[]*/ {
    if(signature.length !== byteLength(key))
        return null;

    const s = fromBytes(signature);

    return compare(s, key.n) >= 0 ? null : toBytes(publicOperation(key, s), length);
}

/**
 * Whether an RSASSA-PKCS1-v1_5 signature is a message's (RFC 8017 §8.2.2).
 *
 * @param {object} key - a public key
 * @param {string} hash
 * @param {number[]} message
 * @param {number[]} signature
 * @returns {boolean}
 */
export function pkcs1Verify(key /*:object*/, hash /*:string*/, message /*:number[]*/, signature /*:number[]*/) /*:boolean*/ {
    const k  = byteLength(key)
        , em = opened(key, signature, k);

    const wanted = pkcs1Encoding(hash, message, k);

    return em !== null && wanted !== null && sameBytes(em, wanted);
}

/**
 * An RSASSA-PSS signature (RFC 8017 §8.1.1, with EMSA-PSS-ENCODE, §9.1.1), with MGF1
 * of the same hash, and a salt of `saltLength` random bytes.
 *
 * @param {object} key - a private key
 * @param {string} hash
 * @param {number[]} message
 * @param {number[]} salt
 * @returns {?number[]} null when the key is too short for the hash and the salt
 */
export function pssSign(key /*:object*/, hash /*:string*/, message /*:number[]*/, salt /*:number[]*/) /*:?number[]*/ {
    const bits   = bitLength(key.n) - 1
        , length = Math.ceil(bits / 8)
        , hashed = digest(hash, message)
        , size   = hashed.length;

    if(length < size + salt.length + 2)
        return null;

    const h     = digest(hash, [0, 0, 0, 0, 0, 0, 0, 0, ...hashed, ...salt])
        , db    = [...new Array(length - salt.length - size - 2).fill(0), 1, ...salt]
        , mask  = xor(db, mgf1(hash, h, length - size - 1));

    mask[0] &= 0xFF >>> 8 * length - bits;

    const k = byteLength(key);

    return toBytes(privateOperation(key, fromBytes([...mask, ...h, 0xBC])), k);
}

/**
 * Whether an RSASSA-PSS signature is a message's (RFC 8017 §8.1.2, with
 * EMSA-PSS-VERIFY, §9.1.2).
 *
 * @param {object} key - a public key
 * @param {string} hash
 * @param {number[]} message
 * @param {number[]} signature
 * @param {number} saltLength
 * @returns {boolean}
 */
export function pssVerify(key /*:object*/, hash /*:string*/, message /*:number[]*/, signature /*:number[]*/, saltLength /*:number*/) /*:boolean*/ {
    const bits   = bitLength(key.n) - 1
        , length = Math.ceil(bits / 8)
        , em     = opened(key, signature, length);

    if(em === null)
        return false;

    const hashed = digest(hash, message)
        , size   = hashed.length;

    if(length < size + saltLength + 2 || em[length - 1] !== 0xBC)
        return false;

    const masked = em.slice(0, length - size - 1)
        , h      = em.slice(length - size - 1, length - 1)
        , spare  = 8 * length - bits;

    if((masked[0] & ~(0xFF >>> spare) & 0xFF) !== 0)
        return false;

    const db = xor(masked, mgf1(hash, h, length - size - 1));

    db[0] &= 0xFF >>> spare;

    const zeros = length - size - saltLength - 2;

    padding: for(let index = 0; index < zeros; ++index)
        if(db[index] !== 0)
            return false;

    if(db[zeros] !== 1)
        return false;

    return sameBytes(h, digest(hash, [0, 0, 0, 0, 0, 0, 0, 0, ...hashed, ...db.slice(db.length - saltLength)]));
}

/**
 * RSAES-OAEP encryption (RFC 8017 §7.1.1), with MGF1 of the same hash.
 *
 * @param {object} key    - a public key
 * @param {string} hash
 * @param {number[]} message
 * @param {number[]} label
 * @param {number[]} seed - as many random bytes as the hash has
 * @returns {?number[]} null when the message is too long for the key
 */
export function oaepEncrypt(key /*:object*/, hash /*:string*/, message /*:number[]*/, label /*:number[]*/, seed /*:number[]*/) /*:?number[]*/ {
    const k      = byteLength(key)
        , hashed = digest(hash, label)
        , size   = hashed.length;

    if(k < 2 * size + 2 || message.length > k - 2 * size - 2)
        return null;

    const db         = [...hashed, ...new Array(k - message.length - 2 * size - 2).fill(0), 1, ...message]
        , maskedDb   = xor(db, mgf1(hash, seed, k - size - 1))
        , maskedSeed = xor(seed, mgf1(hash, maskedDb, size));

    return toBytes(publicOperation(key, fromBytes([0, ...maskedSeed, ...maskedDb])), k);
}

/**
 * RSAES-OAEP decryption (RFC 8017 §7.1.2). Every check of the encoding is made before
 * any fails, and they fail alike, so nothing tells them apart (§7.1.2, note).
 *
 * @param {object} key - a private key
 * @param {string} hash
 * @param {number[]} ciphertext
 * @param {number[]} label
 * @returns {?number[]} null when it does not decrypt
 */
export function oaepDecrypt(key /*:object*/, hash /*:string*/, ciphertext /*:number[]*/, label /*:number[]*/) /*:?number[]*/ {
    const k      = byteLength(key)
        , hashed = digest(hash, label)
        , size   = hashed.length;

    if(ciphertext.length !== k || k < 2 * size + 2)
        return null;

    const c = fromBytes(ciphertext);

    if(compare(c, key.n) >= 0)
        return null;

    const em         = toBytes(privateOperation(key, c), k)
        , maskedSeed = em.slice(1, 1 + size)
        , maskedDb   = em.slice(1 + size)
        , seed       = xor(maskedSeed, mgf1(hash, maskedDb, size))
        , db         = xor(maskedDb, mgf1(hash, seed, k - size - 1));

    // The first 1 after the label's hash and the zeros ends the padding.
    let bad    = em[0] !== 0 || !sameBytes(db.slice(0, size), hashed)
        , start = -1;

    finding: for(let index = size; index < db.length; ++index) {
        if(start === -1 && db[index] === 1)
            start = index + 1;
        else if(start === -1 && db[index] !== 0)
            bad = true;
    } // :finding

    return bad || start === -1 ? null : db.slice(start);
}

/**
 * Whether a number is probably prime: not divisible by a small prime, then `rounds`
 * rounds of Miller and Rabin's test (HAC Algorithm 4.24), each with a random base.
 *
 * @param {number[]} n      - odd, above 2000
 * @param {number} rounds
 * @param {function} random - (count) => count random bytes
 * @returns {boolean}
 */
export function probablyPrime(n /*:number[]*/, rounds /*:number*/, random /*:function*/) /*:boolean*/ {
    small: for(const prime of SMALL_PRIMES)
        if(remainderSmall(n, prime) === 0)
            return false;

    return millerRabin(n, rounds, random);
}

/**
 * Miller and Rabin's test (HAC Algorithm 4.24): n - 1 = 2^s r, and for each base a, a^r
 * is 1 or n - 1, or becomes n - 1 squared at most s - 1 times.
 *
 * @param {number[]} n      - odd, above 3
 * @param {number} rounds
 * @param {function} random - (count) => count random bytes
 * @returns {boolean}
 */
function millerRabin(n /*:number[]*/, rounds /*:number*/, random /*:function*/) /*:boolean*/ {
    const context = montgomery(n)
        , less    = subtract(n, [1])
        , bytes   = Math.ceil(bitLength(n) / 8);

    let s = 0;

    halving: while(!testBit(less, s))
        ++s;

    const r = shiftRight(less, s);

    rounds: for(let round = 0; round < rounds; ++round) {
        // A base from 2 to n - 2, from random bytes reduced.
        const base = add(mod(fromBytes(random(bytes + 8)), subtract(n, [3])), [2]);

        let y = modPow(context, base, r);

        if(compare(y, [1]) === 0 || compare(y, less) === 0)
            continue rounds;

        squaring: for(let step = 1; step < s; ++step) {
            y = mod(multiply(y, y), n);

            if(compare(y, [1]) === 0)
                return false;

            if(compare(y, less) === 0)
                continue rounds;
        } // :squaring

        return false;
    } // :rounds

    return true;
}

/**
 * How many rounds of Miller and Rabin's test a random candidate of some bits takes:
 * OpenSSL 1.1.1's BN_prime_checks_for_size.
 *
 * @param {number} bits
 * @returns {number}
 */
function roundsFor(bits /*:number*/) /*:number*/ {
    return bits >= 1345 ? 4 : bits >= 476 ? 5 : bits >= 400 ? 6 : bits >= 347 ? 7 : bits >= 308 ? 8 : bits >= 55 ? 27 : 34;
}

/**
 * A random prime of `bits` bits, its top two bits set, so that two of them make a
 * modulus of both their lengths, with p - 1 prime to e (FIPS 186-5 §A.1.3): odd
 * candidates from a random start, those a small prime divides passed over by their
 * remainders, which step with the candidate.
 *
 * @param {number} bits     - 12 or more, so that no candidate is a small prime itself
 * @param {number[]} e
 * @param {function} random - (count) => count random bytes
 * @returns {number[]}
 */
function randomPrime(bits /*:number*/, e /*:number[]*/, random /*:function*/) /*:number[]*/ {
    const bytes  = Math.ceil(bits / 8)
        , spare  = bytes * 8 - bits
        , rounds = roundsFor(bits);

    starting: for(;;) {
        const start = random(bytes);

        // The bits above the length cleared, the top two set, and the number made odd.
        start[0] &= 0xFF >>> spare;
        start[0] |= 0xC0 >>> spare;

        if(spare === 7)
            start[1] |= 0x80;

        start[bytes - 1] |= 1;

        let candidate = fromBytes(start);

        const remainders = SMALL_PRIMES.map((prime) => remainderSmall(candidate, prime));

        stepping: for(let step = 0; step < 4096; step += 2) {
            const current = step === 0 ? candidate : add(candidate, fromNumber(step));

            if(bitLength(current) !== bits)
                continue starting;

            if(remainders.some((remainder, index) => (remainder + step) % SMALL_PRIMES[index] === 0))
                continue stepping;

            // gcd(p - 1, e) = 1: p - 1 has an inverse of e modulo it.
            if(modInverse(e, subtract(current, [1])) === null)
                continue stepping;

            if(millerRabin(current, rounds, random))
                return current;
        } // :stepping
    } // :starting
}

/**
 * The greatest common divisor of two numbers, by Euclid's algorithm.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
function gcd(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    euclid: while(b.length !== 0)
        [a, b] = [b, mod(a, b)];

    return a;
}

/**
 * A new private key of `bits` bits and the public exponent e (FIPS 186-5 §A.1.3): two
 * primes of half the length each, and d = e^-1 modulo lcm(p - 1, q - 1), with the
 * Chinese remainder theorem's dp, dq and qi.
 *
 * @param {number} bits     - 24 or more
 * @param {number[]} e      - odd, 3 or more
 * @param {function} random - (count) => count random bytes
 * @returns {object}
 */
export function makePrivateKey(bits /*:number*/, e /*:number[]*/, random /*:function*/) /*:object*/ {
    const pBits = Math.ceil(bits / 2);

    pairing: for(;;) {
        const p = randomPrime(pBits, e, random)
            , q = randomPrime(bits - pBits, e, random);

        if(compare(p, q) === 0)
            continue pairing;

        const n = multiply(p, q);

        if(bitLength(n) !== bits)
            continue pairing;

        const p1     = subtract(p, [1])
            , q1     = subtract(q, [1])
            , lambda = divide(multiply(p1, q1), gcd(p1, q1)).quotient
            , d      = modInverse(e, lambda);

        if(d === null)
            continue pairing;

        return { n, e, d, p, q, dp: mod(d, p1), dq: mod(d, q1), qi: modInverse(q, p) };
    } // :pairing
}

/**
 * Whether a private key's numbers fit together (RFC 8017 §3.2's second representation):
 * n = pq, and dp, dq and qi are d's and q's for p and q. Whether p and q are prime is not
 * tested, which would take minutes.
 *
 * @param {object} key
 * @returns {boolean}
 */
export function validPrivateKey(key /*:object*/) /*:boolean*/ {
    const { n, e, d, p, q, dp, dq, qi } = key;

    if(false
        || !validPublicKey(key)
        || p.length === 0
        || q.length === 0
        || compare(multiply(p, q), n) !== 0
    )
        return false;

    const p1 = subtract(p, [1])
        , q1 = subtract(q, [1])
        , one = [1];

    return true
        && compare(mod(multiply(e, dp), p1), one) === 0
        && compare(mod(multiply(e, dq), q1), one) === 0
        && compare(mod(d, p1), mod(dp, p1)) === 0
        && compare(mod(d, q1), mod(dq, q1)) === 0
        && compare(mod(multiply(qi, q), p), one) === 0;
}

/**
 * Whether a public key's numbers could be one (RFC 8017 §3.1): n odd and above 3, and e
 * odd, from 3 to n - 1.
 *
 * @param {object} key
 * @returns {boolean}
 */
export function validPublicKey(key /*:object*/) /*:boolean*/ {
    const { n, e } = key;

    return testBit(n, 0) && compare(n, [3]) > 0 && testBit(e, 0) && compare(e, [3]) >= 0 && compare(e, n) < 0;
}
