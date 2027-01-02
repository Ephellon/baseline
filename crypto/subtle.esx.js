// subtle.esx.js
// The SubtleCrypto and CryptoKey interfaces of the W3C Web Cryptography API Level 2
// (Editor's Draft, 21 December 2026, https://w3c.github.io/webcrypto/, §13 and §14),
// for Windows Script Host, with the algorithms AES-CTR (§27), AES-CBC (§28), AES-GCM
// (§29), AES-KW (§30), HMAC (§31), SHA (§32), HKDF (§33) and PBKDF2 (§34), and the
// public-key algorithms Ed25519 (§25) and X25519 (§26). hashing.esx.js, aes.esx.js
// and curve25519.esx.js do their arithmetic, and der.esx.js reads and writes the
// public keys' formats.
//
// Every method returns a promise. Its arguments are converted and its algorithm
// normalized (§18.4.4) at once, and an error there rejects the promise; the rest
// runs in a task of its own, as the standard's "in parallel" steps would, and settles
// the promise there.

import { DOMException } from './exceptions.esx.js';
import { HASHES, digest, hmacKey, hmac, pbkdf2, hkdf } from './hashing.esx.js';
import { expandKey, cbcEncrypt, cbcDecrypt, ctr, gcmEncrypt, gcmDecrypt, kwWrap, kwUnwrap } from './aes.esx.js';
import { randomHex } from './random.esx.js';

// The recognized key usage values (§13.2's KeyUsage), in the order a key's usages
// are listed (the usage intersection, §14.3).
const USAGES = ['encrypt', 'decrypt', 'sign', 'verify', 'deriveKey', 'deriveBits', 'wrapKey', 'unwrapKey'];

// KeyFormat (§14.1).
const FORMATS = ['raw', 'spki', 'pkcs8', 'jwk'];

// The dictionaries an algorithm's parameters convert to, beyond Algorithm's name: each
// member, in Web IDL's order (by name), with its type and whether it is required.
const ALGORITHM           = [];
const HMAC_IMPORT_PARAMS  = [['hash', 'hash', true], ['length', 'unsigned long', false]];
const HMAC_KEY_GEN_PARAMS = HMAC_IMPORT_PARAMS;
const HKDF_PARAMS         = [['hash', 'hash', true], ['info', 'buffer', true], ['salt', 'buffer', true]];
const PBKDF2_PARAMS       = [['hash', 'hash', true], ['iterations', 'unsigned long', true], ['salt', 'buffer', true]];
const AES_CTR_PARAMS      = [['counter', 'buffer', true], ['length', 'octet', true]];
const AES_CBC_PARAMS      = [['iv', 'buffer', true]];
const AES_GCM_PARAMS      = [['additionalData', 'buffer', false], ['iv', 'buffer', true], ['tagLength', 'octet', false]];
const AES_KEY_GEN_PARAMS  = [['length', 'unsigned short', true]];
const AES_DERIVED_PARAMS  = AES_KEY_GEN_PARAMS;
const ECDH_DERIVE_PARAMS  = [['public', 'key', true]];

// The AES algorithms, which share their keys' operations (§27.7.3 to §27.7.6).
const AES_NAMES = ['AES-CTR', 'AES-CBC', 'AES-GCM', 'AES-KW'];

// supportedAlgorithms (§18.4.2): for each operation, its algorithms by name, with the
// dictionary each one's parameters convert to.
const SUPPORTED = {
    'digest':           { 'SHA-1': ALGORITHM, 'SHA-256': ALGORITHM, 'SHA-384': ALGORITHM, 'SHA-512': ALGORITHM }
    , 'sign':           { 'HMAC': ALGORITHM, 'Ed25519': ALGORITHM }
    , 'verify':         { 'HMAC': ALGORITHM, 'Ed25519': ALGORITHM }
    , 'encrypt':        { 'AES-CTR': AES_CTR_PARAMS, 'AES-CBC': AES_CBC_PARAMS, 'AES-GCM': AES_GCM_PARAMS }
    , 'decrypt':        { 'AES-CTR': AES_CTR_PARAMS, 'AES-CBC': AES_CBC_PARAMS, 'AES-GCM': AES_GCM_PARAMS }
    , 'wrapKey':        { 'AES-KW': ALGORITHM }
    , 'unwrapKey':      { 'AES-KW': ALGORITHM }
    , 'generateKey':    { 'HMAC': HMAC_KEY_GEN_PARAMS, 'AES-CTR': AES_KEY_GEN_PARAMS, 'AES-CBC': AES_KEY_GEN_PARAMS, 'AES-GCM': AES_KEY_GEN_PARAMS, 'AES-KW': AES_KEY_GEN_PARAMS, 'Ed25519': ALGORITHM, 'X25519': ALGORITHM }
    , 'importKey':      { 'HMAC': HMAC_IMPORT_PARAMS, 'HKDF': ALGORITHM, 'PBKDF2': ALGORITHM, 'AES-CTR': ALGORITHM, 'AES-CBC': ALGORITHM, 'AES-GCM': ALGORITHM, 'AES-KW': ALGORITHM, 'Ed25519': ALGORITHM, 'X25519': ALGORITHM }
    , 'exportKey':      { 'HMAC': ALGORITHM, 'AES-CTR': ALGORITHM, 'AES-CBC': ALGORITHM, 'AES-GCM': ALGORITHM, 'AES-KW': ALGORITHM, 'Ed25519': ALGORITHM, 'X25519': ALGORITHM }
    , 'deriveBits':     { 'HKDF': HKDF_PARAMS, 'PBKDF2': PBKDF2_PARAMS, 'X25519': ECDH_DERIVE_PARAMS }
    , 'get key length': { 'HMAC': HMAC_IMPORT_PARAMS, 'HKDF': ALGORITHM, 'PBKDF2': ALGORITHM, 'AES-CTR': AES_DERIVED_PARAMS, 'AES-CBC': AES_DERIVED_PARAMS, 'AES-GCM': AES_DERIVED_PARAMS, 'AES-KW': AES_DERIVED_PARAMS }
};

// The usages each kind of key takes (§27.7.4, §30.3.4, §31.6.4, §33.4.2, §34.4.2).
const KEY_USAGES = {
    'HMAC':      ['sign', 'verify']
    , 'HKDF':    ['deriveKey', 'deriveBits']
    , 'PBKDF2':  ['deriveKey', 'deriveBits']
    , 'AES-CTR': ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    , 'AES-CBC': ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    , 'AES-GCM': ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    , 'AES-KW':  ['wrapKey', 'unwrapKey']
    , 'Ed25519': ['sign', 'verify']
    , 'X25519':  ['deriveKey', 'deriveBits']
};

// The public-key algorithms, whose arithmetic and formats (curve25519.esx.js and
// der.esx.js) load the first time a method makes one of their keys: loaded with the
// rest, they cost a script that wants only random bytes or a hash a third more time to
// start interpreted, and a tenth more compiled. A key of theirs exists only once they
// are loaded, so the methods that use a key find them there.
const PUBLIC_KEY_NAMES = ['Ed25519', 'X25519'];

// The modules, once loaded.
let der      = null
    , curves = null;

// Ed25519 and X25519 keys (§25.3, §26.3): their object identifiers (RFC 8410 §3), the
// usages of each kind of key, the JWK "use" their usages call for, and a private key's
// public key, from its 32 bytes. X25519's public key is X25519(a, 9) (RFC 7748 §6.1).
const OKP_KEYS = {
    'Ed25519':  { oid: '1.3.101.112', privateUsages: ['sign'], publicUsages: ['verify'], use: 'sig', derive: (seed) => curves.ed25519PublicKey(seed) }
    , 'X25519': { oid: '1.3.101.110', privateUsages: ['deriveKey', 'deriveBits'], publicUsages: [], use: 'enc', derive: (seed) => curves.x25519(seed, [9, ...new Array(31).fill(0)]) }
};

// The JWK "alg" of an AES key, after its length: "A128" then this (§27.7.4).
const AES_JWK_ALGS = { 'AES-CTR': 'CTR', 'AES-CBC': 'CBC', 'AES-GCM': 'GCM', 'AES-KW': 'KW' };

// The largest value of each Web IDL integer type the dictionaries use.
const INTEGER_LIMITS = { 'octet': 0xFF, 'unsigned short': 0xFFFF, 'unsigned long': 0xFFFFFFFF };

// The tag lengths AES-GCM takes, in bits (§29.4.1).
const GCM_TAG_LENGTHS = [32, 64, 96, 104, 112, 120, 128];

