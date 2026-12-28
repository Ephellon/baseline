// aes.esx.js
// AES (FIPS 197, the Advanced Encryption Standard) and the modes crypto.subtle uses,
// over arrays of byte values, for Windows Script Host: CBC and CTR (NIST SP 800-38A
// §6.2, §6.5), GCM (NIST SP 800-38D §7) and the AES Key Wrap (RFC 3394 §2.2).
//
// The cipher works on a block as four big-endian 32-bit words, one for each column,
// with the usual lookup tables: each round's SubBytes, ShiftRows and MixColumns
// become four lookups and XORs per column. The tables are built when the module
// loads, from the S-box, which is built from its definition.
//
// The code works on numbers only, so baseline's assists can go: compiled, it then
// runs at JScript's own speed.
"ban assists";

// The S-box and its inverse (FIPS 197 §5.1.1): the multiplicative inverse in
// GF(2^8), then the affine transformation.
const S_BOX         = new Array(256);
const INVERSE_S_BOX = new Array(256);

// The encryption tables: ENCRYPT_0[x] is the column (2s, s, s, 3s) for s = S_BOX[x],
// MixColumns' contribution of a byte in the top row; the others are it rotated a byte
// at a time, for the rows below. The decryption tables do the same for the inverse
// S-box and InvMixColumns, (14s, 9s, 13s, 11s).
const ENCRYPT_0 = new Array(256);
const ENCRYPT_1 = new Array(256);
const ENCRYPT_2 = new Array(256);
const ENCRYPT_3 = new Array(256);
const DECRYPT_0 = new Array(256);
const DECRYPT_1 = new Array(256);
const DECRYPT_2 = new Array(256);
const DECRYPT_3 = new Array(256);

// The round constants of the key expansion (§5.2): x^(i-1) in GF(2^8), in a word's top byte.
const ROUND_CONSTANTS = [0x01000000, 0x02000000, 0x04000000, 0x08000000, 0x10000000, 0x20000000, 0x40000000, 0x80000000, 0x1B000000, 0x36000000];

// R, the reduction of SP 800-38D §6.3 (11100001 then 120 zero bits), as GHASH's top word.
const GHASH_R = 0xE1000000;

// RFC 3394 §2.2.3.1's default initial value, A6A6A6A6A6A6A6A6, as two words.
const KW_IV = 0xA6A6A6A6;

/**
 * A byte times x in GF(2^8), reduced by the polynomial x^8 + x^4 + x^3 + x + 1.
 *
 * @param {number} byte
 * @returns {number}
 */
function timesX(byte /*:number*/) /*:number*/ {
    return (byte << 1 ^ (byte & 0x80 ? 0x1B : 0)) & 0xFF;
}

/**
 * Two bytes multiplied in GF(2^8).
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
function multiply(a /*:number*/, b /*:number*/) /*:number*/ {
    let product = 0;

    bits: while(b !== 0) {
        if(b & 1)
            product ^= a;

        a = timesX(a);
        b >>>= 1;
    } // :bits

    return product;
}

/**
 * Builds the S-boxes and the tables. Powers of the generator 3 list every nonzero
 * byte, so each byte's inverse is the power that takes its exponent to 255.
 */
