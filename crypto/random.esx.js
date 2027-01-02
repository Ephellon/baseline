// random.esx.js
// The random bytes crypto.getRandomValues, crypto.randomUUID and crypto.subtle's
// generateKey hand out, for Windows Script Host.
//
// By default they come from Windows: each Scriptlet.TypeLib object made makes a new
// version 4 GUID (RFC 4122 §4.4), whose 122 bits other than its version and variant
// are random. Each GUID gives 15 whole bytes, from 30 of its hex digits, and digits
// not handed out yet wait in a pool for the next call. That is about 0.5 ms for each
// 15 bytes, most of it making the object. Microsoft describes these GUIDs as unique,
// not as a cryptographic generator's output, which the Web Cryptography API asks for;
// they were chosen for their speed (docs/CRYPTO.md has the sources measured).
//
// Once a file of the run carries "use crypto" (or "use spec"), they come from NIST's
// HMAC_DRBG instead (Drbg below), seeded with the 48 bytes baseline drew from .NET's
// cryptographic generator when it read the flag (baseline.secureSeed). Bytes handed
// out before then came from the GUIDs, and the GUIDs give none after.

import { hmacKey, hmac } from './hashing.esx.js';
import { DOMException } from './exceptions.esx.js';

// The two upper-case hex digits of each byte value, as the GUIDs give theirs: made with
// the first generator, since a run without "use crypto" never needs them.
let hexDigits = null;

// The most bytes one request to HMAC_DRBG may ask for: 2^19 bits (SP 800-90A Rev. 1,
// §10.1, Table 2), which is also getRandomValues' limit.
const REQUEST_LIMIT = 65536;

// The random hex digits made and not yet handed out, two for each byte.
let pool = '';

// The run's HMAC_DRBG, made from baseline's seed at the first request after a file
// carried "use crypto"; null until then.
let generator = null;

/**
 * HMAC_DRBG with HMAC-SHA-256 (NIST SP 800-90A Rev. 1, §10.1.2), at a security
 * strength of 256 bits, with no personalization string and no additional input. It
 * is never reseeded: a run makes far fewer than the 2^48 requests after which the
 * standard asks for a new seed.
 */
export class Drbg {
    #key;
    #value;

    /**
     * Instantiates the generator (§10.1.2.3): Key is 32 zero bytes, V 32 bytes of 1,
     * and the seed updates both.
     *
     * @param {number[]} seed - the entropy input, then the nonce
     */
    constructor(seed /*:number[]*/) {
        hexDigits ??= Array.from({ length: 256 }, (_, byte) => (byte < 16 ? '0' : '') + byte.toString(16).toUpperCase());

        this.#key   = new Array(32).fill(0);
        this.#value = new Array(32).fill(1);
        this.#update(seed);
    }

    /**
     * HMAC_DRBG_Update (§10.1.2.2): a new Key and V from the provided data, with a
     * second round only when there is some.
     *
     * @param {number[]} provided
     */
    #update(provided /*:number[]*/) /*:void*/ {
        let state = hmacKey('SHA-256', this.#key);

        this.#key   = hmac(state, this.#value.concat([0], provided));
        state       = hmacKey('SHA-256', this.#key);
        this.#value = hmac(state, this.#value);

        if(provided.length === 0)
            return;

        this.#key   = hmac(state, this.#value.concat([1], provided));
        state       = hmacKey('SHA-256', this.#key);
        this.#value = hmac(state, this.#value);
    }

    /**
     * HMAC_DRBG's generate function (§10.1.2.5): count random bytes, as two upper-case
     * hex digits each. Each block is V after one more HMAC, and Key and V are updated
     * after the request.
     *
     * @param {number} count - at most 65,536
     * @returns {string}
     */
    generateHex(count /*:number*/) /*:string*/ {
        const state = hmacKey('SHA-256', this.#key)
            , parts = [];

        if(count > REQUEST_LIMIT)
            throw new RangeError("HMAC_DRBG gives at most " + REQUEST_LIMIT + " bytes a request");

        blocks: for(let made = 0; made < count; made += 32) {
            const value = this.#value = hmac(state, this.#value);

            digits: for(let index = 0; index < 32; ++index)
                parts.push(hexDigits[value[index]]);
        } // :blocks

        this.#update([]);

        return parts.join('').slice(0, count * 2);
    }
}

/**
 * Random bytes, as two upper-case hex digits each: from the run's HMAC_DRBG once a
 * file has carried "use crypto", in requests of at most 65,536 bytes, and from
 * Windows' GUIDs until then (see the top of this file). A GUID reads
 * {XXXXXXXX-XXXX-4XXX-VXXX-XXXXXXXXXXXX}: its random digits are all but the braces,
 * the dashes, the version digit 4, and V, whose top two bits are the variant's.
 *
 * @param {number} count - how many bytes
 * @returns {string}
 */
export function randomHex(count /*:number*/) /*:string*/ {
    if(generator === null) {
        const seed = globalThis.baseline.secureSeed();

        // Something else took the seed: refused, rather than GUID bytes.
        if(seed === null)
            throw new DOMException("The secure generator's seed was taken before the crypto folder could use it.", 'OperationError');

        if(seed !== void null)
            generator = new Drbg(seed);
    }

    if(generator !== null) {
        const parts = [];

        requests: for(let left = count; left > 0; left -= REQUEST_LIMIT)
            parts.push(generator.generateHex(Math.min(left, REQUEST_LIMIT)));

        return parts.join('');
    }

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