// The JWK "alg" of an HMAC key, by its hash (§31.6.4).
const HMAC_JWK_ALGS = { 'SHA-1': 'HS1', 'SHA-256': 'HS256', 'SHA-384': 'HS384', 'SHA-512': 'HS512' };

// The JsonWebKey dictionary's members (§15) that are strings, read in Web IDL's
// order with ext and key_ops; oth, a list of dictionaries no algorithm here uses,
// is not read.
const JWK_STRINGS = ['alg', 'crv', 'd', 'dp', 'dq', 'e', 'k', 'kty', 'n', 'p', 'q', 'qi', 'use', 'x', 'y'];

// Each hex digit's value, by its character code, for reading bytes out of toHex.
const NIBBLES = [];

nibbles: for(let digit = 0; digit < 16; ++digit)
    NIBBLES['0123456789abcdef'.charCodeAt(digit)] = digit;

// Makes the one SubtleCrypto object, and CryptoKeys; anything else is an illegal
// constructor.
const MAKING = Symbol('making a crypto object');

// The internal slots of each CryptoKey (§13.3), and the SubtleCrypto objects made.
const KEYS    = new WeakMap();
const SUBTLES = new WeakSet();

/**
 * Web IDL's DOMString conversion: ToString, which refuses a Symbol.
 *
 * @param {*} value
 * @returns {string}
 */
function domString(value /*:any*/) /*:string*/ {
    if(typeof value === 'symbol')
        throw new TypeError("Cannot convert a Symbol value to a string");

    return String(value);
}

/**
 * Whether a value is an object to Web IDL: an object or a function.
 *
 * @param {*} value
 * @returns {boolean}
 */
function isObject(value /*:any*/) /*:boolean*/ {
    return value !== null && (typeof value === 'object' || typeof value === 'function');
}

/**
 * Whether a value is a BufferSource: an ArrayBuffer, or a typed array or DataView.
 *
 * @param {*} value
 * @returns {boolean}
 */
function isBufferSource(value /*:any*/) /*:boolean*/ {
    return ArrayBuffer.isView(value) || value instanceof ArrayBuffer;
}

/**
 * Web IDL's BufferSource conversion: the value itself, or a TypeError.
 *
 * @param {*} value
 * @param {string} where - the argument, for the message
 * @returns {*}
 */
function bufferSource(value /*:any*/, where /*:string*/) /*:any*/ {
    if(!isBufferSource(value))
        throw new TypeError(where + " is not an ArrayBuffer or an ArrayBufferView.");

    return value;
}

/**
 * The bytes a BufferSource holds, copied ("get a copy of the bytes held by the buffer
 * source"). They are read out through toHex, about twice as fast as reading the
 * elements one at a time.
 *
 * @param {*} source
 * @returns {number[]}
 */
function copyBytes(source /*:any*/) /*:number[]*/ {
    const view = ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source);

    return hexBytes(view.toHex());
}

/**
 * The bytes lower-case hex digits stand for, two for each.
 *
 * @param {string} hex
 * @returns {number[]}
 */
function hexBytes(hex /*:string*/) /*:number[]*/ {
    const bytes = new Array(hex.length / 2);

    reading: for(let index = 0, digit = 0; index < bytes.length; ++index, digit += 2)
        bytes[index] = NIBBLES[hex.charCodeAt(digit)] << 4 | NIBBLES[hex.charCodeAt(digit + 1)];

    return bytes;
}

/**
 * A new ArrayBuffer holding bytes ("create an ArrayBuffer").
 *
 * @param {number[]} bytes
 * @returns {ArrayBuffer}
 */
function arrayBuffer(bytes /*:number[]*/) /*:ArrayBuffer*/ {
    const view = new Uint8Array(bytes.length);

    view.set(bytes);

    return view.buffer;
}

/**
 * Web IDL's [EnforceRange] unsigned long (or octet, up to 255) conversion: a whole
 * number in range, or a TypeError.
 *
 * @param {*} value
 * @param {number} largest
 * @param {string} where - the member, for the message
 * @returns {number}
 */
function enforceRange(value /*:any*/, largest /*:number*/, where /*:string*/) /*:number*/ {
    const number = Number(value);

    if(!Number.isFinite(number))
        throw new TypeError(where + " is not a finite number.");

    const whole = Math.trunc(number);

    if(whole < 0 || whole > largest)
        throw new TypeError(where + " is outside the range 0 to " + largest + ".");

    return whole === 0 ? 0 : whole;
}

/**
 * Web IDL's conversion of an enumeration: a string that is one of its values, or a
 * TypeError.
 *
 * @param {*} value
 * @param {string[]} values
 * @param {string} where - the argument, for the message
 * @returns {string}
 */
function enumeration(value /*:any*/, values /*:string[]*/, where /*:string*/) /*:string*/ {
    const text = domString(value);

    if(!values.includes(text))
        throw new TypeError(where + " '" + text + "' is not a valid enum value.");

    return text;
}

/**
 * Web IDL's sequence<KeyUsage> conversion: the values an iterable gives, each one a
 * key usage, or a TypeError.
 *
 * @param {*} value
 * @param {string} where - the argument, for the message
 * @returns {string[]}
 */
function usageSequence(value /*:any*/, where /*:string*/) /*:string[]*/ {
    if(!isObject(value) || typeof value[Symbol.iterator] !== 'function')
        throw new TypeError(where + " is not a sequence.");

    return Array.from(value, (usage) => enumeration(usage, USAGES, where + "'s value"));
}

/**
 * The usage intersection of a key's usages with every recognized usage (§14.3's
 * "normalized value"): each one once, in USAGES' order.
 *
 * @param {string[]} usages
 * @returns {string[]}
 */
function normalizedUsages(usages /*:string[]*/) /*:string[]*/ {
    return USAGES.filter((usage) => usages.includes(usage));
}

/**
 * A CryptoKey argument (Web IDL's interface conversion): the key itself, or a
 * TypeError.
 *
 * @param {*} value
 * @param {string} where - the argument, for the message
 * @returns {CryptoKey}
 */
function cryptoKey(value /*:any*/, where /*:string*/) /*:CryptoKey*/ {
    if(!KEYS.has(value))
        throw new TypeError(where + " is not of type 'CryptoKey'.");

    return value;
}

/**
 * A name for an ASCII case-insensitive match: upper-cased when it is ASCII, where
 * toUpperCase changes the letters alone, and null otherwise, since every registered
 * name is ASCII (toUpperCase would make U+017F, the long s, an "S").
 *
 * @param {string} text
 * @returns {?string}
 */
function asciiUpperCase(text /*:string*/) /*:?string*/ {
    return /^[\x00-\x7F]*$/.test(text) ? text.toUpperCase() : null;
}

/**
 * Web IDL's (object or DOMString) conversion, of AlgorithmIdentifier: an object as it
 * is, and anything else as a string.
 *
 * @param {*} value
 * @returns {*}
 */
function algorithmIdentifier(value /*:any*/) /*:any*/ {
    return isObject(value) ? value : domString(value);
}

/**
 * Normalizing an algorithm (§18.4.4): the algorithm's registered name and its
 * parameters, converted to its dictionary for the operation, with each BufferSource
 * copied and each hash normalized for "digest". An unknown name is a
 * NotSupportedError; a dictionary that does not convert, a TypeError.
 *
 * @param {string} operation - a key of SUPPORTED
 * @param {*} algorithm      - an AlgorithmIdentifier, converted
 * @returns {object}
 */
function normalize(operation /*:string*/, algorithm /*:any*/) /*:object*/ {
    const dictionary = isObject(algorithm) ? algorithm : { name: algorithm }
        , registered = SUPPORTED[operation];

    // The Algorithm dictionary's one member, required.
    const given = Reflect.get(dictionary, 'name');

    if(given === void null)
        throw new TypeError("The algorithm has no name.");

    const wanted = asciiUpperCase(domString(given))
        , name   = Object.keys(registered).find((key) => asciiUpperCase(key) === wanted);

    if(name === void null)
        throw new DOMException("Unrecognized algorithm name", 'NotSupportedError');

    // The dictionary converts again, as the algorithm's own type.
    const normalized = { name };

    domString(Reflect.get(dictionary, 'name'));

    members: for(const [member, type, required] of registered[name]) {
        const value = Reflect.get(dictionary, member);

        if(value === void null) {
            if(required)
                throw new TypeError("The algorithm " + name + " requires " + member + ".");

            continue members;
        }

        if(type === 'hash')
            normalized[member] = algorithmIdentifier(value);
        else if(type === 'key')
            normalized[member] = cryptoKey(value, name + "'s " + member);
        else if(type === 'buffer')
            normalized[member] = bufferSource(value, name + "'s " + member);
        else
            normalized[member] = enforceRange(value, INTEGER_LIMITS[type], name + "'s " + member);
    } // :members

    // Then each BufferSource is copied, and each hash normalized.
    copying: for(const [member, type] of registered[name]) {
        if(!(member in normalized))
            continue copying;

        if(type === 'buffer')
            normalized[member] = copyBytes(normalized[member]);
        else if(type === 'hash')
            normalized[member] = normalize('digest', normalized[member]);
    } // :copying

    return normalized;
}