function buildTables() /*:void*/ {
    const powers    = new Array(255)
        , exponents = new Array(256);

    powers: for(let exponent = 0, value = 1; exponent < 255; ++exponent) {
        powers[exponent]  = value;
        exponents[value]  = exponent;
        value            ^= timesX(value);
    } // :powers

    bytes: for(let byte = 0; byte < 256; ++byte) {
        const inverse = byte === 0 ? 0 : powers[(255 - exponents[byte]) % 255]
            , rotated = inverse << 1 ^ inverse << 2 ^ inverse << 3 ^ inverse << 4
            , box     = (inverse ^ rotated ^ rotated >>> 8 ^ 0x63) & 0xFF;

        S_BOX[byte]        = box;
        INVERSE_S_BOX[box] = byte;
    } // :bytes

    tables: for(let byte = 0; byte < 256; ++byte) {
        const box     = S_BOX[byte]
            , column  = multiply(box, 2) << 24 | box << 16 | box << 8 | multiply(box, 3)
            , inverse = INVERSE_S_BOX[byte]
            , back    = multiply(inverse, 14) << 24 | multiply(inverse, 9) << 16 | multiply(inverse, 13) << 8 | multiply(inverse, 11);

        ENCRYPT_0[byte] = column;
        ENCRYPT_1[byte] = column >>> 8 | column << 24;
        ENCRYPT_2[byte] = column >>> 16 | column << 16;
        ENCRYPT_3[byte] = column >>> 24 | column << 8;
        DECRYPT_0[byte] = back;
        DECRYPT_1[byte] = back >>> 8 | back << 24;
        DECRYPT_2[byte] = back >>> 16 | back << 16;
        DECRYPT_3[byte] = back >>> 24 | back << 8;
    } // :tables
}

buildTables();

/**
 * A word with SubWord applied (§5.2): the S-box on each of its bytes.
 *
 * @param {number} word
 * @returns {number}
 */
function subWord(word /*:number*/) /*:number*/ {
    return S_BOX[word >>> 24] << 24 | S_BOX[word >>> 16 & 0xFF] << 16 | S_BOX[word >>> 8 & 0xFF] << 8 | S_BOX[word & 0xFF];
}

/**
 * An AES key expanded (§5.2) into its round keys, and the round keys of the
 * equivalent inverse cipher (§5.3.5): the same in reverse order, with InvMixColumns
 * applied to all but the first and last.
 *
 * @param {number[]} key - 16, 24 or 32 bytes
 * @returns {object} { rounds, encrypt, decrypt }
 */
export function expandKey(key /*:number[]*/) /*:object*/ {
    const words   = key.length / 4
        , rounds  = words + 6
        , encrypt = new Array(4 * (rounds + 1))
        , decrypt = new Array(4 * (rounds + 1));

    expanding: for(let index = 0; index < encrypt.length; ++index) {
        if(index < words) {
            encrypt[index] = key[4 * index] << 24 | key[4 * index + 1] << 16 | key[4 * index + 2] << 8 | key[4 * index + 3];

            continue expanding;
        }

        let word = encrypt[index - 1];

        if(index % words === 0)
            word = subWord(word << 8 | word >>> 24) ^ ROUND_CONSTANTS[index / words - 1];
        else if(words > 6 && index % words === 4)
            word = subWord(word);

        encrypt[index] = encrypt[index - words] ^ word;
    } // :expanding

    reversing: for(let round = 0; round <= rounds; ++round) {
        columns: for(let column = 0; column < 4; ++column) {
            const word = encrypt[4 * (rounds - round) + column];

            // The tables hold the inverse S-box too, which the S-box first undoes.
            decrypt[4 * round + column] = round === 0 || round === rounds ? word : DECRYPT_0[S_BOX[word >>> 24]] ^ DECRYPT_1[S_BOX[word >>> 16 & 0xFF]] ^ DECRYPT_2[S_BOX[word >>> 8 & 0xFF]] ^ DECRYPT_3[S_BOX[word & 0xFF]];
        } // :columns
    } // :reversing

    return { rounds, encrypt, decrypt };
}

/**
 * The cipher (§5.1) on one block of four words, in place.
 *
 * @param {object} key - from expandKey
 * @param {number[]} block
 */
