// crypto.esx.js
// The Crypto interface of the W3C Web Cryptography API Level 2 (Editor's Draft,
// 21 December 2026, https://w3c.github.io/webcrypto/, §10): getRandomValues() and
// randomUUID(), for Windows Script Host, with the Base64 utility methods (base64.esx.js)
// and the exceptions they throw (exceptions.esx.js). Importing this module installs
// crypto, Crypto, atob, btoa, DOMException and QuotaExceededError on the global object
// where the host has none of its own.
//
// crypto.subtle, the SubtleCrypto interface, is not here yet (docs/CRYPTO.md says what
// would come next). A script on this computer is taken for a secure context, so
// randomUUID is there.
//
// The random bytes come from Windows: each Scriptlet.TypeLib object made makes a new
// version 4 GUID (RFC 4122 §4.4), whose 122 bits other than its version and variant
// are random. Each GUID gives 15 whole bytes, from 30 of its hex digits, and digits
// not handed out yet wait in a pool for the next call. That is about 0.6 ms for each
// 15 bytes, most of it making the object. Microsoft describes these GUIDs as unique,
// not as a cryptographic generator's output, which the standard asks for; they were
// chosen for their speed (docs/CRYPTO.md has the sources measured).

import './base64.esx.js';
import { DOMException, QuotaExceededError } from './exceptions.esx.js';

// The typed arrays getRandomValues fills (§10.1.1 step 1).
const INTEGER_ARRAYS = ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'BigInt64Array', 'BigUint64Array'];

// The most bytes one call fills (§10.1.1 step 3).
const QUOTA = 65536;

// %TypedArray%.prototype[@@toStringTag]'s getter: a typed array's type name, or
// undefined for anything else.
const TYPED_ARRAY_NAME = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Int8Array.prototype), Symbol.toStringTag).get;

// The random hex digits made and not yet handed out, two for each byte.
let pool = '';

// Makes the one crypto object; anything else is an illegal constructor.
const MAKING = Symbol('making the crypto object');

// The Crypto objects made, for Web IDL's brand check.
const CRYPTOS = new WeakSet();

/**
 * Random bytes, as two upper-case hex digits each, from Windows' GUIDs (see the top
 * of this file). A GUID reads {XXXXXXXX-XXXX-4XXX-VXXX-XXXXXXXXXXXX}: its random
 * digits are all but the braces, the dashes, the version digit 4, and V, whose top
 * two bits are the variant's.
 *
 * @param {number} count - how many bytes
 * @returns {string}
 */
function randomHex(count /*:number*/) /*:string*/ {
    const wanted = count * 2;

    if(pool.length < wanted) {
        const parts = [pool];

        let made = pool.length;

        filling: while(made < wanted) {
            const guid = new ActiveXObject("Scriptlet.TypeLib").Guid;

            parts.push(guid.slice(1, 9), guid.slice(10, 14), guid.slice(16, 19), guid.slice(21, 24), guid.slice(25, 37));
            made += 30;
        } // :filling

        pool = parts.join('');
    }

    const digits = pool.slice(0, wanted);

    pool = pool.slice(wanted);

    return digits;
}

/**
 * Crypto (§10): the global crypto object's interface.
 */
export class Crypto {
    constructor(making /*:any*/ = void null) {
        if(making !== MAKING)
            throw new TypeError("Illegal constructor");

        CRYPTOS.add(this);
    }

    /**
     * Fills an integer typed array with random values (§10.1.1), and returns it.
     *
     * @param {*} array - an Int8Array, Uint8Array, Uint8ClampedArray, Int16Array,
     *     Uint16Array, Int32Array, Uint32Array, BigInt64Array or BigUint64Array of at
     *     most 65536 bytes
     * @returns {*} the array
     */
    getRandomValues(array /*:any*/) /*:any*/ {
        if(!CRYPTOS.has(this))
            throw new TypeError("Crypto.getRandomValues: Illegal invocation");

        if(arguments.length < 1)
            throw new TypeError("Crypto.getRandomValues: 1 argument required, but only 0 present.");

        // Web IDL's ArrayBufferView conversion, before the steps: a typed array or a
        // DataView, over a buffer that is neither shared nor resizable.
        if(!ArrayBuffer.isView(array))
            throw new TypeError("Crypto.getRandomValues: parameter 1 is not of type 'ArrayBufferView'.");

        if(!(array.buffer instanceof ArrayBuffer) || array.buffer.resizable === true)
            throw new TypeError("Crypto.getRandomValues: parameter 1 is a view on a shared or resizable buffer.");

        // Step 1.
        if(!INTEGER_ARRAYS.includes(TYPED_ARRAY_NAME.call(array)))
            throw new DOMException("Crypto.getRandomValues: the array is not an integer typed array.", 'TypeMismatchError');

        // Steps 2 and 3.
        const byteLength = array.byteLength;

        if(byteLength > QUOTA)
            throw new QuotaExceededError("Crypto.getRandomValues: the array's " + byteLength + " bytes are more than the " + QUOTA + " allowed.", { quota: QUOTA, requested: byteLength });

        // Steps 4 to 7.
        new Uint8Array(array.buffer, array.byteOffset, byteLength).setFromHex(randomHex(byteLength));

        return array;
    }

    /**
     * A new random version 4 UUID (§10.1.2), as RFC 4122 §3 writes one:
     * "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx", where y is 8, 9, a or b.
     *
     * @returns {string}
     */
    randomUUID() /*:string*/ {
        if(!CRYPTOS.has(this))
            throw new TypeError("Crypto.randomUUID: Illegal invocation");

        // Step 5 writes lower-case hex digits.
        const digits = randomHex(16).toLowerCase();

        // Steps 3 and 4: the version, 0100, is the 7th byte's top four bits; the
        // variant, 10, is the 9th byte's top two.
        const variant = '89ab'.charAt(parseInt(digits.charAt(16), 16) & 3);

        return digits.slice(0, 8) + '-' + digits.slice(8, 12) + '-4' + digits.slice(13, 16) + '-' + variant + digits.slice(17, 20) + '-' + digits.slice(20, 32);
    }
}

Object.defineProperty(Crypto.prototype, Symbol.toStringTag, { value: 'Crypto', writable: false, enumerable: false, configurable: true });

defining: for(const name of ['getRandomValues', 'randomUUID'])
    Object.defineProperty(Crypto.prototype, name, { enumerable: true });

// Installed where the host has none of its own.
if(typeof globalThis.Crypto !== 'function')
    Object.defineProperty(globalThis, 'Crypto', { value: Crypto, writable: true, enumerable: false, configurable: true });

if(globalThis.crypto === void null || globalThis.crypto === null)
    Object.defineProperty(globalThis, 'crypto', { value: new Crypto(MAKING), writable: true, enumerable: false, configurable: true });