/**
 * wrapKey's and unwrapKey's normalizing (§14.3.11 step 2, §14.3.12 step 2): for the
 * first operation, or when that fails, for the second.
 *
 * @param {string} first  - "wrapKey" or "unwrapKey"
 * @param {string} second - "encrypt" or "decrypt"
 * @param {*} algorithm   - an AlgorithmIdentifier, converted
 * @returns {object}
 */
function normalizeEither(first /*:string*/, second /*:string*/, algorithm /*:any*/) /*:object*/ {
    try {
        return normalize(first, algorithm);
    } catch(error) {
        return normalize(second, algorithm);
    }
}

/**
 * A string's UTF-8 bytes, for a wrapped JWK's JSON, whose JSON.stringify leaves no
 * lone surrogate.
 *
 * @param {string} text
 * @returns {number[]}
 */
function utf8Encode(text /*:string*/) /*:number[]*/ {
    const bytes = [];

    characters: for(let index = 0; index < text.length; ++index) {
        let code = text.charCodeAt(index);

        if(true
            && code >= 0xD800
            && code <= 0xDBFF /* lead surrogates */
            && index + 1 < text.length
        ) {
            code = 0x10000 + (code - 0xD800 << 10) + (text.charCodeAt(index + 1) - 0xDC00);
            ++index;
        }

        if(code < 0x80)
            bytes.push(code);
        else if(code < 0x800)
            bytes.push(0xC0 | code >> 6, 0x80 | code & 0x3F);
        else if(code < 0x10000)
            bytes.push(0xE0 | code >> 12, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);
        else
            bytes.push(0xF0 | code >> 18, 0x80 | code >> 12 & 0x3F, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);
    } // :characters

    return bytes;
}

/**
 * Bytes read as UTF-8 (the Encoding Standard's decoder, §8.1.1): each byte that cannot
 * start or go on a character is U+FFFD, and a byte that breaks a sequence off starts
 * what follows.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
function utf8Decode(bytes /*:number[]*/) /*:string*/ {
    const units = [];

    let code     = 0
        , needed = 0
        , seen   = 0
        , lower  = 0x80
        , upper  = 0xBF;

    bytes: for(let index = 0; index < bytes.length; ++index) {
        const byte = bytes[index];

        if(needed === 0) {
            needed = byte >= 0xC2 && byte <= 0xDF ? 1 : byte >= 0xE0 && byte <= 0xEF ? 2 : byte >= 0xF0 && byte <= 0xF4 ? 3 : 0;
            lower  = byte === 0xE0 ? 0xA0 : byte === 0xF0 ? 0x90 : 0x80;
            upper  = byte === 0xED ? 0x9F : byte === 0xF4 ? 0x8F : 0xBF;
            code   = byte & [0xFF, 0x1F, 0xF, 0x7][needed];

            if(needed === 0)
                units.push(byte <= 0x7F ? byte : 0xFFFD /* <REPLACEMENT CHARACTER> */);

            continue bytes;
        }

        if(byte < lower || byte > upper) {
            code = needed = seen = 0;
            units.push(0xFFFD /* <REPLACEMENT CHARACTER> */);
            --index;

            continue bytes;
        }

        lower = 0x80;
        upper = 0xBF;
        code  = code << 6 | byte & 0x3F;

        if(++seen !== needed)
            continue bytes;

        if(code < 0x10000)
            units.push(code);
        else
            units.push(0xD800 + (code - 0x10000 >> 10), 0xDC00 + (code - 0x10000 & 0x3FF));

        code = needed = seen = 0;
    } // :bytes

    if(needed !== 0)
        units.push(0xFFFD /* <REPLACEMENT CHARACTER> */);

    return String.fromCharCode.apply(null, units);
}

/**
 * Parsing a JWK (§14.3.12's "parse a JWK"): bytes read as UTF-8, then JSON.parse, which
 * throws its SyntaxError, then the JsonWebKey conversion; one without "kty" is a
 * DataError.
 *
 * @param {number[]} bytes
 * @returns {object}
 */
function parseJwk(bytes /*:number[]*/) /*:object*/ {
    const jwk = jsonWebKey(JSON.parse(utf8Decode(bytes)));

    if(jwk.kty === void null)
        throw new DOMException("The JWK has no \"kty\".", 'DataError');

    return jwk;
}

/**
 * A promise for what an operation's steps give: argument conversion and the steps
 * before "in parallel" run now, and throwing rejects it (Web IDL turns an operation's
 * exceptions into a rejected promise); `later`, what they return, runs in a task of
 * its own and settles it, with what it gives, or with the promise it gives.
 *
 * @param {function} steps - () => later
 * @returns {Promise}
 */
function operation(steps /*:function*/) /*:Promise*/ {
    let later = null;

    try {
        later = steps();
    } catch(error) {
        return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
        setTimeout(() => {
            try {
                resolve(later());
            } catch(error) {
                reject(error);
            }
        }, 0);
    });
}

/**
 * An operation's later steps, after the public-key modules load when an algorithm it
 * names needs them: a promise for what the steps give, which settles the operation's.
 *
 * @param {string[]} names - the algorithms the operation makes keys of
 * @param {function} later
 * @returns {function}
 */
function loading(names /*:string[]*/, later /*:function*/) /*:function*/ {
    if(der !== null || !names.some((name) => PUBLIC_KEY_NAMES.includes(name)))
        return later;

    return () => Promise.all([import('./der.esx.js'), import('./curve25519.esx.js')]).then(([formats, arithmetic]) => {
        der    = formats;
        curves = arithmetic;

        return later();
    });
}

/**
 * The brand check and argument count of a SubtleCrypto method.
 *
 * @param {*} self          - the call's `this`
 * @param {number} given    - how many arguments the call has
 * @param {number} required - how many arguments it requires
 * @param {string} method
 */
function checkCall(self /*:any*/, given /*:number*/, required /*:number*/, method /*:string*/) /*:void*/ {
    if(!SUBTLES.has(self))
        throw new TypeError("SubtleCrypto." + method + ": Illegal invocation");

    if(given < required)
        throw new TypeError("SubtleCrypto." + method + ": " + required + " arguments required, but only " + given + " present.");
}

/**
 * A new CryptoKey (§13), its usages and extractable set later.
 *
 * @param {string} type      - "secret", "public" or "private"
 * @param {object} algorithm - its KeyAlgorithm
 * @param {number[]} handle  - its key material
 * @returns {CryptoKey}
 */
function newKey(type /*:string*/, algorithm /*:object*/, handle /*:number[]*/) /*:CryptoKey*/ {
    const key = new CryptoKey(MAKING);

    KEYS.set(key, { type, algorithm, handle, extractable: false, usages: [], algorithmObject: null, usagesObject: null });

    return key;
}

/**
 * Throws a SyntaxError when a key's usages are not all ones its algorithm takes.
 *
 * @param {string[]} usages
 * @param {string} name - the algorithm
 */
function checkUsages(usages /*:string[]*/, name /*:string*/) /*:void*/ {
    if(!usages.every((usage) => KEY_USAGES[name].includes(usage)))
        throw new DOMException("Unsupported key usage for a " + name + " key", 'SyntaxError');
}

/**
 * HMAC's block size in bits (§31.6.3 and §31.6.6: Table 2 of NIST SP 800-224, or 512
 * for SHA-1): its default key length.
 *
 * @param {object} hash - a normalized hash algorithm
 * @returns {number}
 */
function hmacBlockBits(hash /*:object*/) /*:number*/ {
    return HASHES[hash.name].block * 8;
}

/**
 * The first `length` bits of some bytes, the bits past them in the last byte cleared.
 *
 * @param {number[]} bytes
 * @param {number} length
 * @returns {number[]}
 */
function firstBits(bytes /*:number[]*/, length /*:number*/) /*:number[]*/ {
    const kept = bytes.slice(0, Math.ceil(length / 8));

    if(length % 8 !== 0)
        kept[kept.length - 1] &= 0xFF << 8 - length % 8 & 0xFF;

    return kept;
}

/**
 * A JWK's member of octets in base64url, JWA §6.4's "k" (a symmetric key's octets) or
 * RFC 8037 §2's "x" and "d": decoded, or a DataError.
 *
 * @param {*} text
 * @param {string} member
 * @returns {number[]}
 */
