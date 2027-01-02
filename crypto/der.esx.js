// der.esx.js
// The ASN.1 structures crypto.subtle's public keys come in, read and written by the
// Distinguished Encoding Rules (ITU-T X.690, §8 and §10): a SubjectPublicKeyInfo
// (RFC 5280 §4.1.1.2), which holds a public key, a PrivateKeyInfo (RFC 5208 §5),
// which holds a private one, and the integers, octet strings, bit strings and object
// identifiers inside them, an elliptic curve's private key (RFC 5915 §3), and RSA's
// public and private keys (RFC 8017 §A.1).
//
// An element is its tag, then its length, then its content. DER allows one encoding
// of each value, so reading refuses any other: a length written longer than it must
// be, an integer with a byte to spare at its front, unused bits that are not zero.
// Reading checks every byte, and anything that does not fit is a DataError, as the
// Web Cryptography API's "parse an ASN.1 structure" says (§9).

import { DOMException } from './exceptions.esx.js';

// The universal tags used here (X.690 §8.1.2, X.680 §8.4).
export const INTEGER    = 0x02;
export const BIT_STRING = 0x03;
export const OCTETS     = 0x04;
export const NULL       = 0x05;
export const OID        = 0x06;
export const SEQUENCE   = 0x30;

// The context-specific tags [0] and [1] of a constructed element (X.690 §8.1.2.2),
// an ECPrivateKey's parameters and public key.
const FIRST  = 0xA0;
const SECOND = 0xA1;

/**
 * Throws the DataError for key data that is not the structure asked for.
 *
 * @param {string} message
 */
function refuse(message /*:string*/) /*:void*/ {
    throw new DOMException("The key data is not valid: " + message + ".", 'DataError');
}

/**
 * One element of DER, from `at` in bytes that end at `end`: its tag, and its content
 * as a copy (X.690 §8.1.3's lengths, in §10.1's shortest form).
 *
 * @param {number[]} bytes
 * @param {number} at
 * @param {number} end
 * @returns {object} { tag, content, next }
 */
function element(bytes /*:number[]*/, at /*:number*/, end /*:number*/) /*:object*/ {
    if(at + 2 > end)
        refuse("an element is cut short");

    const tag = bytes[at];

    // A tag number of 31 or more takes more bytes, which no structure here uses.
    if((tag & 0x1F) === 0x1F)
        refuse("an element has a tag that is not one of these structures'");

    let length = bytes[at + 1]
        , start = at + 2;

    if(length === 0x80)
        refuse("an element's length is indefinite");

    if(length > 0x80) {
        const count = length - 0x80;

        if(count > 3 || start + count > end)
            refuse("an element's length is too long");

        length = 0;

        reading: for(let index = 0; index < count; ++index)
            length = length * 256 + bytes[start + index];

        // The long form only for 128 and more, with no zero byte at its front.
        if(length < 0x80 || bytes[start] === 0)
            refuse("an element's length is not in its shortest form");

        start += count;
    }

    if(start + length > end)
        refuse("an element runs past its end");

    return { tag, content: bytes.slice(start, start + length), next: start + length };
}

/**
 * The one element bytes hold, with nothing after it, of the tag asked for.
 *
 * @param {number[]} bytes
 * @param {number} tag
 * @returns {object} { tag, content }
 */
export function whole(bytes /*:number[]*/, tag /*:number*/) /*:object*/ {
    const read = element(bytes, 0, bytes.length);

    if(read.next !== bytes.length)
        refuse("there are bytes after the structure");

    if(read.tag !== tag)
        refuse("the structure has the wrong type");

    return read;
}

/**
 * The elements a constructed element's content holds, in order: all of it.
 *
 * @param {object} parent - an element
 * @returns {object[]}
 */
export function children(parent /*:object*/) /*:object[]*/ {
    const bytes = parent.content
        , list  = [];

    let at = 0;

    reading: while(at < bytes.length) {
        const read = element(bytes, at, bytes.length);

        list.push(read);
        at = read.next;
    }

    return list;
}

/**
 * Throws unless an element has the tag asked for.
 *
 * @param {object} read - an element
 * @param {number} tag
 * @param {string} what - for the message
 * @returns {object} the element
 */
