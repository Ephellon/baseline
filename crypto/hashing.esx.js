// hashing.esx.js
// The hash functions crypto.subtle uses, and the constructions built on them, over
// arrays of byte values, for Windows Script Host, where .NET's hashes cannot be
// reached through COM: SHA-1, SHA-256, SHA-384 and SHA-512 (FIPS 180-4, the Secure
// Hash Standard, August 2015), HMAC (RFC 2104 §2), HKDF (RFC 5869 §2) and PBKDF2
// (RFC 8018 §5.2).
//
// A message is read as big-endian 32-bit words. SHA-384 and SHA-512 work on 64-bit
// words, each kept as two 32-bit halves, the high one first, which is how the
// message's words already come.
//
// The code works on numbers only, so baseline's assists can go: compiled, it then
// runs at JScript's own speed.
"ban assists";

// TWO_32 is 2^32, for the carry out of a 32-bit half.
const TWO_32 = 4294967296;

// The SHA-1 initial hash value (§5.3.1) and constants (§4.2.1).
const SHA_1_START = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0];
const SHA_1_K     = [0x5A827999, 0x6ED9EBA1, 0x8F1BBCDC, 0xCA62C1D6];

// The SHA-256 initial hash value (§5.3.3) and constants (§4.2.2): the first 32 bits of
// the fractional parts of the square roots of the first 8 primes, and of the cube
// roots of the first 64.
const SHA_256_START = [0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19];
const SHA_256_K     = [
    0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5
    , 0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174
    , 0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA
    , 0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967
    , 0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85
    , 0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070
    , 0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3
    , 0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2
];