function jwkOctets(text /*:any*/, member /*:string*/ = 'k') /*:number[]*/ {
    if(typeof text !== 'string')
        throw new DOMException("The JWK has no \"" + member + "\".", 'DataError');

    try {
        return copyBytes(Uint8Array.fromBase64(text, { alphabet: 'base64url' }));
    } catch(error) {
        throw new DOMException("The JWK's \"" + member + "\" is not base64url.", 'DataError');
    }
}

/**
 * Bytes in base64url, without padding, for a JWK's members.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
function base64url(bytes /*:number[]*/) /*:string*/ {
    return new Uint8Array(bytes).toBase64({ alphabet: 'base64url', omitPadding: true });
}

/**
 * Throws a SyntaxError when a key's usages are not all among those given.
 *
 * @param {string[]} usages
 * @param {string[]} allowed
 */
function checkOnly(usages /*:string[]*/, allowed /*:string[]*/) /*:void*/ {
    if(!usages.every((usage) => allowed.includes(usage)))
        throw new DOMException("Unsupported key usage for this key", 'SyntaxError');
}

/**
 * The usage intersection of some usages with those a key can have (§9).
 *
 * @param {string[]} usages
 * @param {string[]} allowed
 * @returns {string[]}
 */
function intersection(usages /*:string[]*/, allowed /*:string[]*/) /*:string[]*/ {
    return normalizedUsages(usages.filter((usage) => allowed.includes(usage)));
}

/**
 * The checks of a JWK every symmetric key's import makes (§31.6.4): its "use", its
 * "key_ops" and its "ext" must allow the key asked for.
 *
 * @param {object} jwk
 * @param {string} use - the "use" the key's usages call for
 * @param {boolean} extractable
 * @param {string[]} usages
 */
function checkJwk(jwk /*:object*/, use /*:string*/, extractable /*:boolean*/, usages /*:string[]*/) /*:void*/ {
    if(true
        && usages.length > 0
        && jwk.use !== void null
        && jwk.use !== use
    )
        throw new DOMException("The JWK's \"use\" is not \"" + use + "\".", 'DataError');

    if(jwk.key_ops !== void null) {
        const operations = jwk.key_ops;

        if(new Set(operations).size !== operations.length || !usages.every((usage) => operations.includes(usage)))
            throw new DOMException("The JWK's \"key_ops\" do not allow the key's usages.", 'DataError');
    }

    if(jwk.ext === false && extractable)
        throw new DOMException("The JWK is not extractable.", 'DataError');
}

/**
 * Web IDL's conversion of a JsonWebKey dictionary (§15): undefined and null are an
 * empty one, another object gives its members, and anything else is a TypeError.
 *
 * @param {*} value
 * @returns {object}
 */
function jsonWebKey(value /*:any*/) /*:object*/ {
    const jwk = {};

    if(value === void null || value === null)
        return jwk;

    if(!isObject(value))
        throw new TypeError("The key data is not a JsonWebKey.");

    members: for(const member of [...JWK_STRINGS, 'ext', 'key_ops'].sort()) {
        const given = Reflect.get(value, member);

        if(given === void null)
            continue members;

        if(member === 'ext')
            jwk.ext = Boolean(given);
        else if(member === 'key_ops')
            jwk.key_ops = Array.from(given, domString);
        else
            jwk[member] = domString(given);
    } // :members

    return jwk;
}