export function expect(read /*:object*/, tag /*:number*/, what /*:string*/) /*:object*/ {
    if(read === void null || read.tag !== tag)
        refuse(what + " is missing");

    return read;
}

/**
 * An INTEGER's value, which must not be negative, as big-endian bytes without zeros at
 * their front (X.690 §8.3: two's complement, in its fewest bytes).
 *
 * @param {object} read - an element
 * @returns {number[]}
 */
export function integer(read /*:object*/) /*:number[]*/ {
    const bytes = read.content;

    if(bytes.length === 0)
        refuse("an integer is empty");

    if(bytes[0] >= 0x80)
        refuse("an integer is negative");

    // A zero byte at the front only to keep the next one's top bit from the sign.
    if(true
        && bytes.length > 1
        && bytes[0] === 0
        && bytes[1] < 0x80
    )
        refuse("an integer is not in its fewest bytes");

    return bytes[0] === 0 ? bytes.slice(1) : bytes;
}

/**
 * A BIT STRING's bits, as bytes: a string of whole bytes, with no unused bits.
 *
 * @param {object} read - an element
 * @returns {number[]}
 */
export function bitString(read /*:object*/) /*:number[]*/ {
    const bytes = read.content;

    if(bytes.length === 0 || bytes[0] !== 0)
        refuse("a bit string is not whole bytes");

    return bytes.slice(1);
}

/**
 * An OBJECT IDENTIFIER, dotted (X.690 §8.19): each arc in base 128, the high bit set on
 * every byte but its last, the first two arcs in one.
 *
 * @param {object} read - an element
 * @returns {string}
 */
export function objectIdentifier(read /*:object*/) /*:string*/ {
    const bytes = read.content
        , arcs  = [];

    let value = 0;

    if(bytes.length === 0 || bytes[bytes.length - 1] >= 0x80)
        refuse("an object identifier is cut short");

    reading: for(let index = 0; index < bytes.length; ++index) {
        // A first byte of 0x80 would be a zero digit at an arc's front.
        if(value === 0 && bytes[index] === 0x80)
            refuse("an object identifier is not in its fewest bytes");

        value = value * 128 + (bytes[index] & 0x7F);

        if(bytes[index] < 0x80) {
            arcs.push(value);
            value = 0;
        }
    } // :reading

    const first = arcs[0] < 80 ? arcs[0] / 40 | 0 : 2;

    return [first, arcs[0] - first * 40, ...arcs.slice(1)].join('.');
}

/**
 * An element, written: its tag, its length in the shortest form, its content.
 *
 * @param {number} tag
 * @param {number[]} content
 * @returns {number[]}
 */
export function write(tag /*:number*/, content /*:number[]*/) /*:number[]*/ {
    const length = content.length;

    if(length < 0x80)
        return [tag, length, ...content];

    const digits = [];

    splitting: for(let rest = length; rest > 0; rest = rest / 256 | 0)
        digits.unshift(rest & 0xFF);

    return [tag, 0x80 + digits.length, ...digits, ...content];
}

/**
 * A SEQUENCE of elements already written.
 *
 * @param {number[][]} parts
 * @returns {number[]}
 */
export function sequence(...parts /*:number[][]*/) /*:number[]*/ {
    return write(SEQUENCE, [].concat(...parts));
}

/**
 * A non-negative INTEGER, from big-endian bytes, in its fewest bytes.
 *
 * @param {number[]} bytes
 * @returns {number[]}
 */
export function writeInteger(bytes /*:number[]*/) /*:number[]*/ {
    let first = 0;

    zeros: while(first < bytes.length - 1 && bytes[first] === 0)
        ++first;

    const kept = bytes.length === 0 ? [0] : bytes.slice(first);

    return write(INTEGER, kept[0] >= 0x80 ? [0, ...kept] : kept);
}

/**
 * An OBJECT IDENTIFIER, from its dotted form.
 *
 * @param {string} text
 * @returns {number[]}
 */
export function writeObjectIdentifier(text /*:string*/) /*:number[]*/ {
    const arcs  = text.split('.').map(Number)
        , bytes = [];

    arcs: for(const arc of [arcs[0] * 40 + arcs[1], ...arcs.slice(2)]) {
        const digits = [arc & 0x7F];

        base128: for(let rest = Math.floor(arc / 128); rest > 0; rest = Math.floor(rest / 128))
            digits.unshift(rest & 0x7F | 0x80);

        bytes.push(...digits);
    } // :arcs

    return write(OID, bytes);
}

