// subtle.esx.js
// The SubtleCrypto and CryptoKey interfaces of the W3C Web Cryptography API Level 2
// (Editor's Draft, 21 December 2026, https://w3c.github.io/webcrypto/, §13 and §14),
// for Windows Script Host, with the algorithms SHA (§32), HMAC (§31), HKDF (§33) and
// PBKDF2 (§34). hashing.esx.js does their arithmetic.
//
// Every method returns a promise. Its arguments are converted and its algorithm
// normalized (§18.4.4) at once, and an error there rejects the promise; the rest
// runs in a task of its own, as the standard's "in parallel" steps would, and settles
// the promise there. No algorithm here encrypts or wraps keys yet, so encrypt,
// decrypt, wrapKey and unwrapKey reject with a NotSupportedError.

import { DOMException } from './exceptions.esx.js';
import { HASHES, digest, hmacKey, hmac, pbkdf2, hkdf } from './hashing.esx.js';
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

// supportedAlgorithms (§18.4.2): for each operation, its algorithms by name, with the
// dictionary each one's parameters convert to.
const SUPPORTED = {
    'digest':           { 'SHA-1': ALGORITHM, 'SHA-256': ALGORITHM, 'SHA-384': ALGORITHM, 'SHA-512': ALGORITHM }
    , 'sign':           { 'HMAC': ALGORITHM }
    , 'verify':         { 'HMAC': ALGORITHM }
    , 'generateKey':    { 'HMAC': HMAC_KEY_GEN_PARAMS }
    , 'importKey':      { 'HMAC': HMAC_IMPORT_PARAMS, 'HKDF': ALGORITHM, 'PBKDF2': ALGORITHM }
    , 'exportKey':      { 'HMAC': ALGORITHM }
    , 'deriveBits':     { 'HKDF': HKDF_PARAMS, 'PBKDF2': PBKDF2_PARAMS }
    , 'get key length': { 'HMAC': HMAC_IMPORT_PARAMS, 'HKDF': ALGORITHM, 'PBKDF2': ALGORITHM }
    , 'encrypt':        {}
    , 'decrypt':        {}
    , 'wrapKey':        {}
    , 'unwrapKey':      {}
};

// The usages each kind of key takes (§31.6.4, §33.4.2, §34.4.2).
const KEY_USAGES = { 'HMAC': ['sign', 'verify'], 'HKDF': ['deriveKey', 'deriveBits'], 'PBKDF2': ['deriveKey', 'deriveBits'] };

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
        else if(type === 'buffer')
            normalized[member] = bufferSource(value, name + "'s " + member);
        else
            normalized[member] = enforceRange(value, 0xFFFFFFFF, name + "'s " + member);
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
 * A promise for what an operation's steps give: argument conversion and the steps
 * before "in parallel" run now, and throwing rejects it (Web IDL turns an operation's
 * exceptions into a rejected promise); `later`, what they return, runs in a task of
 * its own and settles it.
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
 * JWA §6.4's "k", a symmetric key's octets in base64url: decoded, or a DataError.
 *
 * @param {*} text
 * @returns {number[]}
 */