// The operations of each algorithm (§31.6, §32.3, §33.4, §34.4), by name: what an
// operation's steps say to perform with "the operation specified by" it.
const ALGORITHMS = {
    'SHA-1':     { digest: (algorithm, data) => digest('SHA-1', data) }
    , 'SHA-256': { digest: (algorithm, data) => digest('SHA-256', data) }
    , 'SHA-384': { digest: (algorithm, data) => digest('SHA-384', data) }
    , 'SHA-512': { digest: (algorithm, data) => digest('SHA-512', data) }
    , 'HMAC':    {
        sign: (algorithm, key, data) => hmac(hmacKey(key.algorithm.hash.name, key.handle), data)

        // Verify compares every byte, however soon they differ: in constant time.
        , verify: (algorithm, key, signature, data) => {
            const mac = hmac(hmacKey(key.algorithm.hash.name, key.handle), data);

            let difference = mac.length ^ signature.length;

            comparing: for(let index = 0; index < mac.length; ++index)
                difference |= mac[index] ^ (index < signature.length ? signature[index] : 0);

            return difference === 0;
        }

        , generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, 'HMAC');

            if(algorithm.length === 0)
                throw new DOMException("The key length cannot be 0.", 'OperationError');

            const length = algorithm.length === void null ? hmacBlockBits(algorithm.hash) : algorithm.length
                , bytes  = hexBytes(randomHex(Math.ceil(length / 8)).toLowerCase())
                , key    = newKey('secret', { name: 'HMAC', hash: { name: algorithm.hash.name }, length }, firstBits(bytes, length));

            KEYS.get(key).extractable = extractable;
            KEYS.get(key).usages      = normalizedUsages(usages);

            return key;
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            if(algorithm.length === 0)
                throw new DOMException("The key length cannot be 0.", 'DataError');

            checkUsages(usages, 'HMAC');

            let bytes = null;

            if(format === 'raw') {
                bytes = data
            } else if(format === 'jwk') {
                if(data.kty !== 'oct')
                    throw new DOMException("The JWK's \"kty\" is not \"oct\".", 'DataError');

                bytes = jwkOctets(data.k);

                if(data.alg !== void null && data.alg !== HMAC_JWK_ALGS[algorithm.hash.name])
                    throw new DOMException("The JWK's \"alg\" does not match the hash.", 'DataError');

                checkJwk(data, 'sig', extractable, usages);
            } else {
                throw new DOMException("An HMAC key cannot be imported as " + format + ".", 'NotSupportedError')
            }

            // The length in bits, which a given length may cut by up to 7 bits.
            let length = bytes.length * 8;

            if(length === 0)
                throw new DOMException("The key is empty.", 'DataError');

            if(algorithm.length !== void null) {
                if(algorithm.length > length || algorithm.length <= length - 8)
                    throw new DOMException("The key length does not match the key's " + length + " bits.", 'DataError');

                length = algorithm.length;
            }

            return newKey('secret', { name: 'HMAC', hash: { name: algorithm.hash.name }, length }, firstBits(bytes, length));
        }

        , exportKey: (format, key) => {
            if(format === 'raw')
                return key.handle.slice();

            if(format !== 'jwk')
                throw new DOMException("An HMAC key cannot be exported as " + format + ".", 'NotSupportedError');

            // A dictionary's members come in Web IDL's order, by name.
            return { alg: HMAC_JWK_ALGS[key.algorithm.hash.name], ext: key.extractable, k: new Uint8Array(key.handle).toBase64({ alphabet: 'base64url', omitPadding: true }), key_ops: key.usages.slice(), kty: 'oct' };
        }

        , keyLength: (algorithm) => {
            if(algorithm.length === 0)
                throw new TypeError("The key length cannot be 0.");

            return algorithm.length === void null ? hmacBlockBits(algorithm.hash) : algorithm.length;
        }
    }
    , 'HKDF': {
        deriveBits: (algorithm, key, length) => {
            const size = HASHES[algorithm.hash.name].size;

            if(length === null || length % 8 !== 0)
                throw new DOMException("The length must be a multiple of 8.", 'OperationError');

            if(length > 255 * size * 8)
                throw new DOMException("The length is more than 255 times the hash's.", 'OperationError');

            return hkdf(algorithm.hash.name, key.handle, algorithm.salt, algorithm.info, length / 8);
        }

        , importKey: (algorithm, format, data, extractable, usages) => importSecret('HKDF', format, data, extractable, usages)
        , keyLength: () => null
    }
    , 'PBKDF2': {
        deriveBits: (algorithm, key, length) => {
            if(length === null || length % 8 !== 0)
                throw new DOMException("The length must be a multiple of 8.", 'OperationError');

            if(algorithm.iterations === 0)
                throw new DOMException("The iterations cannot be 0.", 'OperationError');

            if(length === 0)
                return [];

            return pbkdf2(algorithm.hash.name, key.handle, algorithm.salt, algorithm.iterations, length / 8);
        }

        , importKey: (algorithm, format, data, extractable, usages) => importSecret('PBKDF2', format, data, extractable, usages)
        , keyLength: () => null
    }
    , 'AES-CTR': {
        // Encrypt and decrypt are the same (§27.7.1, §27.7.2).
        encrypt: (algorithm, key, data) => aesCtr(algorithm, key, data)
        , decrypt: (algorithm, key, data) => aesCtr(algorithm, key, data)
    }
    , 'AES-CBC': {
        encrypt: (algorithm, key, data) => {
            if(algorithm.iv.length !== 16)
                throw new DOMException("The iv must be 16 bytes.", 'OperationError');

            return cbcEncrypt(expandKey(key.handle), algorithm.iv, data);
        }

        , decrypt: (algorithm, key, data) => {
            if(algorithm.iv.length !== 16)
                throw new DOMException("The iv must be 16 bytes.", 'OperationError');

            if(data.length === 0 || data.length % 16 !== 0)
                throw new DOMException("The data must be whole blocks of 16 bytes.", 'OperationError');

            const plain = cbcDecrypt(expandKey(key.handle), algorithm.iv, data);

            if(plain === null)
                throw new DOMException("The data's padding is not valid.", 'OperationError');

            return plain;
        }
    }
    , 'AES-GCM': {
        encrypt: (algorithm, key, data) => gcmEncrypt(expandKey(key.handle), algorithm.iv, algorithm.additionalData === void null ? [] : algorithm.additionalData, data, gcmTagLength(algorithm))

        , decrypt: (algorithm, key, data) => {
            const tagLength = gcmTagLength(algorithm);

            if(data.length * 8 < tagLength)
                throw new DOMException("The data is shorter than the tag.", 'OperationError');

            const plain = gcmDecrypt(expandKey(key.handle), algorithm.iv, algorithm.additionalData === void null ? [] : algorithm.additionalData, data, tagLength);

            if(plain === null)
                throw new DOMException("The data is not authentic.", 'OperationError');

            return plain;
        }
    }
    , 'AES-KW': {
        // RFC 3394 wraps two 64-bit blocks or more.
        wrapKey: (algorithm, key, data) => {
            if(data.length % 8 !== 0 || data.length < 16)
                throw new DOMException("AES-KW wraps whole 64-bit blocks, at least two.", 'OperationError');

            return kwWrap(expandKey(key.handle), data);
        }

        , unwrapKey: (algorithm, key, data) => {
            const plain = data.length % 8 === 0 && data.length >= 24 ? kwUnwrap(expandKey(key.handle), data) : null;

            if(plain === null)
                throw new DOMException("The wrapped key is not authentic.", 'OperationError');

            return plain;
        }
    }
    , 'Ed25519': {
        sign: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("Ed25519 signs with a private key.", 'InvalidAccessError');

            return curves.ed25519Sign(key.handle, okpPublicKey(key), data);
        }

        , verify: (algorithm, key, signature, data) => {
            if(key.type !== 'public')
                throw new DOMException("Ed25519 verifies with a public key.", 'InvalidAccessError');

            return curves.ed25519Verify(key.handle, signature, data);
        }
    }
    , 'X25519': {
        // Web Cryptography API §26.3.1 Derive Bits, whose checks come in this order.
        deriveBits: (algorithm, key, length) => {
            const publicKey = KEYS.get(algorithm.public);

            if(publicKey.type !== 'public')
                throw new DOMException("The public member is not a public key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== algorithm.name)
                throw new DOMException("The public key is not an X25519 key.", 'InvalidAccessError');

            if(length !== null && length > 256)
                throw new DOMException("X25519 gives 256 bits.", 'OperationError');

            if(key.type !== 'private')
                throw new DOMException("X25519 derives with a private key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== key.algorithm.name)
                throw new DOMException("The keys are not of one algorithm.", 'InvalidAccessError');

            const secret = curves.x25519(key.handle, publicKey.handle);

            if(secret.every((byte) => byte === 0))
                throw new DOMException("The public key has a small order.", 'OperationError');

            return length === null ? secret : firstBits(secret, length);
        }
    }
};

// Each AES algorithm's key operations.
keys: for(const name of AES_NAMES)
    Object.assign(ALGORITHMS[name], aesKeyOperations(name));

// And Ed25519's and X25519's.
curves: for(const name in OKP_KEYS)
    Object.assign(ALGORITHMS[name], okpKeyOperations(name));

/**
 * The public key of an Ed25519 or X25519 key's slots: its own bytes, or a private key's,
 * worked out once.
 *
 * @param {object} key - the key's slots
 * @returns {number[]}
 */
function okpPublicKey(key /*:object*/) /*:number[]*/ {
    if(key.type === 'public')
        return key.handle;

    if(key.publicKey === void null)
        key.publicKey = OKP_KEYS[key.algorithm.name].derive(key.handle);

    return key.publicKey;
}

/**
 * The key operations of Ed25519 and X25519 (§25.3.3 to §25.3.5, §26.3.2 to §26.3.4):
 * key pairs of 32-byte keys, in the raw, spki, pkcs8 and jwk formats.
 *
 * @param {string} name - "Ed25519" or "X25519"
 * @returns {object}
 */
function okpKeyOperations(name /*:string*/) /*:object*/ {
    const curve = OKP_KEYS[name];

    return {
        generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, name);

            const seed       = hexBytes(randomHex(32).toLowerCase())
                , publicKey  = newKey('public', { name }, curve.derive(seed))
                , privateKey = newKey('private', { name }, seed)
                , publicSlots  = KEYS.get(publicKey)
                , privateSlots = KEYS.get(privateKey);

            publicSlots.extractable  = true;
            publicSlots.usages       = intersection(usages, curve.publicUsages);
            privateSlots.extractable = extractable;
            privateSlots.usages      = intersection(usages, curve.privateUsages);
            privateSlots.publicKey   = publicSlots.handle;

            // A CryptoKeyPair dictionary, its members by name.
            return { privateKey, publicKey };
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            if(format === 'spki') {
                checkOnly(usages, curve.publicUsages);

                const info = der.readSpki(data);

                if(info.algorithm !== curve.oid)
                    throw new DOMException("The key is not an " + name + " key.", 'DataError');

                if(info.parameters !== null)
                    throw new DOMException("An " + name + " key has no parameters.", 'DataError');

                if(info.key.length !== 32)
                    throw new DOMException("An " + name + " public key is 32 bytes.", 'DataError');

                return newKey('public', { name }, info.key);
            }

            if(format === 'pkcs8') {
                checkOnly(usages, curve.privateUsages);

                const info = der.readPkcs8(data);

                if(info.algorithm !== curve.oid)
                    throw new DOMException("The key is not an " + name + " key.", 'DataError');

                if(info.parameters !== null)
                    throw new DOMException("An " + name + " key has no parameters.", 'DataError');

                // RFC 8410 §7's CurvePrivateKey, an OCTET STRING of the 32 bytes.
                const seed = der.whole(info.key, der.OCTETS).content;

                if(seed.length !== 32)
                    throw new DOMException("An " + name + " private key is 32 bytes.", 'DataError');

                return newKey('private', { name }, seed);
            }

            if(format === 'jwk') {
                const secret = data.d !== void null;

                checkOnly(usages, secret ? curve.privateUsages : curve.publicUsages);

                if(data.kty !== 'OKP')
                    throw new DOMException("The JWK's \"kty\" is not \"OKP\".", 'DataError');

                if(data.crv !== name)
                    throw new DOMException("The JWK's \"crv\" is not \"" + name + "\".", 'DataError');

                if(true
                    && name === 'Ed25519'
                    && data.alg !== void null
                    && data.alg !== 'Ed25519'
                    && data.alg !== 'EdDSA'
                )
                    throw new DOMException("The JWK's \"alg\" is not \"Ed25519\" or \"EdDSA\".", 'DataError');

                checkJwk(data, curve.use, extractable, usages);

                // RFC 8037 §2: "x" in both, the public key, and "d" in a private one.
                const x = jwkOctets(data.x, 'x');

                if(x.length !== 32)
                    throw new DOMException("The JWK's \"x\" is not 32 bytes.", 'DataError');

                if(!secret)
                    return newKey('public', { name }, x);

                const seed = jwkOctets(data.d, 'd');

                if(seed.length !== 32)
                    throw new DOMException("The JWK's \"d\" is not 32 bytes.", 'DataError');

                const key   = newKey('private', { name }, seed)
                    , slots = KEYS.get(key);

                if(okpPublicKey(slots).join() !== x.join())
                    throw new DOMException("The JWK's \"x\" is not the public key of its \"d\".", 'DataError');

                return key;
            }

            if(format === 'raw') {
                checkOnly(usages, curve.publicUsages);

                if(data.length !== 32)
                    throw new DOMException("An " + name + " public key is 32 bytes.", 'DataError');

                return newKey('public', { name }, data);
            }

            throw new DOMException("An " + name + " key cannot be imported as " + format + ".", 'NotSupportedError');
        }

        , exportKey: (format, key) => {
            if(format === 'jwk') {
                const jwk = name === 'Ed25519' ? { alg: 'Ed25519', crv: name } : { crv: name };

                if(key.type === 'private')
                    jwk.d = base64url(key.handle);

                // A dictionary's members come in Web IDL's order, by name.
                jwk.ext     = key.extractable;
                jwk.key_ops = key.usages.slice();
                jwk.kty     = 'OKP';
                jwk.x       = base64url(okpPublicKey(key));

                return jwk;
            }

            if(true
                && format !== 'spki'
                && format !== 'pkcs8'
                && format !== 'raw'
            )
                throw new DOMException("An " + name + " key cannot be exported as " + format + ".", 'NotSupportedError');

            if(key.type !== (format === 'pkcs8' ? 'private' : 'public'))
                throw new DOMException("A " + key.type + " key cannot be exported as " + format + ".", 'InvalidAccessError');

            if(format === 'spki')
                return der.writeSpki(curve.oid, null, key.handle);

            return format === 'pkcs8' ? der.writePkcs8(curve.oid, null, der.write(der.OCTETS, key.handle)) : key.handle.slice();
        }
    };
}