// The SHA-384 and SHA-512 initial hash values (§5.3.4, §5.3.5) and constants (§4.2.3),
// as 32-bit halves, high first: 64 bits of the square roots' fractional parts (the
// 9th to 16th primes for SHA-384, the first 8 for SHA-512), and of the cube roots of
// the first 80 primes.
const SHA_384_START = [0xCBBB9D5D, 0xC1059ED8, 0x629A292A, 0x367CD507, 0x9159015A, 0x3070DD17, 0x152FECD8, 0xF70E5939, 0x67332667, 0xFFC00B31, 0x8EB44A87, 0x68581511, 0xDB0C2E0D, 0x64F98FA7, 0x47B5481D, 0xBEFA4FA4];
const SHA_512_START = [0x6A09E667, 0xF3BCC908, 0xBB67AE85, 0x84CAA73B, 0x3C6EF372, 0xFE94F82B, 0xA54FF53A, 0x5F1D36F1, 0x510E527F, 0xADE682D1, 0x9B05688C, 0x2B3E6C1F, 0x1F83D9AB, 0xFB41BD6B, 0x5BE0CD19, 0x137E2179];
const SHA_512_K     = [
    0x428A2F98, 0xD728AE22, 0x71374491, 0x23EF65CD, 0xB5C0FBCF, 0xEC4D3B2F, 0xE9B5DBA5, 0x8189DBBC
    , 0x3956C25B, 0xF348B538, 0x59F111F1, 0xB605D019, 0x923F82A4, 0xAF194F9B, 0xAB1C5ED5, 0xDA6D8118
    , 0xD807AA98, 0xA3030242, 0x12835B01, 0x45706FBE, 0x243185BE, 0x4EE4B28C, 0x550C7DC3, 0xD5FFB4E2
    , 0x72BE5D74, 0xF27B896F, 0x80DEB1FE, 0x3B1696B1, 0x9BDC06A7, 0x25C71235, 0xC19BF174, 0xCF692694
    , 0xE49B69C1, 0x9EF14AD2, 0xEFBE4786, 0x384F25E3, 0x0FC19DC6, 0x8B8CD5B5, 0x240CA1CC, 0x77AC9C65
    , 0x2DE92C6F, 0x592B0275, 0x4A7484AA, 0x6EA6E483, 0x5CB0A9DC, 0xBD41FBD4, 0x76F988DA, 0x831153B5
    , 0x983E5152, 0xEE66DFAB, 0xA831C66D, 0x2DB43210, 0xB00327C8, 0x98FB213F, 0xBF597FC7, 0xBEEF0EE4
    , 0xC6E00BF3, 0x3DA88FC2, 0xD5A79147, 0x930AA725, 0x06CA6351, 0xE003826F, 0x14292967, 0x0A0E6E70
    , 0x27B70A85, 0x46D22FFC, 0x2E1B2138, 0x5C26C926, 0x4D2C6DFC, 0x5AC42AED, 0x53380D13, 0x9D95B3DF
    , 0x650A7354, 0x8BAF63DE, 0x766A0ABB, 0x3C77B2A8, 0x81C2C92E, 0x47EDAEE6, 0x92722C85, 0x1482353B
    , 0xA2BFE8A1, 0x4CF10364, 0xA81A664B, 0xBC423001, 0xC24B8B70, 0xD0F89791, 0xC76C51A3, 0x0654BE30
    , 0xD192E819, 0xD6EF5218, 0xD6990624, 0x5565A910, 0xF40E3585, 0x5771202A, 0x106AA070, 0x32BBD1B8
    , 0x19A4C116, 0xB8D2D0C8, 0x1E376C08, 0x5141AB53, 0x2748774C, 0xDF8EEB99, 0x34B0BCB5, 0xE19B48A8
    , 0x391C0CB3, 0xC5C95A63, 0x4ED8AA4A, 0xE3418ACB, 0x5B9CCA4F, 0x7763E373, 0x682E6FF3, 0xD6B2B8A3
    , 0x748F82EE, 0x5DEFB2FC, 0x78A5636F, 0x43172F60, 0x84C87814, 0xA1F0AB72, 0x8CC70208, 0x1A6439EC
    , 0x90BEFFFA, 0x23631E28, 0xA4506CEB, 0xDE82BDE9, 0xBEF9A3F7, 0xB2C67915, 0xC67178F2, 0xE372532B
    , 0xCA273ECE, 0xEA26619C, 0xD186B8C7, 0x21C0C207, 0xEADA7DD6, 0xCDE0EB1E, 0xF57D4F7F, 0xEE6ED178
    , 0x06F067AA, 0x72176FBA, 0x0A637DC5, 0xA2C898A6, 0x113F9804, 0xBEF90DAE, 0x1B710B35, 0x131C471B
    , 0x28DB77F5, 0x23047D84, 0x32CAAB7B, 0x40C72493, 0x3C9EBE0A, 0x15C9BEBC, 0x431D67C4, 0x9C100D4C
    , 0x4CC5D4BE, 0xCB3E42B6, 0x597F299C, 0xFC657E2A, 0x5FCB6FAB, 0x3AD6FAEC, 0x6C44198C, 0x4A475817
];

// The message schedules, reused from block to block: W for SHA-1 and SHA-256, and
// the high and low halves of SHA-512's.
const W      = new Array(80);
const W_HIGH = new Array(80);
const W_LOW  = new Array(80);

/**
 * SHA-1's hash computation on one block of 16 words (§6.1.2), into the hash value.
 *
 * @param {number[]} hash  - the 5 words of the hash value, changed
 * @param {number[]} words - the message
 * @param {number} offset  - where the block starts in it
 */
function sha1Block(hash /*:number[]*/, words /*:number[]*/, offset /*:number*/) /*:void*/ {
    schedule: for(let t = 0; t < 80; ++t) {
        if(t < 16) {
            W[t] = words[offset + t] | 0
        } else {
            const word = W[t - 3] ^ W[t - 8] ^ W[t - 14] ^ W[t - 16];

            W[t] = word << 1 | word >>> 31;
        }
    } // :schedule

    let a   = hash[0]
        , b = hash[1]
        , c = hash[2]
        , d = hash[3]
        , e = hash[4];

    // FIPS 180-4 §4.1.1's functions: Ch for the first 20 rounds, Parity, Maj, then
    // Parity again.
    rounds: for(let t = 0; t < 80; ++t) {
        const f = t < 20 ? b & c | ~b & d : t >= 40 && t < 60 ? b & c | b & d | c & d : b ^ c ^ d
            , temp = (a << 5 | a >>> 27) + f + e + SHA_1_K[t / 20 | 0] + W[t] | 0;

        e = d;
        d = c;
        c = b << 30 | b >>> 2;
        b = a;
        a = temp;
    } // :rounds

    hash[0] = hash[0] + a | 0;
    hash[1] = hash[1] + b | 0;
    hash[2] = hash[2] + c | 0;
    hash[3] = hash[3] + d | 0;
    hash[4] = hash[4] + e | 0;
}