/**
 * An AlgorithmIdentifier (RFC 5280 §4.1.1.2): the algorithm's object identifier, and
 * its parameters' element when it has any.
 *
 * @param {string} algorithm
 * @param {?number[]} parameters
 * @returns {number[]}
 */
function algorithmIdentifier(algorithm /*:string*/, parameters /*:?number[]*/) /*:number[]*/ {
    return parameters === null ? sequence(writeObjectIdentifier(algorithm)) : sequence(writeObjectIdentifier(algorithm), parameters);
}

/**
 * Reads an AlgorithmIdentifier: its object identifier, and the element of its
 * parameters, or null when it has none.
 *
 * @param {object} read - the element
 * @returns {object} { algorithm, parameters }
 */
function readAlgorithm(read /*:object*/) /*:object*/ {
    const parts = children(expect(read, SEQUENCE, "the algorithm"));

    if(parts.length > 2)
        refuse("the algorithm has more than its identifier and parameters");

    return { algorithm: objectIdentifier(expect(parts[0], OID, "the algorithm's identifier")), parameters: parts.length === 2 ? parts[1] : null };
}

/**
 * Parses a SubjectPublicKeyInfo: the algorithm, and the public key's bytes.
 *
 * @param {number[]} bytes
 * @returns {object} { algorithm, parameters, key }
 */
export function readSpki(bytes /*:number[]*/) /*:object*/ {
    const parts = children(whole(bytes, SEQUENCE));

    if(parts.length !== 2)
        refuse("a SubjectPublicKeyInfo holds an algorithm and a key");

    const info = readAlgorithm(parts[0]);

    info.key = bitString(expect(parts[1], BIT_STRING, "the public key"));

    return info;
}

/**
 * Parses a PrivateKeyInfo: version 0, the algorithm and the private key's bytes, with
 * attributes after them or none, which are passed over.
 *
 * @param {number[]} bytes
 * @returns {object} { algorithm, parameters, key }
 */
export function readPkcs8(bytes /*:number[]*/) /*:object*/ {
    const parts = children(whole(bytes, SEQUENCE));

    if(false
        || parts.length < 3
        || parts.length > 4
        || parts.length === 4 && parts[3].tag !== 0xA0 /* [0] attributes */
    )
        refuse("a PrivateKeyInfo holds a version, an algorithm, a key and attributes");

    const version = integer(expect(parts[0], INTEGER, "the version"));

    if(version.length !== 0)
        refuse("a PrivateKeyInfo's version is 0");

    const info = readAlgorithm(parts[1]);

    info.key = expect(parts[2], OCTETS, "the private key").content;

    return info;
}

/**
 * A SubjectPublicKeyInfo, written.
 *
 * @param {string} algorithm     - the object identifier
 * @param {?number[]} parameters - their element, or null
 * @param {number[]} key
 * @returns {number[]}
 */
export function writeSpki(algorithm /*:string*/, parameters /*:?number[]*/, key /*:number[]*/) /*:number[]*/ {
    return sequence(algorithmIdentifier(algorithm, parameters), write(BIT_STRING, [0, ...key]));
}

/**
 * A PrivateKeyInfo of version 0, written.
 *
 * @param {string} algorithm     - the object identifier
 * @param {?number[]} parameters - their element, or null
 * @param {number[]} key
 * @returns {number[]}
 */
export function writePkcs8(algorithm /*:string*/, parameters /*:?number[]*/, key /*:number[]*/) /*:number[]*/ {
    return sequence(writeInteger([0]), algorithmIdentifier(algorithm, parameters), write(OCTETS, key));
}

/**
 * Parses an ECPrivateKey (RFC 5915 §3): version 1, the private key's bytes, then its
 * curve's parameters and its public key, each there or not, in that order.
 *
 * @param {number[]} bytes
 * @returns {object} { key, parameters, publicKey }: the parameters' element and the
 *     public key's bytes, or null for each one absent
 */