/**
 * AES-CTR's encrypt and decrypt (§27.7.1): a counter block of 16 bytes, and a counter
 * of 1 to 128 bits.
 *
 * @param {object} algorithm - normalized
 * @param {object} key       - the key's slots
 * @param {number[]} data
 * @returns {number[]}
 */
function aesCtr(algorithm /*:object*/, key /*:object*/, data /*:number[]*/) /*:number[]*/ {
    if(algorithm.counter.length !== 16)
        throw new DOMException("The counter must be 16 bytes.", 'OperationError');

    if(algorithm.length === 0 || algorithm.length > 128)
        throw new DOMException("The counter's length must be 1 to 128 bits.", 'OperationError');

    return ctr(expandKey(key.handle), algorithm.counter, algorithm.length, data);
}

/**
 * AES-GCM's tag length (§29.4.1): 128 bits when left out, or one of GCM_TAG_LENGTHS.
 *
 * @param {object} algorithm - normalized
 * @returns {number}
 */
function gcmTagLength(algorithm /*:object*/) /*:number*/ {
    if(algorithm.tagLength === void null)
        return 128;

    if(!GCM_TAG_LENGTHS.includes(algorithm.tagLength))
        throw new DOMException("The tag length must be 32, 64, 96, 104, 112, 120 or 128.", 'OperationError');

    return algorithm.tagLength;
}

/**
 * Whether a length in bits is an AES key's: 128, 192 or 256.
 *
 * @param {number} bits
 * @returns {boolean}
 */
function isAesLength(bits /*:number*/) /*:boolean*/ {
    return bits === 128 || bits === 192 || bits === 256;
}

/**
 * The key operations an AES algorithm has (§27.7.3 to §27.7.6, and their copies in
 * §28.4, §29.4 and §30.3): keys of 128, 192 or 256 bits, generated, imported and
 * exported as raw bytes or a JWK whose "alg" gives the length and the mode, A128GCM
 * for example.
 *
 * @param {string} name - one of AES_NAMES
 * @returns {object}
 */
function aesKeyOperations(name /*:string*/) /*:object*/ {
    const jwkAlg = (bits) => 'A' + bits + AES_JWK_ALGS[name];

    return {
        generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, name);

            if(!isAesLength(algorithm.length))
                throw new DOMException("An AES key is 128, 192 or 256 bits.", 'OperationError');

            const key = newKey('secret', { name, length: algorithm.length }, hexBytes(randomHex(algorithm.length / 8).toLowerCase()));

            KEYS.get(key).extractable = extractable;
            KEYS.get(key).usages      = normalizedUsages(usages);

            return key;
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            checkUsages(usages, name);

            let bytes = null;

            if(format === 'raw') {
                bytes = data;

                if(!isAesLength(bytes.length * 8))
                    throw new DOMException("An AES key is 128, 192 or 256 bits.", 'DataError');
            } else if(format === 'jwk') {
                if(data.kty !== 'oct')
                    throw new DOMException("The JWK's \"kty\" is not \"oct\".", 'DataError');

                bytes = jwkOctets(data.k);

                if(!isAesLength(bytes.length * 8))
                    throw new DOMException("An AES key is 128, 192 or 256 bits.", 'DataError');

                if(data.alg !== void null && data.alg !== jwkAlg(bytes.length * 8))
                    throw new DOMException("The JWK's \"alg\" is not " + jwkAlg(bytes.length * 8) + ".", 'DataError');

                checkJwk(data, 'enc', extractable, usages);
            } else {
                throw new DOMException("An AES key cannot be imported as " + format + ".", 'NotSupportedError')
            }

            return newKey('secret', { name, length: bytes.length * 8 }, bytes);
        }

        , exportKey: (format, key) => {
            if(format === 'raw')
                return key.handle.slice();

            if(format !== 'jwk')
                throw new DOMException("An AES key cannot be exported as " + format + ".", 'NotSupportedError');

            return { alg: jwkAlg(key.algorithm.length), ext: key.extractable, k: new Uint8Array(key.handle).toBase64({ alphabet: 'base64url', omitPadding: true }), key_ops: key.usages.slice(), kty: 'oct' };
        }

        , keyLength: (algorithm) => {
            if(!isAesLength(algorithm.length))
                throw new DOMException("An AES key is 128, 192 or 256 bits.", 'OperationError');

            return algorithm.length;
        }
    };
}

/**
 * HKDF's and PBKDF2's import key (§33.4.2, §34.4.2): raw bytes only, for deriving,
 * and never extractable.
 *
 * @param {string} name - "HKDF" or "PBKDF2"
 * @param {string} format
 * @param {*} data
 * @param {boolean} extractable
 * @param {string[]} usages
 * @returns {CryptoKey}
 */
function importSecret(name /*:string*/, format /*:string*/, data /*:any*/, extractable /*:boolean*/, usages /*:string[]*/) /*:CryptoKey*/ {
    if(format !== 'raw')
        throw new DOMException("A " + name + " key can only be imported as raw.", 'NotSupportedError');

    checkUsages(usages, name);

    if(extractable !== false)
        throw new DOMException(name + " keys are not extractable.", 'SyntaxError');

    return newKey('secret', { name }, data);
}

/**
 * The end of importKey and deriveKey's steps (§14.3.7, §14.3.9): a secret or private
 * key needs a usage; then it takes its extractable and usages.
 *
 * @param {CryptoKey} key
 * @param {boolean} extractable
 * @param {string[]} usages
 * @returns {CryptoKey}
 */
function finishKey(key /*:CryptoKey*/, extractable /*:boolean*/, usages /*:string[]*/) /*:CryptoKey*/ {
    const slots = KEYS.get(key);

    if((slots.type === 'secret' || slots.type === 'private') && usages.length === 0)
        throw new DOMException("A " + slots.type + " key needs at least one usage.", 'SyntaxError');

    slots.extractable = extractable;
    slots.usages      = normalizedUsages(usages);

    return key;
}

/**
 * The checks a key's use makes (§14.3.1 to §14.3.8): it is the algorithm's, and has
 * the usage.
 *
 * @param {object} algorithm - normalized
 * @param {CryptoKey} key
 * @param {string} usage
 * @returns {object} the key's slots
 */
function useKey(algorithm /*:object*/, key /*:CryptoKey*/, usage /*:string*/) /*:object*/ {
    const slots = KEYS.get(key);

    if(algorithm.name !== slots.algorithm.name)
        throw new DOMException("The key is not a " + algorithm.name + " key.", 'InvalidAccessError');

    if(!slots.usages.includes(usage))
        throw new DOMException("The key's usages do not include \"" + usage + "\".", 'InvalidAccessError');

    return slots;
}

/**
 * CryptoKey (§13): a key, which only SubtleCrypto's methods make.
 */
export class CryptoKey {
    constructor(making /*:any*/ = void null) {
        if(making !== MAKING)
            throw new TypeError("Illegal constructor");
    }

    /** "secret", "public" or "private". */
    get type() /*:string*/ {
        return slotsOf(this, 'type').type;
    }

    /** Whether exportKey may give the key's material. */
    get extractable() /*:boolean*/ {
        return slotsOf(this, 'extractable').extractable;
    }

    /** The key's algorithm, the same object each time. */
    get algorithm() /*:object*/ {
        const slots = slotsOf(this, 'algorithm');

        if(slots.algorithmObject === null)
            slots.algorithmObject = keyAlgorithm(slots.algorithm);

        return slots.algorithmObject;
    }