function jwkOctets(text /*:any*/) /*:number[]*/ {
    if(typeof text !== 'string')
        throw new DOMException("The JWK has no \"k\".", 'DataError');

    try {
        return copyBytes(Uint8Array.fromBase64(text, { alphabet: 'base64url' }));
    } catch(error) {
        throw new DOMException("The JWK's \"k\" is not base64url.", 'DataError');
    }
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
};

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
     * encrypt (§14.3.1): no algorithm here encrypts, so a NotSupportedError.
     *
     * @returns {Promise}
     */
    encrypt(algorithm /*:any*/, key /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'encrypt');
            const identifier = algorithmIdentifier(algorithm);

            cryptoKey(key, "SubtleCrypto.encrypt: parameter 2");
            bufferSource(data, "SubtleCrypto.encrypt: parameter 3");
            normalize('encrypt', identifier);

            return () => null;
        });
    }

    /**
     * decrypt (§14.3.2): no algorithm here decrypts, so a NotSupportedError.
     *
     * @returns {Promise}
     */
    decrypt(algorithm /*:any*/, key /*:any*/, data /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'decrypt');
            const identifier = algorithmIdentifier(algorithm);

            cryptoKey(key, "SubtleCrypto.decrypt: parameter 2");
            bufferSource(data, "SubtleCrypto.decrypt: parameter 3");
            normalize('decrypt', identifier);

            return () => null;
        });
    }

    /**
     * sign (§14.3.3): a signature, or a MAC, of data.
     *
     * @param {*} algorithm - "HMAC"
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
     * @param {*} algorithm - "HMAC"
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
     * generateKey (§14.3.6): a new random key.
     *
     * @param {*} algorithm - { name: "HMAC", hash, length }
     * @param {boolean} extractable
     * @param {string[]} keyUsages
     * @returns {Promise} a CryptoKey
     */
    generateKey(algorithm /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 3, 'generateKey');

            const identifier = algorithmIdentifier(algorithm)
                , exporting  = Boolean(extractable)
                , usages     = usageSequence(keyUsages, "SubtleCrypto.generateKey: parameter 3")
                , normalized = normalize('generateKey', identifier);

            return () => {
                const key   = ALGORITHMS[normalized.name].generateKey(normalized, exporting, usages)
                    , slots = KEYS.get(key);

                if((slots.type === 'secret' || slots.type === 'private') && usages.length === 0)
                    throw new DOMException("A " + slots.type + " key needs at least one usage.", 'SyntaxError');

                return key;
            };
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
     * @param {*} algorithm    - { name: "HKDF" or "PBKDF2", … }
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
     * @param {string} format - "raw" or "jwk"
     * @param {*} keyData     - a BufferSource, or a JsonWebKey for "jwk"
     * @param {*} algorithm   - "HKDF", "PBKDF2", or { name: "HMAC", hash, length }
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

            return () => finishKey(ALGORITHMS[normalized.name].importKey(normalized, kind, data, exporting, usages), exporting, usages);
        });
    }

    /**
     * exportKey (§14.3.10): a key's material, when it is extractable.
     *
     * @param {string} format - "raw" or "jwk"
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
     * wrapKey (§14.3.11): no algorithm here wraps keys, so a NotSupportedError.
     *
     * @returns {Promise}
     */
    wrapKey(format /*:any*/, key /*:any*/, wrappingKey /*:any*/, wrapAlgorithm /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 4, 'wrapKey');
            enumeration(format, FORMATS, "SubtleCrypto.wrapKey: parameter 1");
            cryptoKey(key, "SubtleCrypto.wrapKey: parameter 2");
            cryptoKey(wrappingKey, "SubtleCrypto.wrapKey: parameter 3");

            // The algorithm may wrap, or else encrypt.
            const identifier = algorithmIdentifier(wrapAlgorithm);

            try {
                normalize('wrapKey', identifier);
            } catch(error) {
                normalize('encrypt', identifier);
            }

            return () => null;
        });
    }

    /**
     * unwrapKey (§14.3.12): no algorithm here unwraps keys, so a NotSupportedError.
     *
     * @returns {Promise}
     */
    unwrapKey(format /*:any*/, wrappedKey /*:any*/, unwrappingKey /*:any*/, unwrapAlgorithm /*:any*/, unwrappedKeyAlgorithm /*:any*/, extractable /*:any*/, keyUsages /*:any*/) /*:Promise*/ {
        const count = arguments.length;

        return operation(() => {
            checkCall(this, count, 7, 'unwrapKey');
            enumeration(format, FORMATS, "SubtleCrypto.unwrapKey: parameter 1");
            bufferSource(wrappedKey, "SubtleCrypto.unwrapKey: parameter 2");
            cryptoKey(unwrappingKey, "SubtleCrypto.unwrapKey: parameter 3");

            const identifier = algorithmIdentifier(unwrapAlgorithm)
                , unwrapped  = algorithmIdentifier(unwrappedKeyAlgorithm);

            usageSequence(keyUsages, "SubtleCrypto.unwrapKey: parameter 7");

            // The algorithm may unwrap, or else decrypt.
            try {
                normalize('unwrapKey', identifier);
            } catch(error) {
                normalize('decrypt', identifier);
            }

            normalize('importKey', unwrapped);

            return () => null;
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