function encryptBlock(key /*:object*/, block /*:number[]*/) /*:void*/ {
    const keys = key.encrypt;

    let s0   = block[0] ^ keys[0]
        , s1 = block[1] ^ keys[1]
        , s2 = block[2] ^ keys[2]
        , s3 = block[3] ^ keys[3]
        , at = 4;

    rounds: for(let round = 1; round < key.rounds; ++round) {
        const t0 = ENCRYPT_0[s0 >>> 24] ^ ENCRYPT_1[s1 >>> 16 & 0xFF] ^ ENCRYPT_2[s2 >>> 8 & 0xFF] ^ ENCRYPT_3[s3 & 0xFF] ^ keys[at]
            , t1 = ENCRYPT_0[s1 >>> 24] ^ ENCRYPT_1[s2 >>> 16 & 0xFF] ^ ENCRYPT_2[s3 >>> 8 & 0xFF] ^ ENCRYPT_3[s0 & 0xFF] ^ keys[at + 1]
            , t2 = ENCRYPT_0[s2 >>> 24] ^ ENCRYPT_1[s3 >>> 16 & 0xFF] ^ ENCRYPT_2[s0 >>> 8 & 0xFF] ^ ENCRYPT_3[s1 & 0xFF] ^ keys[at + 2]
            , t3 = ENCRYPT_0[s3 >>> 24] ^ ENCRYPT_1[s0 >>> 16 & 0xFF] ^ ENCRYPT_2[s1 >>> 8 & 0xFF] ^ ENCRYPT_3[s2 & 0xFF] ^ keys[at + 3];

        s0  = t0;
        s1  = t1;
        s2  = t2;
        s3  = t3;
        at += 4;
    } // :rounds

    // The last round has no MixColumns.
    block[0] = (S_BOX[s0 >>> 24] << 24 | S_BOX[s1 >>> 16 & 0xFF] << 16 | S_BOX[s2 >>> 8 & 0xFF] << 8 | S_BOX[s3 & 0xFF]) ^ keys[at];
    block[1] = (S_BOX[s1 >>> 24] << 24 | S_BOX[s2 >>> 16 & 0xFF] << 16 | S_BOX[s3 >>> 8 & 0xFF] << 8 | S_BOX[s0 & 0xFF]) ^ keys[at + 1];
    block[2] = (S_BOX[s2 >>> 24] << 24 | S_BOX[s3 >>> 16 & 0xFF] << 16 | S_BOX[s0 >>> 8 & 0xFF] << 8 | S_BOX[s1 & 0xFF]) ^ keys[at + 2];
    block[3] = (S_BOX[s3 >>> 24] << 24 | S_BOX[s0 >>> 16 & 0xFF] << 16 | S_BOX[s1 >>> 8 & 0xFF] << 8 | S_BOX[s2 & 0xFF]) ^ keys[at + 3];
}

/**
 * The equivalent inverse cipher (§5.3.5) on one block of four words, in place:
 * InvShiftRows takes each row's byte from the column to its left.
 *
 * @param {object} key - from expandKey
 * @param {number[]} block
 */
function decryptBlock(key /*:object*/, block /*:number[]*/) /*:void*/ {
    const keys = key.decrypt;

    let s0   = block[0] ^ keys[0]
        , s1 = block[1] ^ keys[1]
        , s2 = block[2] ^ keys[2]
        , s3 = block[3] ^ keys[3]
        , at = 4;

    rounds: for(let round = 1; round < key.rounds; ++round) {
        const t0 = DECRYPT_0[s0 >>> 24] ^ DECRYPT_1[s3 >>> 16 & 0xFF] ^ DECRYPT_2[s2 >>> 8 & 0xFF] ^ DECRYPT_3[s1 & 0xFF] ^ keys[at]
            , t1 = DECRYPT_0[s1 >>> 24] ^ DECRYPT_1[s0 >>> 16 & 0xFF] ^ DECRYPT_2[s3 >>> 8 & 0xFF] ^ DECRYPT_3[s2 & 0xFF] ^ keys[at + 1]
            , t2 = DECRYPT_0[s2 >>> 24] ^ DECRYPT_1[s1 >>> 16 & 0xFF] ^ DECRYPT_2[s0 >>> 8 & 0xFF] ^ DECRYPT_3[s3 & 0xFF] ^ keys[at + 2]
            , t3 = DECRYPT_0[s3 >>> 24] ^ DECRYPT_1[s2 >>> 16 & 0xFF] ^ DECRYPT_2[s1 >>> 8 & 0xFF] ^ DECRYPT_3[s0 & 0xFF] ^ keys[at + 3];

        s0  = t0;
        s1  = t1;
        s2  = t2;
        s3  = t3;
        at += 4;
    } // :rounds

    block[0] = (INVERSE_S_BOX[s0 >>> 24] << 24 | INVERSE_S_BOX[s3 >>> 16 & 0xFF] << 16 | INVERSE_S_BOX[s2 >>> 8 & 0xFF] << 8 | INVERSE_S_BOX[s1 & 0xFF]) ^ keys[at];
    block[1] = (INVERSE_S_BOX[s1 >>> 24] << 24 | INVERSE_S_BOX[s0 >>> 16 & 0xFF] << 16 | INVERSE_S_BOX[s3 >>> 8 & 0xFF] << 8 | INVERSE_S_BOX[s2 & 0xFF]) ^ keys[at + 1];
    block[2] = (INVERSE_S_BOX[s2 >>> 24] << 24 | INVERSE_S_BOX[s1 >>> 16 & 0xFF] << 16 | INVERSE_S_BOX[s0 >>> 8 & 0xFF] << 8 | INVERSE_S_BOX[s3 & 0xFF]) ^ keys[at + 2];
    block[3] = (INVERSE_S_BOX[s3 >>> 24] << 24 | INVERSE_S_BOX[s2 >>> 16 & 0xFF] << 16 | INVERSE_S_BOX[s1 >>> 8 & 0xFF] << 8 | INVERSE_S_BOX[s0 & 0xFF]) ^ keys[at + 3];
}