    /** The key's usages, the same array each time. */
    get usages() /*:string[]*/ {
        const slots = slotsOf(this, 'usages');

        if(slots.usagesObject === null)
            slots.usagesObject = slots.usages.slice();

        return slots.usagesObject;
    }
}

/**
 * A CryptoKey's internal slots, or a TypeError when `this` is not a CryptoKey.
 *
 * @param {*} key
 * @param {string} attribute
 * @returns {object}
 */
function slotsOf(key /*:any*/, attribute /*:string*/) /*:object*/ {
    const slots = KEYS.get(key);

    if(slots === void null)
        throw new TypeError("CryptoKey." + attribute + ": Illegal invocation");

    return slots;
}

/**
 * A KeyAlgorithm as an object (Web IDL's dictionary conversion): KeyAlgorithm's name
 * first, then the derived dictionary's members by name.
 *
 * @param {object} algorithm
 * @returns {object}
 */
function keyAlgorithm(algorithm /*:object*/) /*:object*/ {
    const object = { name: algorithm.name };

    members: for(const member of Object.keys(algorithm).filter((key) => key !== 'name').sort())
        object[member] = algorithm[member] !== null && typeof algorithm[member] === 'object' ? keyAlgorithm(algorithm[member]) : algorithm[member];

    return object;
}

/**
 * The derive bits operation of a key's algorithm, for deriveBits and deriveKey.
 *
 * @param {object} algorithm - normalized
 * @param {object} slots     - the base key's
 * @param {?number} length
 * @returns {number[]}
 */
function deriveBits(algorithm /*:object*/, slots /*:object*/, length /*:?number*/) /*:number[]*/ {
    return ALGORITHMS[algorithm.name].deriveBits(algorithm, slots, length);
}

/**
 * SubtleCrypto (§14): crypto.subtle's interface.
 */
export class SubtleCrypto {
    constructor(making /*:any*/ = void null) {
        if(making !== MAKING)
            throw new TypeError("Illegal constructor");

        SUBTLES.add(this);
    }

    /**
     * encrypt (§14.3.1): data enciphered.
     *
     * @param {*} algorithm - { name: "AES-GCM", iv, additionalData, tagLength },
     *     { name: "AES-CBC", iv } or { name: "AES-CTR", counter, length }
     * @param {CryptoKey} key
     * @param {*} data      - a BufferSource
     * @returns {Promise} an ArrayBuffer
     */
    encrypt(algorithm /*:any*/, key /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'encrypt');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(key, "SubtleCrypto.encrypt: parameter 2")
                , source     = bufferSource(data, "SubtleCrypto.encrypt: parameter 3")
                , normalized = normalize('encrypt', identifier)
                , bytes      = copyBytes(source);