export function readEcPrivateKey(bytes /*:number[]*/) /*:object*/ {
    const parts = children(whole(bytes, SEQUENCE));

    if(parts.length < 2)
        refuse("an ECPrivateKey holds a version and a key");

    const version = integer(expect(parts[0], INTEGER, "the version"));

    if(version.length !== 1 || version[0] !== 1)
        refuse("an ECPrivateKey's version is 1");

    const info = { key: expect(parts[1], OCTETS, "the private key").content, parameters: null, publicKey: null };

    let at = 2;

    if(at < parts.length && parts[at].tag === FIRST) {
        const inner = children(parts[at++]);

        if(inner.length !== 1)
            refuse("an ECPrivateKey's parameters are one element");

        info.parameters = inner[0];
    }

    if(at < parts.length && parts[at].tag === SECOND) {
        const inner = children(parts[at++]);

        if(inner.length !== 1)
            refuse("an ECPrivateKey's public key is one element");

        info.publicKey = bitString(expect(inner[0], BIT_STRING, "the public key"));
    }

    if(at !== parts.length)
        refuse("an ECPrivateKey holds a version, a key, parameters and a public key");

    return info;
}

/**
 * An ECPrivateKey of version 1, written, with its parameters and its public key.
 *
 * @param {number[]} key
 * @param {number[]} parameters - their element
 * @param {number[]} publicKey
 * @returns {number[]}
 */
export function writeEcPrivateKey(key /*:number[]*/, parameters /*:number[]*/, publicKey /*:number[]*/) /*:number[]*/ {
    return sequence(writeInteger([1]), write(OCTETS, key), write(FIRST, parameters), write(SECOND, write(BIT_STRING, [0, ...publicKey])));
}

// An RSAPrivateKey's integers after its version (RFC 8017 §A.1.2), in order.
const RSA_PRIVATE_MEMBERS = ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'];

/**
 * Parses an RSAPublicKey (RFC 8017 §A.1.1): the modulus and the public exponent.
 *
 * @param {number[]} bytes
 * @returns {object} { n, e }, each as big-endian bytes
 */
export function readRsaPublicKey(bytes /*:number[]*/) /*:object*/ {
    const parts = children(whole(bytes, SEQUENCE));

    if(parts.length !== 2)
        refuse("an RSAPublicKey holds a modulus and an exponent");

    return { n: integer(expect(parts[0], INTEGER, "the modulus")), e: integer(expect(parts[1], INTEGER, "the exponent")) };
}

/**
 * Parses an RSAPrivateKey of two primes (RFC 8017 §A.1.2, version 0): a key of more,
 * version 1 with otherPrimeInfos, is refused.
 *
 * @param {number[]} bytes
 * @returns {object} { n, e, d, p, q, dp, dq, qi }, each as big-endian bytes
 */
export function readRsaPrivateKey(bytes /*:number[]*/) /*:object*/ {
    const parts = children(whole(bytes, SEQUENCE));

    if(parts.length === 0 || integer(expect(parts[0], INTEGER, "the version")).length !== 0)
        refuse("an RSAPrivateKey of two primes has version 0");

    if(parts.length !== 1 + RSA_PRIVATE_MEMBERS.length)
        refuse("an RSAPrivateKey holds its version and eight integers");

    const key = {};

    members: for(let index = 0; index < RSA_PRIVATE_MEMBERS.length; ++index)
        key[RSA_PRIVATE_MEMBERS[index]] = integer(expect(parts[index + 1], INTEGER, "the key's " + RSA_PRIVATE_MEMBERS[index]));

    return key;
}

/**
 * An RSAPublicKey, written.
 *
 * @param {object} key - { n, e }, each as big-endian bytes
 * @returns {number[]}
 */
export function writeRsaPublicKey(key /*:object*/) /*:number[]*/ {
    return sequence(writeInteger(key.n), writeInteger(key.e));
}

/**
 * An RSAPrivateKey of version 0, written.
 *
 * @param {object} key - { n, e, d, p, q, dp, dq, qi }, each as big-endian bytes
 * @returns {number[]}
 */
export function writeRsaPrivateKey(key /*:object*/) /*:number[]*/ {
    return sequence(writeInteger([0]), ...RSA_PRIVATE_MEMBERS.map((member) => writeInteger(key[member])));
}