/**
 * SHA-256's hash computation on one block of 16 words (§6.2.2), into the hash value,
 * with §4.1.2's functions written out.
 *
 * @param {number[]} hash  - the 8 words of the hash value, changed
 * @param {number[]} words - the message
 * @param {number} offset  - where the block starts in it
 */
function sha256Block(hash /*:number[]*/, words /*:number[]*/, offset /*:number*/) /*:void*/ {
    schedule: for(let t = 0; t < 64; ++t) {
        if(t < 16) {
            W[t] = words[offset + t] | 0
        } else {
            const x = W[t - 15]
                , y = W[t - 2];

            // W[t] = σ1(W[t-2]) + W[t-7] + σ0(W[t-15]) + W[t-16].
            W[t] = ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) + W[t - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + W[t - 16] | 0;
        }
    } // :schedule

    let a   = hash[0]
        , b = hash[1]
        , c = hash[2]
        , d = hash[3]
        , e = hash[4]
        , f = hash[5]
        , g = hash[6]
        , h = hash[7];

    rounds: for(let t = 0; t < 64; ++t) {
        // T1 = h + Σ1(e) + Ch(e, f, g) + K[t] + W[t]; T2 = Σ0(a) + Maj(a, b, c).
        const t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + SHA_256_K[t] + W[t] | 0
            , t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;

        h = g;
        g = f;
        f = e;
        e = d + t1 | 0;
        d = c;
        c = b;
        b = a;
        a = t1 + t2 | 0;
    } // :rounds

    hash[0] = hash[0] + a | 0;
    hash[1] = hash[1] + b | 0;
    hash[2] = hash[2] + c | 0;
    hash[3] = hash[3] + d | 0;
    hash[4] = hash[4] + e | 0;
    hash[5] = hash[5] + f | 0;
    hash[6] = hash[6] + g | 0;
    hash[7] = hash[7] + h | 0;
}

/**
 * SHA-512's hash computation on one block of 32 words, 16 64-bit words as halves
 * (§6.4.2), into the hash value; SHA-384 runs it too (§6.5). §4.1.3's functions are
 * written out on the halves. A rotation by n of a 64-bit word moves bits from each
 * half into the other, and past 32 it swaps the halves first: ROTR 34 of (high, low)
 * is ROTR 2 of (low, high). The low halves add as unsigned numbers, and what they
 * carry past 2^32 goes into the high one.
 *
 * @param {number[]} hash  - the 16 halves of the hash value, changed
 * @param {number[]} words - the message
 * @param {number} offset  - where the block starts in it
 */