/**
 * Four big-endian words from 16 bytes of an array, from `offset`; bytes past its end
 * read as zero.
 *
 * @param {number[]} bytes
 * @param {number} offset
 * @returns {number[]}
 */
function readBlock(bytes /*:number[]*/, offset /*:number*/) /*:number[]*/ {
    const block = [0, 0, 0, 0];

    reading: for(let index = 0; index < 16 && offset + index < bytes.length; ++index)
        block[index >> 2] |= bytes[offset + index] << 24 - (index & 3) * 8;

    return block;
}

/**
 * Appends a block's bytes to an array, at most `count` of them.
 *
 * @param {number[]} block
 * @param {number[]} out
 * @param {number} count
 */
function writeBlock(block /*:number[]*/, out /*:number[]*/, count /*:number*/) /*:void*/ {
    writing: for(let index = 0; index < count; ++index)
        out.push(block[index >> 2] >>> 24 - (index & 3) * 8 & 0xFF);
}

/**
 * CBC encryption (SP 800-38A §6.2), after the padding of RFC 2315 §10.3 note 2: p
 * bytes of value p, 1 to 16, to make whole blocks.
 *
 * @param {object} key  - from expandKey
 * @param {number[]} iv - 16 bytes
 * @param {number[]} bytes
 * @returns {number[]}
 */
export function cbcEncrypt(key /*:object*/, iv /*:number[]*/, bytes /*:number[]*/) /*:number[]*/ {
    const padding = 16 - bytes.length % 16
        , padded  = bytes.slice()
        , out     = [];

    padding: for(let count = 0; count < padding; ++count)
        padded.push(padding);

    let chain = readBlock(iv, 0);

    blocks: for(let offset = 0; offset < padded.length; offset += 16) {
        const block = readBlock(padded, offset);

        chaining: for(let index = 0; index < 4; ++index)
            block[index] ^= chain[index];

        encryptBlock(key, block);
        writeBlock(block, out, 16);
        chain = block;
    } // :blocks

    return out;
}

/**
 * CBC decryption (SP 800-38A §6.2), and the padding taken off again: null when the
 * padding is not RFC 2315's.
 *
 * @param {object} key     - from expandKey
 * @param {number[]} iv    - 16 bytes
 * @param {number[]} bytes - whole blocks
 * @returns {?number[]}
 */
export function cbcDecrypt(key /*:object*/, iv /*:number[]*/, bytes /*:number[]*/) /*:?number[]*/ {
    const out = [];

    let chain = readBlock(iv, 0);

    blocks: for(let offset = 0; offset < bytes.length; offset += 16) {
        const block  = readBlock(bytes, offset)
            , cipher = block.slice();

        decryptBlock(key, block);

        chaining: for(let index = 0; index < 4; ++index)
            block[index] ^= chain[index];

        writeBlock(block, out, 16);
        chain = cipher;
    } // :blocks

    const padding = out[out.length - 1];

    if(padding === 0 || padding > 16)
        return null;

    checking: for(let index = out.length - padding; index < out.length; ++index)
        if(out[index] !== padding)
            return null;

    return out.slice(0, out.length - padding);
}