            return () => arrayBuffer(ALGORITHMS[normalized.name].encrypt(normalized, useKey(normalized, base, 'encrypt'), bytes));
        });
    }

    /**
     * decrypt (§14.3.2): data deciphered, and for AES-GCM checked.
     *
     * @param {*} algorithm - as for encrypt
     * @param {CryptoKey} key
     * @param {*} data      - a BufferSource
     * @returns {Promise} an ArrayBuffer
     */
    decrypt(algorithm /*:any*/, key /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'decrypt');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(key, "SubtleCrypto.decrypt: parameter 2")
                , source     = bufferSource(data, "SubtleCrypto.decrypt: parameter 3")
                , normalized = normalize('decrypt', identifier)
                , bytes      = copyBytes(source);

            return () => arrayBuffer(ALGORITHMS[normalized.name].decrypt(normalized, useKey(normalized, base, 'decrypt'), bytes));
        });
    }

    /**
     * sign (§14.3.3): a signature, or a MAC, of data.
     *
     * @param {*} algorithm - "HMAC" or "Ed25519"
     * @param {CryptoKey} key
     * @param {*} data      - a BufferSource
     * @returns {Promise} an ArrayBuffer
     */
    sign(algorithm /*:any*/, key /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'sign');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(key, "SubtleCrypto.sign: parameter 2")
                , source     = bufferSource(data, "SubtleCrypto.sign: parameter 3")
                , normalized = normalize('sign', identifier)
                , bytes      = copyBytes(source);

            return () => arrayBuffer(ALGORITHMS[normalized.name].sign(normalized, useKey(normalized, base, 'sign'), bytes));
        });
    }

    /**
     * verify (§14.3.4): whether a signature, or a MAC, is data's.
     *
     * @param {*} algorithm - "HMAC" or "Ed25519"
     * @param {CryptoKey} key
     * @param {*} signature - a BufferSource
     * @param {*} data      - a BufferSource
     * @returns {Promise} a boolean
     */
    verify(algorithm /*:any*/, key /*:any*/, signature /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 4, 'verify');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(key, "SubtleCrypto.verify: parameter 2")
                , signed     = bufferSource(signature, "SubtleCrypto.verify: parameter 3")
                , source     = bufferSource(data, "SubtleCrypto.verify: parameter 4")
                , normalized = normalize('verify', identifier)
                , mac        = copyBytes(signed)
                , bytes      = copyBytes(source);

            return () => ALGORITHMS[normalized.name].verify(normalized, useKey(normalized, base, 'verify'), mac, bytes);
        });
    }

    /**
     * digest (§14.3.5): data's hash.
     *
     * @param {*} algorithm - "SHA-1", "SHA-256", "SHA-384" or "SHA-512"
     * @param {*} data      - a BufferSource
     * @returns {Promise} an ArrayBuffer
     */
    digest(algorithm /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 2, 'digest');

            const identifier = algorithmIdentifier(algorithm)
                , source     = bufferSource(data, "SubtleCrypto.digest: parameter 2")
                , normalized = normalize('digest', identifier)
                , bytes      = copyBytes(source);

            return () => arrayBuffer(ALGORITHMS[normalized.name].digest(normalized, bytes));
        });
    }

    /**
     * generateKey (§14.3.6): a new random key, or a pair of them.
     *
     * @param {*} algorithm - { name: "HMAC", hash, length }, { name: "AES-GCM", length },
     *     "Ed25519" or "X25519"
     * @param {boolean} extractable
     * @param {string[]} keyUsages
     * @returns {Promise} a CryptoKey, or a CryptoKeyPair for Ed25519 and X25519
     */
    generateKey(algorithm /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'generateKey');

            const identifier = algorithmIdentifier(algorithm)
                , exporting  = Boolean(extractable)
                , usages     = usageSequence(keyUsages, "SubtleCrypto.generateKey: parameter 3")
                , normalized = normalize('generateKey', identifier);

            return loading([normalized.name], () => {
                const result = ALGORITHMS[normalized.name].generateKey(normalized, exporting, usages);

                // A CryptoKey, or a CryptoKeyPair whose private key needs a usage.
                if(!KEYS.has(result)) {
                    if(KEYS.get(result.privateKey).usages.length === 0)
                        throw new DOMException("A private key needs at least one usage.", 'SyntaxError');

                    return result;
                }

                const slots = KEYS.get(result);

                if((slots.type === 'secret' || slots.type === 'private') && usages.length === 0)
                    throw new DOMException("A " + slots.type + " key needs at least one usage.", 'SyntaxError');

                return result;
            });
        });
    }

    /**
     * deriveKey (§14.3.7): a new key, from bits derived from a base key.
     *
     * @param {*} algorithm      - { name: "HKDF" or "PBKDF2", … }
     * @param {CryptoKey} baseKey
     * @param {*} derivedKeyType - the new key's algorithm, { name: "HMAC", hash }
     * @param {boolean} extractable
     * @param {string[]} keyUsages
     * @returns {Promise} a CryptoKey
     */
    deriveKey(algorithm /*:any*/, baseKey /*:any*/, derivedKeyType /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 5, 'deriveKey');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(baseKey, "SubtleCrypto.deriveKey: parameter 2")
                , derived    = algorithmIdentifier(derivedKeyType)
                , exporting  = Boolean(extractable)
                , usages     = usageSequence(keyUsages, "SubtleCrypto.deriveKey: parameter 5")
                , normalized = normalize('deriveBits', identifier)
                , importing  = normalize('importKey', derived)
                , sizing     = normalize('get key length', derived);

            return () => {
                const slots  = useKey(normalized, base, 'deriveKey')
                    , length = ALGORITHMS[sizing.name].keyLength(sizing)
                    , secret = deriveBits(normalized, slots, length)
                    , key    = ALGORITHMS[importing.name].importKey(importing, 'raw', secret, exporting, usages);

                return finishKey(key, exporting, usages);
            };
        });
    }

    /**
     * deriveBits (§14.3.8): bits derived from a base key.
     *
     * @param {*} algorithm    - { name: "HKDF" or "PBKDF2", … }, or { name: "X25519", public }
     * @param {CryptoKey} baseKey
     * @param {?number} length - in bits
     * @returns {Promise} an ArrayBuffer
     */
    deriveBits(algorithm /*:any*/, baseKey /*:any*/, length /*:any*/ = null) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 2, 'deriveBits');

            const identifier = algorithmIdentifier(algorithm)
                , base       = cryptoKey(baseKey, "SubtleCrypto.deriveBits: parameter 2")
                , bits       = length === null || length === void null ? null : enforceRange(length, 0xFFFFFFFF, "SubtleCrypto.deriveBits: parameter 3")
                , normalized = normalize('deriveBits', identifier);

            return () => arrayBuffer(deriveBits(normalized, useKey(normalized, base, 'deriveBits'), bits));
        });
    }

    /**
     * importKey (§14.3.9): a key, from its material.
     *
     * @param {string} format - "raw", "spki", "pkcs8" or "jwk"
     * @param {*} keyData     - a BufferSource, or a JsonWebKey for "jwk"
     * @param {*} algorithm   - "HKDF", "PBKDF2", "Ed25519", "X25519", or { name: "HMAC", hash, length }
     * @param {boolean} extractable
     * @param {string[]} keyUsages
     * @returns {Promise} a CryptoKey
     */
    importKey(format /*:any*/, keyData /*:any*/, algorithm /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 5, 'importKey');

            const kind       = enumeration(format, FORMATS, "SubtleCrypto.importKey: parameter 1")
                , buffered   = isBufferSource(keyData)
                , given      = buffered ? keyData : jsonWebKey(keyData)
                , identifier = algorithmIdentifier(algorithm)
                , exporting  = Boolean(extractable)
                , usages     = usageSequence(keyUsages, "SubtleCrypto.importKey: parameter 5")
                , normalized = normalize('importKey', identifier);

            if(kind === 'jwk' && buffered)
                throw new TypeError("SubtleCrypto.importKey: a \"jwk\" key's data is a JsonWebKey.");

            if(kind !== 'jwk' && !buffered)
                throw new TypeError("SubtleCrypto.importKey: a \"" + kind + "\" key's data is an ArrayBuffer or an ArrayBufferView.");

            const data = buffered ? copyBytes(given) : given;

            return loading([normalized.name], () => finishKey(ALGORITHMS[normalized.name].importKey(normalized, kind, data, exporting, usages), exporting, usages));
        });
    }

    /**
     * exportKey (§14.3.10): a key's material, when it is extractable.
     *
     * @param {string} format - "raw", "spki", "pkcs8" or "jwk"
     * @param {CryptoKey} key
     * @returns {Promise} an ArrayBuffer, or a JsonWebKey for "jwk"
     */
    exportKey(format /*:any*/, key /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 2, 'exportKey');

            const kind     = enumeration(format, FORMATS, "SubtleCrypto.exportKey: parameter 1")
                , exported = cryptoKey(key, "SubtleCrypto.exportKey: parameter 2");

            return () => {
                const slots = KEYS.get(exported);

                if(!(slots.algorithm.name in SUPPORTED.exportKey))
                    throw new DOMException(slots.algorithm.name + " keys cannot be exported.", 'NotSupportedError');

                if(!slots.extractable)
                    throw new DOMException("The key is not extractable.", 'InvalidAccessError');

                const result = ALGORITHMS[slots.algorithm.name].exportKey(kind, slots);

                return kind === 'jwk' ? result : arrayBuffer(result);
            };
        });
    }

    /**
     * wrapKey (§14.3.11): a key exported, then enciphered with another, by AES-KW, or
     * by an algorithm that encrypts.
     *
     * @param {string} format   - "raw" or "jwk", as for exportKey
     * @param {CryptoKey} key   - the key to wrap, extractable
     * @param {CryptoKey} wrappingKey
     * @param {*} wrapAlgorithm - "AES-KW", or encrypt's parameters
     * @returns {Promise} an ArrayBuffer
     */
    wrapKey(format /*:any*/, key /*:any*/, wrappingKey /*:any*/, wrapAlgorithm /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 4, 'wrapKey');

            const kind       = enumeration(format, FORMATS, "SubtleCrypto.wrapKey: parameter 1")
                , wrapped    = cryptoKey(key, "SubtleCrypto.wrapKey: parameter 2")
                , wrapping   = cryptoKey(wrappingKey, "SubtleCrypto.wrapKey: parameter 3")
                , normalized = normalizeEither('wrapKey', 'encrypt', algorithmIdentifier(wrapAlgorithm));

            return () => {
                const slots      = useKey(normalized, wrapping, 'wrapKey')
                    , exported   = KEYS.get(wrapped)
                    , operations = ALGORITHMS[normalized.name];

                if(!(exported.algorithm.name in SUPPORTED.exportKey))
                    throw new DOMException(exported.algorithm.name + " keys cannot be exported.", 'NotSupportedError');

                if(!exported.extractable)
                    throw new DOMException("The key is not extractable.", 'InvalidAccessError');

                const material = ALGORITHMS[exported.algorithm.name].exportKey(kind, exported)
                    , bytes    = kind === 'jwk' ? utf8Encode(JSON.stringify(material)) : material;

                return arrayBuffer(operations.wrapKey !== void null ? operations.wrapKey(normalized, slots, bytes) : operations.encrypt(normalized, slots, bytes));
            };
        });
    }

    /**
     * unwrapKey (§14.3.12): a key deciphered with another, by AES-KW or an algorithm
     * that decrypts, then imported.
     *
     * @param {string} format           - "raw" or "jwk", as for importKey
     * @param {*} wrappedKey            - a BufferSource
     * @param {CryptoKey} unwrappingKey
     * @param {*} unwrapAlgorithm       - "AES-KW", or decrypt's parameters
     * @param {*} unwrappedKeyAlgorithm - the key's algorithm, as for importKey
     * @param {boolean} extractable
     * @param {string[]} keyUsages
     * @returns {Promise} a CryptoKey
     */
    unwrapKey(format /*:any*/, wrappedKey /*:any*/, unwrappingKey /*:any*/, unwrapAlgorithm /*:any*/, unwrappedKeyAlgorithm /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 7, 'unwrapKey');

            const kind       = enumeration(format, FORMATS, "SubtleCrypto.unwrapKey: parameter 1")
                , source     = bufferSource(wrappedKey, "SubtleCrypto.unwrapKey: parameter 2")
                , unwrapping = cryptoKey(unwrappingKey, "SubtleCrypto.unwrapKey: parameter 3")
                , identifier = algorithmIdentifier(unwrapAlgorithm)
                , unwrapped  = algorithmIdentifier(unwrappedKeyAlgorithm)
                , exporting  = Boolean(extractable)
                , usages     = usageSequence(keyUsages, "SubtleCrypto.unwrapKey: parameter 7")
                , normalized = normalizeEither('unwrapKey', 'decrypt', identifier)
                , importing  = normalize('importKey', unwrapped)
                , bytes      = copyBytes(source);

            return loading([importing.name], () => {
                const slots      = useKey(normalized, unwrapping, 'unwrapKey')
                    , operations = ALGORITHMS[normalized.name]
                    , plain      = operations.unwrapKey !== void null ? operations.unwrapKey(normalized, slots, bytes) : operations.decrypt(normalized, slots, bytes)
                    , data       = kind === 'jwk' ? parseJwk(plain) : plain;

                return finishKey(ALGORITHMS[importing.name].importKey(importing, kind, data, exporting, usages), exporting, usages);
            });
        });
    }
}

// Web IDL's shape: members enumerable on the prototype, and the class string.
const MEMBERS = new Map([[CryptoKey, ['type', 'extractable', 'algorithm', 'usages']], [SubtleCrypto, ['encrypt', 'decrypt', 'sign', 'verify', 'digest', 'generateKey', 'deriveKey', 'deriveBits', 'importKey', 'exportKey', 'wrapKey', 'unwrapKey']]]);

shaping: for(const [type, members] of MEMBERS) {
    Object.defineProperty(type.prototype, Symbol.toStringTag, { value: type.name, writable: false, enumerable: false, configurable: true });

    members: for(const member of members)
        Object.defineProperty(type.prototype, member, { enumerable: true });
} // :shaping

/**
 * The one SubtleCrypto object, for crypto.subtle.
 *
 * @returns {SubtleCrypto}
 */
export function makeSubtle() /*:SubtleCrypto*/ {
    return new SubtleCrypto(MAKING);
}