function sha512Block(hash /*:number[]*/, words /*:number[]*/, offset /*:number*/) /*:void*/ {
    schedule: for(let t = 0; t < 80; ++t) {
        if(t < 16) {
            W_HIGH[t] = words[offset + 2 * t] | 0;
            W_LOW[t]  = words[offset + 2 * t + 1] | 0;

            continue schedule;
        }

        const xHigh   = W_HIGH[t - 15]
            , xLow    = W_LOW[t - 15]
            , yHigh   = W_HIGH[t - 2]
            , yLow    = W_LOW[t - 2]
            , s0High  = (xHigh >>> 1 | xLow << 31) ^ (xHigh >>> 8 | xLow << 24) ^ xHigh >>> 7
            , s0Low   = (xLow >>> 1 | xHigh << 31) ^ (xLow >>> 8 | xHigh << 24) ^ (xLow >>> 7 | xHigh << 25)
            , s1High  = (yHigh >>> 19 | yLow << 13) ^ (yLow >>> 29 | yHigh << 3) ^ yHigh >>> 6
            , s1Low   = (yLow >>> 19 | yHigh << 13) ^ (yHigh >>> 29 | yLow << 3) ^ (yLow >>> 6 | yHigh << 26)
            , low     = (s1Low >>> 0) + (W_LOW[t - 7] >>> 0) + (s0Low >>> 0) + (W_LOW[t - 16] >>> 0);

        // W[t] = σ1(W[t-2]) + W[t-7] + σ0(W[t-15]) + W[t-16].
        W_HIGH[t] = s1High + W_HIGH[t - 7] + s0High + W_HIGH[t - 16] + (low / TWO_32 | 0) | 0;
        W_LOW[t]  = low | 0;
    } // :schedule

    let aHigh   = hash[0]
        , aLow  = hash[1]
        , bHigh = hash[2]
        , bLow  = hash[3]
        , cHigh = hash[4]
        , cLow  = hash[5]
        , dHigh = hash[6]
        , dLow  = hash[7]
        , eHigh = hash[8]
        , eLow  = hash[9]
        , fHigh = hash[10]
        , fLow  = hash[11]
        , gHigh = hash[12]
        , gLow  = hash[13]
        , hHigh = hash[14]
        , hLow  = hash[15];

    rounds: for(let t = 0; t < 80; ++t) {
        // T1 = h + Σ1(e) + Ch(e, f, g) + K[t] + W[t], where Σ1 is ROTR 14, 18 and 41.
        const sigma1High = (eHigh >>> 14 | eLow << 18) ^ (eHigh >>> 18 | eLow << 14) ^ (eLow >>> 9 | eHigh << 23)
            , sigma1Low  = (eLow >>> 14 | eHigh << 18) ^ (eLow >>> 18 | eHigh << 14) ^ (eHigh >>> 9 | eLow << 23)
            , chHigh     = eHigh & fHigh ^ ~eHigh & gHigh
            , chLow      = eLow & fLow ^ ~eLow & gLow
            , t1Sum      = (hLow >>> 0) + (sigma1Low >>> 0) + (chLow >>> 0) + SHA_512_K[2 * t + 1] + (W_LOW[t] >>> 0)
            , t1High     = hHigh + sigma1High + chHigh + SHA_512_K[2 * t] + W_HIGH[t] + (t1Sum / TWO_32 | 0) | 0
            , t1Low      = t1Sum | 0;

        // T2 = Σ0(a) + Maj(a, b, c), where Σ0 is ROTR 28, 34 and 39.
        const sigma0High = (aHigh >>> 28 | aLow << 4) ^ (aLow >>> 2 | aHigh << 30) ^ (aLow >>> 7 | aHigh << 25)
            , sigma0Low  = (aLow >>> 28 | aHigh << 4) ^ (aHigh >>> 2 | aLow << 30) ^ (aHigh >>> 7 | aLow << 25)
            , majHigh    = aHigh & bHigh ^ aHigh & cHigh ^ bHigh & cHigh
            , majLow     = aLow & bLow ^ aLow & cLow ^ bLow & cLow
            , t2Sum      = (sigma0Low >>> 0) + (majLow >>> 0)
            , t2High     = sigma0High + majHigh + (t2Sum / TWO_32 | 0) | 0
            , t2Low      = t2Sum | 0;

        hHigh = gHigh;
        hLow  = gLow;
        gHigh = fHigh;
        gLow  = fLow;
        fHigh = eHigh;
        fLow  = eLow;

        const eSum = (dLow >>> 0) + (t1Low >>> 0);

        eHigh = dHigh + t1High + (eSum / TWO_32 | 0) | 0;
        eLow  = eSum | 0;
        dHigh = cHigh;
        dLow  = cLow;
        cHigh = bHigh;
        cLow  = bLow;
        bHigh = aHigh;
        bLow  = aLow;

        const aSum = (t1Low >>> 0) + (t2Low >>> 0);

        aHigh = t1High + t2High + (aSum / TWO_32 | 0) | 0;
        aLow  = aSum | 0;
    } // :rounds

    const working = [aHigh, aLow, bHigh, bLow, cHigh, cLow, dHigh, dLow, eHigh, eLow, fHigh, fLow, gHigh, gLow, hHigh, hLow];

    adding: for(let index = 0; index < 16; index += 2) {
        const low = (hash[index + 1] >>> 0) + (working[index + 1] >>> 0);

        hash[index]     = hash[index] + working[index] + (low / TWO_32 | 0) | 0;
        hash[index + 1] = low | 0;
    } // :adding
}