/**
 * CTR encryption and decryption (SP 800-38A §6.5), which are the same: each block
 * XORs with the cipher of a counter block, whose rightmost `bits` bits count up by
 * one from block to block, wrapping around (the standard incrementing function of
 * Appendix B.1); the bits to their left stay.
 *
 * @param {object} key       - from expandKey
 * @param {number[]} counter - the first counter block, 16 bytes
 * @param {number} bits      - m, 1 to 128
 * @param {number[]} bytes
 * @returns {number[]}
 */
export function ctr(key /*:object*/, counter /*:number[]*/, bits /*:number*/, bytes /*:number[]*/) /*:number[]*/ {
    const count = counter.slice()
        , out   = [];

    blocks: for(let offset = 0; offset < bytes.length; offset += 16) {
        const stream = readBlock(count, 0)
            , block  = readBlock(bytes, offset);

        encryptBlock(key, stream);

        xoring: for(let index = 0; index < 4; ++index)
            block[index] ^= stream[index];

        writeBlock(block, out, Math.min(16, bytes.length - offset));

        // The increment, a byte at a time from the right, within the counter's bits.
        let left = bits;

        incrementing: for(let index = 15; left > 0; --index) {
            const width = Math.min(8, left)
                , mask  = (1 << width) - 1
                , next  = (count[index] & mask) + 1 & mask;

            count[index] = count[index] & ~mask & 0xFF | next;

            if(next !== 0)
                break incrementing;

            left -= width;
        } // :incrementing
    } // :blocks

    return out;
}

/**
 * Multiplies a block by H in GF(2^128) (SP 800-38D §6.3, Algorithm 1), in place: for
 * each bit of the block, from the left, add V when it is set, then multiply V by x,
 * a shift right that brings in R when a bit falls off.
 *
 * @param {number[]} block - four words
 * @param {number[]} h     - four words
 */
function multiplyH(block /*:number[]*/, h /*:number[]*/) /*:void*/ {
    let z0   = 0
        , z1 = 0
        , z2 = 0
        , z3 = 0
        , v0 = h[0]
        , v1 = h[1]
        , v2 = h[2]
        , v3 = h[3];

    words: for(let word = 0; word < 4; ++word) {
        const x = block[word];

        bits: for(let bit = 31; bit >= 0; --bit) {
            if(x >>> bit & 1) {
                z0 ^= v0;
                z1 ^= v1;
                z2 ^= v2;
                z3 ^= v3;
            }

            const carry = v3 & 1;

            v3 = v3 >>> 1 | v2 << 31;
            v2 = v2 >>> 1 | v1 << 31;
            v1 = v1 >>> 1 | v0 << 31;
            v0 = v0 >>> 1 ^ (carry ? GHASH_R : 0);
        } // :bits
    } // :words

    block[0] = z0;
    block[1] = z1;
    block[2] = z2;
    block[3] = z3;
}

/**
 * GHASH (SP 800-38D §6.4) of some bytes, zero-padded to whole blocks, carried on from
 * `state`, in place.
 *
 * @param {number[]} state - four words, Y so far
 * @param {number[]} h     - four words
 * @param {number[]} bytes
 */
function ghash(state /*:number[]*/, h /*:number[]*/, bytes /*:number[]*/) /*:void*/ {
    blocks: for(let offset = 0; offset < bytes.length; offset += 16) {
        const block = readBlock(bytes, offset);

        adding: for(let index = 0; index < 4; ++index)
            state[index] ^= block[index];

        multiplyH(state, h);
    } // :blocks
}

/**
 * GHASH's last block: the bit lengths of the additional data and of the ciphertext,
 * 64 bits each.
 *
 * @param {number[]} state - four words, changed
 * @param {number[]} h     - four words
 * @param {number} aadBytes
 * @param {number} cipherBytes
 */
