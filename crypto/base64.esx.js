// base64.esx.js
// btoa() and atob(), the Base64 utility methods of the WHATWG HTML Living Standard
// (https://html.spec.whatwg.org/multipage/webappapis.html#atob, §8.3, Last Updated
// 21 December 2026), for Windows Script Host. Both work on "binary strings": each
// character stands for one byte, U+0000 to U+00FF. They encode by RFC 4648's base64
// (§4) and decode by the Infra Standard's forgiving-base64 decode
// (https://infra.spec.whatwg.org/#forgiving-base64, §7), which takes the padding as
// optional and skips ASCII whitespace. Importing this module installs each on the
// global object when the host has none.
//
// Past the arguments, which domString turns into strings, the code works only on
// strings and numbers, so baseline's assists can go: compiled, atob runs about seven
// times faster without them.
"ban assists";

import { DOMException, domString } from './exceptions.esx.js';

// RFC 4648's Table 1, the base64 alphabet: the character for each 6-bit value.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// SPACE marks ASCII whitespace (Infra §4.6) in VALUES: tab, line feed, form feed,
// carriage return and space.
const SPACE = -2;

// The value of each alphabet character, by its character code up to U+00FF; SPACE for
// whitespace, and -1 for any other.
const VALUES = [];

table: for(let code = 0; code <= 0xFF; ++code)
    VALUES[code] = ALPHABET.indexOf(String.fromCharCode(code));

spaces: for(const code of [0x09, 0x0A, 0x0C, 0x0D, 0x20])
    VALUES[code] = SPACE;

// EQUALS is "=", base64's padding.
const EQUALS = 0x3D;

// How many characters String.fromCharCode makes at a time, to keep its argument
// list short.
const CHUNK = 4096;

/**
 * A binary string from bytes.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
function bytesText(bytes /*:number[]*/) /*:string*/ {
    const parts = [];

    chunking: for(let start = 0; start < bytes.length; start += CHUNK)
        parts.push(String.fromCharCode.apply(null, bytes.slice(start, start + CHUNK)));

    return parts.join('');
}

/**
 * btoa (§8.3): encodes a binary string as base64. A character past U+00FF is an
 * "InvalidCharacterError" DOMException.
 *
 * @param {*} data
 * @returns {string}
 */
export function btoa(data /*:any*/) /*:string*/ {
    if(arguments.length < 1)
        throw new TypeError("btoa: 1 argument required, but only 0 present.");

    const text  = domString(data)
        , out   = []
        , whole = text.length - text.length % 3;

    checking: for(let index = 0; index < text.length; ++index)
        if(text.charCodeAt(index) > 0xFF)
            throw new DOMException("btoa: the string to be encoded contains characters outside of the Latin1 range.", 'InvalidCharacterError');

    // RFC 4648 §4: each 3 bytes become 4 characters, and the last 1 or 2 bytes
    // become 2 or 3, padded with "=" to 4.
    encoding: for(let index = 0; index < whole; index += 3) {
        const bits = text.charCodeAt(index) << 16 | text.charCodeAt(index + 1) << 8 | text.charCodeAt(index + 2);

        out.push(ALPHABET.charAt(bits >> 18 & 63) + ALPHABET.charAt(bits >> 12 & 63) + ALPHABET.charAt(bits >> 6 & 63) + ALPHABET.charAt(bits & 63));
    } // :encoding

    if(text.length - whole === 1) {
        const bits = text.charCodeAt(whole) << 16;

        out.push(ALPHABET.charAt(bits >> 18 & 63) + ALPHABET.charAt(bits >> 12 & 63) + '==');
    } else if(text.length - whole === 2) {
        const bits = text.charCodeAt(whole) << 16 | text.charCodeAt(whole + 1) << 8;

        out.push(ALPHABET.charAt(bits >> 18 & 63) + ALPHABET.charAt(bits >> 12 & 63) + ALPHABET.charAt(bits >> 6 & 63) + '=');
    }

    return out.join('');
}

/**
 * atob (§8.3): decodes base64 into a binary string, by forgiving-base64 decode. Text
 * that is not base64 is an "InvalidCharacterError" DOMException.
 *
 * @param {*} data
 * @returns {string}
 */
export function atob(data /*:any*/) /*:string*/ {
    if(arguments.length < 1)
        throw new TypeError("atob: 1 argument required, but only 0 present.");

    const text  = domString(data)
        , codes = []
        , bytes = [];

    // Step 1: remove all ASCII whitespace.
    reading: for(let index = 0; index < text.length; ++index) {
        const code = text.charCodeAt(index);

        if(code > 0xFF || VALUES[code] !== SPACE)
            codes.push(code);
    } // :reading

    // Step 2: when the length divides by 4, one or two "=" at the end are padding.
    let length = codes.length;

    if(length % 4 === 0 && codes[length - 1] === EQUALS) {
        --length;

        if(codes[length - 1] === EQUALS)
            --length;
    }

    // Steps 3 and 4: a length that leaves 1 over, or a character outside the
    // alphabet (a "=" that was not padding among them), is not base64.
    if(length % 4 === 1)
        throw new DOMException("atob: the string to be decoded is not correctly encoded.", 'InvalidCharacterError');

    // Steps 5 to 9: each character gives 6 bits, and each 24 bits 3 bytes. 12 or 18
    // bits left at the end give 1 or 2 bytes; the 4 or 2 bits after them are dropped.
    let buffer = 0
        , count  = 0;

    decoding: for(let index = 0; index < length; ++index) {
        const code  = codes[index]
            , value = code <= 0xFF ? VALUES[code] : -1;

        if(value < 0)
            throw new DOMException("atob: the string to be decoded is not correctly encoded.", 'InvalidCharacterError');

        buffer = buffer << 6 | value;

        if(++count === 4) {
            bytes.push(buffer >> 16 & 0xFF, buffer >> 8 & 0xFF, buffer & 0xFF);
            buffer = 0;
            count  = 0;
        }
    } // :decoding

    if(count === 2)
        bytes.push(buffer >> 4 & 0xFF);
    else if(count === 3)
        bytes.push(buffer >> 10 & 0xFF, buffer >> 2 & 0xFF);

    return bytesText(bytes);
}

// Installed where the host has none of its own.
const INSTALLED = { atob, btoa };

install: for(const name of Object.keys(INSTALLED))
    if(typeof globalThis[name] !== 'function')
        Object.defineProperty(globalThis, name, { value: INSTALLED[name], writable: true, enumerable: false, configurable: true });