// Each hash function, by its Web Cryptography name: its block and digest sizes in
// bytes, its initial hash value, and its computation on one block.
export const HASHES = {
    'SHA-1':     { block: 64, size: 20, start: SHA_1_START, compute: sha1Block }
    , 'SHA-256': { block: 64, size: 32, start: SHA_256_START, compute: sha256Block }
    , 'SHA-384': { block: 128, size: 48, start: SHA_384_START, compute: sha512Block }
    , 'SHA-512': { block: 128, size: 64, start: SHA_512_START, compute: sha512Block }
};

/**
 * Bytes as big-endian 32-bit words, padded as §5.1.1 and §5.1.2 say when `total`
 * is given: a 1 bit, zeros, and the message's length in bits at the end of the last
 * block, in 64 bits for a 64-byte block and 128 for a 128-byte one. Without it, the
 * bytes must fill whole blocks.
 *
 * @param {number[]} bytes
 * @param {number} block  - the block size in bytes
 * @param {?number} total - the whole message's length in bytes, `bytes` its end
 * @returns {number[]}
 */
function messageWords(bytes /*:number[]*/, block /*:number*/, total /*:?number*/) /*:number[]*/ {
    const padded = total === null ? bytes.length : bytes.length + 1 + block / 8 + (block - (bytes.length + 1 + block / 8) % block) % block
        , words  = new Array(padded / 4);

    zeros: for(let index = 0; index < words.length; ++index)
        words[index] = 0;

    reading: for(let index = 0; index < bytes.length; ++index)
        words[index >> 2] |= bytes[index] << 24 - (index & 3) * 8;

    if(total !== null) {
        const bits = total * 8;

        words[bytes.length >> 2] |= 0x80 << 24 - (bytes.length & 3) * 8;
        words[words.length - 2] = bits / TWO_32 | 0;
        words[words.length - 1] = bits % TWO_32 | 0;
    }

    return words;
}

/**
 * Runs a hash function on whole blocks of words, from a hash value.
 *
 * @param {object} hash    - one of HASHES
 * @param {number[]} value - the hash value to start from, left as it is
 * @param {number[]} words
 * @returns {number[]} the new hash value
 */
function computeBlocks(hash /*:object*/, value /*:number[]*/, words /*:number[]*/) /*:number[]*/ {
    const state = value.slice()
        , step  = hash.block / 4;

    blocks: for(let offset = 0; offset < words.length; offset += step)
        hash.compute(state, words, offset);

    return state;
}

/**
 * The digest's bytes from a hash value: its words big-endian, as many as the digest
 * size takes (§6.5: SHA-384 keeps 6 of SHA-512's 8 64-bit words).
 *
 * @param {object} hash - one of HASHES
 * @param {number[]} value
 * @returns {number[]}
 */
function digestBytes(hash /*:object*/, value /*:number[]*/) /*:number[]*/ {
    const bytes = new Array(hash.size);

    writing: for(let index = 0; index < hash.size; ++index)
        bytes[index] = value[index >> 2] >>> 24 - (index & 3) * 8 & 0xFF;

    return bytes;
}

/**
 * The end of a message hashed from a hash value that whole blocks made, `before`
 * bytes of them: what HMAC needs, after the padded key's block.
 *
 * @param {object} hash    - one of HASHES
 * @param {number[]} value
 * @param {number} before  - the bytes the value has taken in
 * @param {number[]} bytes - the rest of the message
 * @returns {number[]} the digest
 */
function finish(hash /*:object*/, value /*:number[]*/, before /*:number*/, bytes /*:number[]*/) /*:number[]*/ {
    return digestBytes(hash, computeBlocks(hash, value, messageWords(bytes, hash.block, before + bytes.length)));
}