function ghashLengths(state /*:number[]*/, h /*:number[]*/, aadBytes /*:number*/, cipherBytes /*:number*/) /*:void*/ {
    state[0] ^= aadBytes * 8 / 4294967296 | 0;
    state[1] ^= aadBytes * 8 % 4294967296 | 0;
    state[2] ^= cipherBytes * 8 / 4294967296 | 0;
    state[3] ^= cipherBytes * 8 % 4294967296 | 0;
    multiplyH(state, h);
}

/**
 * GCM's hash subkey H and pre-counter block J0 (SP 800-38D §7.1 steps 1 and 2): J0 is
 * a 96-bit IV followed by 31 zero bits and a 1, or else GHASH of the IV, padded, and
 * its length.
 *
 * @param {object} key - from expandKey
 * @param {number[]} iv
 * @returns {object} { h, j0 }
 */
function gcmStart(key /*:object*/, iv /*:number[]*/) /*:object*/ {
    const h = [0, 0, 0, 0];

    encryptBlock(key, h);

    if(iv.length === 12) {
        const j0 = readBlock(iv, 0);

        j0[3] = 1;

        return { h, j0 };
    }

    const j0 = [0, 0, 0, 0];

    ghash(j0, h, iv);
    ghashLengths(j0, h, 0, iv.length);

    return { h, j0 };
}

/**
 * GCTR (SP 800-38D §6.5), from the counter block after J0: each block XORs with the
 * cipher of the counter, whose last 32 bits count up (inc32), wrapping around.
 *
 * @param {object} key - from expandKey
 * @param {number[]} j0
 * @param {number[]} bytes
 * @returns {number[]}
 */
function gctr(key /*:object*/, j0 /*:number[]*/, bytes /*:number[]*/) /*:number[]*/ {
    const counter = j0.slice()
        , out     = [];

    blocks: for(let offset = 0; offset < bytes.length; offset += 16) {
        counter[3] = counter[3] + 1 | 0;

        const stream = counter.slice()
            , block  = readBlock(bytes, offset);

        encryptBlock(key, stream);

        xoring: for(let index = 0; index < 4; ++index)
            block[index] ^= stream[index];

        writeBlock(block, out, Math.min(16, bytes.length - offset));
    } // :blocks

    return out;
}

/**
 * GCM's tag (SP 800-38D §7.1 steps 5 and 6): the cipher of J0 XOR GHASH of the
 * additional data and the ciphertext, each padded, and their lengths; its first
 * `tagBits` bits.
 *
 * @param {object} key     - from expandKey
 * @param {object} start   - from gcmStart
 * @param {number[]} aad
 * @param {number[]} cipher
 * @param {number} tagBits - a multiple of 8
 * @returns {number[]}
 */
function gcmTag(key /*:object*/, start /*:object*/, aad /*:number[]*/, cipher /*:number[]*/, tagBits /*:number*/) /*:number[]*/ {
    const state = [0, 0, 0, 0]
        , mask  = start.j0.slice()
        , tag   = [];

    ghash(state, start.h, aad);
    ghash(state, start.h, cipher);
    ghashLengths(state, start.h, aad.length, cipher.length);
    encryptBlock(key, mask);

    xoring: for(let index = 0; index < 4; ++index)
        state[index] ^= mask[index];

    writeBlock(state, tag, tagBits / 8);

    return tag;
}

/**
 * GCM's authenticated encryption (SP 800-38D §7.1): the ciphertext, then the tag.
 *
 * @param {object} key     - from expandKey
 * @param {number[]} iv
 * @param {number[]} aad   - the additional data
 * @param {number[]} bytes
 * @param {number} tagBits - 32, 64, 96, 104, 112, 120 or 128
 * @returns {number[]}
 */
export function gcmEncrypt(key /*:object*/, iv /*:number[]*/, aad /*:number[]*/, bytes /*:number[]*/, tagBits /*:number*/) /*:number[]*/ {
    const start  = gcmStart(key, iv)
        , cipher = gctr(key, start.j0, bytes);

    return cipher.concat(gcmTag(key, start, aad, cipher, tagBits));
}

