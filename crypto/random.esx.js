// random.esx.js
// The random bytes crypto.getRandomValues, crypto.randomUUID and crypto.subtle's
// generateKey hand out, for Windows Script Host.
//
// They come from Windows: each Scriptlet.TypeLib object made makes a new version 4
// GUID (RFC 4122 §4.4), whose 122 bits other than its version and variant are random.
// Each GUID gives 15 whole bytes, from 30 of its hex digits, and digits not handed out
// yet wait in a pool for the next call. That is about 0.5 ms for each 15 bytes, most
// of it making the object. Microsoft describes these GUIDs as unique, not as a
// cryptographic generator's output, which the Web Cryptography API asks for; they were
// chosen for their speed (docs/CRYPTO.md has the sources measured).

// The random hex digits made and not yet handed out, two for each byte.
let pool = '';

/**
 * Random bytes, as two upper-case hex digits each, from Windows' GUIDs (see the top
 * of this file). A GUID reads {XXXXXXXX-XXXX-4XXX-VXXX-XXXXXXXXXXXX}: its random
 * digits are all but the braces, the dashes, the version digit 4, and V, whose top
 * two bits are the variant's.
 *
 * @param {number} count - how many bytes
 * @returns {string}
 */
export function randomHex(count /*:number*/) /*:string*/ {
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