/**
 * A message's digest.
 *
 * @param {string} name - "SHA-1", "SHA-256", "SHA-384" or "SHA-512"
 * @param {number[]} bytes
 * @returns {number[]}
 */
export function digest(name /*:string*/, bytes /*:number[]*/) /*:number[]*/ {
    const hash = HASHES[name];

    return finish(hash, hash.start, 0, bytes);
}

/**
 * An HMAC key made ready (RFC 2104 §2): the hash values after the key's block XOR
 * ipad and after its block XOR opad, so each message needs only its own blocks. A
 * key longer than the block is hashed first; a shorter one is padded with zeros.
 *
 * @param {string} name - the hash function
 * @param {number[]} key
 * @returns {object} { hash, inner, outer }
 */
export function hmacKey(name /*:string*/, key /*:number[]*/) /*:object*/ {
    const hash   = HASHES[name]
        , padded = key.length > hash.block ? digest(name, key) : key.slice()
        , inner  = new Array(hash.block)
        , outer  = new Array(hash.block);

    padding: for(let index = 0; index < hash.block; ++index) {
        const byte = index < padded.length ? padded[index] : 0;

        inner[index] = byte ^ 0x36;
        outer[index] = byte ^ 0x5C;
    } // :padding

    return { hash, inner: computeBlocks(hash, hash.start, messageWords(inner, hash.block, null)), outer: computeBlocks(hash, hash.start, messageWords(outer, hash.block, null)) };
}

/**
 * A message's HMAC (RFC 2104 §2): H(K XOR opad, H(K XOR ipad, text)).
 *
 * @param {object} key - from hmacKey
 * @param {number[]} message
 * @returns {number[]}
 */
export function hmac(key /*:object*/, message /*:number[]*/) /*:number[]*/ {
    const hash = key.hash;

    return finish(hash, key.outer, hash.block, finish(hash, key.inner, hash.block, message));
}

/**
 * PBKDF2 (RFC 8018 §5.2), with HMAC on a hash function as its PRF: each block of the
 * derived key is U1 XOR U2 XOR … XOR Uc, where U1 is the PRF of the salt and the
 * block's number, and each U after it the PRF of the one before.
 *
 * @param {string} name       - the hash function
 * @param {number[]} password
 * @param {number[]} salt
 * @param {number} iterations - c
 * @param {number} length     - dkLen, in bytes
 * @returns {number[]}
 */
export function pbkdf2(name /*:string*/, password /*:number[]*/, salt /*:number[]*/, iterations /*:number*/, length /*:number*/) /*:number[]*/ {
    const key     = hmacKey(name, password)
        , derived = [];

    blocks: for(let number = 1; derived.length < length; ++number) {
        let u = hmac(key, salt.concat([number >>> 24 & 0xFF, number >>> 16 & 0xFF, number >>> 8 & 0xFF, number & 0xFF]));

        const block = u.slice();

        iterating: for(let count = 1; count < iterations; ++count) {
            u = hmac(key, u);

            xoring: for(let index = 0; index < block.length; ++index)
                block[index] ^= u[index];
        } // :iterating

        derived.push.apply(derived, block);
    } // :blocks

    return derived.slice(0, length);
}

/**
 * HKDF (RFC 5869 §2): extract a pseudorandom key from the input keying material
 * with the salt (§2.2), then expand it with the info into `length` bytes (§2.3).
 *
 * @param {string} name       - the hash function
 * @param {number[]} material - IKM
 * @param {number[]} salt
 * @param {number[]} info
 * @param {number} length     - L, in bytes, at most 255 times the digest size
 * @returns {number[]}
 */
export function hkdf(name /*:string*/, material /*:number[]*/, salt /*:number[]*/, info /*:number[]*/, length /*:number*/) /*:number[]*/ {
    const key    = hmacKey(name, hmac(hmacKey(name, salt), material))
        , output = [];

    let block = [];

    expanding: for(let number = 1; output.length < length; ++number) {
        block = hmac(key, block.concat(info, [number]));
        output.push.apply(output, block);
    } // :expanding

    return output.slice(0, length);
}