/**
 * GCM's authenticated decryption (SP 800-38D §7.2): the plaintext, or null when the
 * tag, the last `tagBits` bits, is not the ciphertext's. The tags are compared in full
 * however soon they differ, in constant time.
 *
 * @param {object} key     - from expandKey
 * @param {number[]} iv
 * @param {number[]} aad   - the additional data
 * @param {number[]} bytes - the ciphertext, then the tag
 * @param {number} tagBits
 * @returns {?number[]}
 */
export function gcmDecrypt(key /*:object*/, iv /*:number[]*/, aad /*:number[]*/, bytes /*:number[]*/, tagBits /*:number*/) /*:?number[]*/ {
    const start  = gcmStart(key, iv)
        , cipher = bytes.slice(0, bytes.length - tagBits / 8)
        , given  = bytes.slice(bytes.length - tagBits / 8)
        , tag    = gcmTag(key, start, aad, cipher, tagBits);

    let difference = 0;

    comparing: for(let index = 0; index < tag.length; ++index)
        difference |= tag[index] ^ given[index];

    return difference === 0 ? gctr(key, start.j0, cipher) : null;
}

/**
 * The AES Key Wrap (RFC 3394 §2.2.1, the index-based form) of whole 64-bit blocks,
 * with the default initial value: six passes over the blocks, each block enciphered
 * behind A, and A XORed with the step's number t.
 *
 * @param {object} key     - from expandKey
 * @param {number[]} bytes - a multiple of 8
 * @returns {number[]}
 */
export function kwWrap(key /*:object*/, bytes /*:number[]*/) /*:number[]*/ {
    const n      = bytes.length / 8
        , blocks = [];

    let a0   = KW_IV
        , a1 = KW_IV;

    reading: for(let index = 0; index < n; ++index)
        blocks.push(readBlock(bytes.slice(8 * index, 8 * index + 8), 0).slice(0, 2));

    passes: for(let j = 0; j < 6; ++j) {
        steps: for(let i = 0; i < n; ++i) {
            const block = [a0, a1, blocks[i][0], blocks[i][1]];

            encryptBlock(key, block);

            a0        = block[0];
            a1        = block[1] ^ n * j + i + 1;
            blocks[i] = [block[2], block[3]];
        } // :steps
    } // :passes

    const out = [];

    writeBlock([a0, a1, 0, 0], out, 8);

    writing: for(let index = 0; index < n; ++index)
        writeBlock(blocks[index], out, 8);

    return out;
}

/**
 * The AES Key Unwrap (RFC 3394 §2.2.2): the wrap's passes undone, last first; null
 * when A does not end as the default initial value, the integrity check (§2.2.3).
 *
 * @param {object} key     - from expandKey
 * @param {number[]} bytes - a multiple of 8, at least 24
 * @returns {?number[]}
 */
export function kwUnwrap(key /*:object*/, bytes /*:number[]*/) /*:?number[]*/ {
    const n      = bytes.length / 8 - 1
        , blocks = []
        , first  = readBlock(bytes.slice(0, 8), 0);

    let a0   = first[0]
        , a1 = first[1];

    reading: for(let index = 1; index <= n; ++index)
        blocks.push(readBlock(bytes.slice(8 * index, 8 * index + 8), 0).slice(0, 2));

    passes: for(let j = 5; j >= 0; --j) {
        steps: for(let i = n - 1; i >= 0; --i) {
            const block = [a0, a1 ^ n * j + i + 1, blocks[i][0], blocks[i][1]];

            decryptBlock(key, block);

            a0        = block[0];
            a1        = block[1];
            blocks[i] = [block[2], block[3]];
        } // :steps
    } // :passes

    if((a0 ^ KW_IV | a1 ^ KW_IV) !== 0)
        return null;

    const out = [];

    writing: for(let index = 0; index < n; ++index)
        writeBlock(blocks[index], out, 8);

    return out;
}
