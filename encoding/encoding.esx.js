// encoding.esx.js
// TextEncoder and TextDecoder, the API of the WHATWG Encoding Standard
// (https://encoding.spec.whatwg.org/, §7, Last Updated 21 December 2026), for Windows
// Script Host. TextEncoder writes UTF-8, its only encoding. TextDecoder reads UTF-8
// (§8.1), UTF-16LE and UTF-16BE (§14.2 to §14.4), windows-1252 (§9), which the labels
// "latin1", "ascii" and "iso-8859-1" name too, and x-user-defined (§14.5). The
// standard's other encodings are a RangeError here, as a label that names none is.
// Importing this module installs both on the global object when the host has none.
//
// The decoders and the encoder work on numbers only, so baseline's assists can go;
// the members of an options object are read through Reflect.get, which still runs a
// Proxy's traps.
"ban assists";

// The labels of each encoding here (§4.2), and its name.
const LABELS = {
    'UTF-8':            ['unicode-1-1-utf-8', 'unicode11utf8', 'unicode20utf8', 'utf-8', 'utf8', 'x-unicode20utf8']
    , 'UTF-16BE':       ['unicodefffe', 'utf-16be']
    , 'UTF-16LE':       ['csunicode', 'iso-10646-ucs-2', 'ucs-2', 'unicode', 'unicodefeff', 'utf-16', 'utf-16le']
    , 'windows-1252':   ['ansi_x3.4-1968', 'ascii', 'cp1252', 'cp819', 'csisolatin1', 'ibm819', 'iso-8859-1', 'iso-ir-100', 'iso8859-1', 'iso88591', 'iso_8859-1', 'iso_8859-1:1987', 'l1', 'latin1', 'us-ascii', 'windows-1252', 'x-cp1252']
    , 'x-user-defined': ['x-user-defined']
};

// Each label, by the name of its encoding.
const ENCODINGS = new Map();

labels: for(const name of Object.keys(LABELS))
    names: for(const label of LABELS[name])
        ENCODINGS.set(label, name);

// What index-windows-1252.txt gives bytes 0x80 to 0x9F; the bytes from 0xA0 on are
// their own code points.
const WINDOWS_1252 = [
    0x20AC, 0x0081, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0x008D, 0x017D, 0x008F
    , 0x0090, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x009D, 0x017E, 0x0178
];

// REPLACEMENT is U+FFFD, what an error gives in "replacement" mode; BOM is U+FEFF.
const REPLACEMENT = 0xFFFD;
const BOM         = 0xFEFF;

// Each hex digit's value, by its character code, for reading bytes out of toHex.
const NIBBLES = [];

nibbles: for(let digit = 0; digit < 16; ++digit)
    NIBBLES['0123456789abcdef'.charCodeAt(digit)] = digit;

// How many characters String.fromCharCode makes at a time, to keep its argument
// list short.
const CHUNK = 4096;

// The internal slots of each TextDecoder (§7.1, §7.2), and the TextEncoders made.
const DECODERS = new WeakMap();
const ENCODERS = new WeakSet();

// %TypedArray%.prototype[@@toStringTag]'s getter: a typed array's type name, or
// undefined for anything else.
const TYPED_ARRAY_NAME = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Int8Array.prototype), Symbol.toStringTag).get;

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
 * A member of a Web IDL dictionary argument, as a boolean: false when the
 * dictionary is undefined or null, a TypeError when it is not an object.
 *
 * @param {*} dictionary
 * @param {string} member
 * @param {string} where - the method, for the message
 * @returns {boolean}
 */
function booleanMember(dictionary /*:any*/, member /*:string*/, where /*:string*/) /*:boolean*/ {
    if(dictionary === void null || dictionary === null)
        return false;

    if(typeof dictionary !== 'object' && typeof dictionary !== 'function')
        throw new TypeError(where + ": the options are not an object.");

    return Boolean(Reflect.get(dictionary, member));
}

/**
 * The bytes a BufferSource holds, copied (Web IDL's "get a copy of the bytes held
 * by the buffer source"). They are read out through toHex, about twice as fast as
 * reading the elements one at a time.
 *
 * @param {*} source     - an ArrayBuffer, a SharedArrayBuffer, a typed array or a DataView
 * @param {string} where - the method, for the message
 * @returns {number[]}
 */
function bufferBytes(source /*:any*/, where /*:string*/) /*:number[]*/ {
    let view = null;

    if(ArrayBuffer.isView(source))
        view = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    else if(source instanceof ArrayBuffer || typeof SharedArrayBuffer === 'function' && source instanceof SharedArrayBuffer)
        view = new Uint8Array(source);
    else
        throw new TypeError(where + ": the input is not an ArrayBuffer or an ArrayBufferView.");

    const hex   = view.toHex()
        , bytes = new Array(hex.length / 2);

    reading: for(let index = 0, digit = 0; index < bytes.length; ++index, digit += 2)
        bytes[index] = NIBBLES[hex.charCodeAt(digit)] << 4 | NIBBLES[hex.charCodeAt(digit + 1)];

    return bytes;
}

/**
 * A string from UTF-16 code units, from `start` on.
 *
 * @param {number[]} units
 * @param {number} start
 * @returns {string}
 */
function unitsText(units /*:number[]*/, start /*:number*/) /*:string*/ {
    const parts = [];

    chunking: for(let index = start; index < units.length; index += CHUNK)
        parts.push(String.fromCharCode.apply(null, units.slice(index, index + CHUNK)));

    return parts.join('');
}

/**
 * The UTF-8 encoder (§8.1.2) over a string, after Web IDL's USVString conversion,
 * which makes each lone surrogate U+FFFD. With `room`, it stops before the first
 * character whose bytes would not fit (encodeInto, §7.4).
 *
 * @param {string} text
 * @param {number} room - the most bytes to write
 * @returns {{ bytes: number[], read: number }} the bytes, and the code units of `text` they encode
 */
function encodeUtf8(text /*:string*/, room /*:number*/) /*:object*/ {
    const bytes = [];

    let read = 0;

    encoding: while(read < text.length) {
        let code  = text.charCodeAt(read)
            , units = 1;

        if(true
            && code >= 0xD800
            && code <= 0xDBFF /* lead surrogates */
            && read + 1 < text.length
        ) {
            const next = text.charCodeAt(read + 1);

            if(next >= 0xDC00 && next <= 0xDFFF /* trail surrogates */) {
                code  = 0x10000 + (code - 0xD800 << 10) + (next - 0xDC00);
                units = 2;
            }
        }

        if(code >= 0xD800 && code <= 0xDFFF /* lone surrogates */)
            code = REPLACEMENT;

        const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;

        if(bytes.length + size > room)
            break encoding;

        if(size === 1)
            bytes.push(code);
        else if(size === 2)
            bytes.push(0xC0 | code >> 6, 0x80 | code & 0x3F);
        else if(size === 3)
            bytes.push(0xE0 | code >> 12, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);
        else
            bytes.push(0xF0 | code >> 18, 0x80 | code >> 12 & 0x3F, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);

        read += units;
    } // :encoding

    return { bytes, read };
}

/**
 * The UTF-8 decoder (§8.1.1), over one call's bytes. Its state lasts from call to
 * call while a stream goes on; at the end of the stream (`flush`), a character left
 * unfinished is an error.
 *
 * @param {object} state   - { code, needed, seen, lower, upper }
 * @param {number[]} bytes
 * @param {number[]} units - where the code units go
 * @param {boolean} fatal  - whether an error stops the decoding
 * @param {boolean} flush
 * @returns {boolean} false when an error stopped it
 */
function decodeUtf8(state /*:object*/, bytes /*:number[]*/, units /*:number[]*/, fatal /*:boolean*/, flush /*:boolean*/) /*:boolean*/ {
    let code     = state.code
        , needed = state.needed
        , seen   = state.seen
        , lower  = state.lower
        , upper  = state.upper;

    bytes: for(let index = 0; index < bytes.length; ++index) {
        const byte = bytes[index];

        if(needed === 0) {
            if(byte <= 0x7F) {
                units.push(byte)
            } else if(byte >= 0xC2 && byte <= 0xDF) {
                needed = 1;
                code   = byte & 0x1F;
            } else if(byte >= 0xE0 && byte <= 0xEF) {
                lower  = byte === 0xE0 ? 0xA0 : 0x80;
                upper  = byte === 0xED ? 0x9F : 0xBF;
                needed = 2;
                code   = byte & 0xF;
            } else if(byte >= 0xF0 && byte <= 0xF4) {
                lower  = byte === 0xF0 ? 0x90 : 0x80;
                upper  = byte === 0xF4 ? 0x8F : 0xBF;
                needed = 3;
                code   = byte & 0x7;
            } else if(fatal) {
                return false
            } else {
                units.push(REPLACEMENT)
            }

            continue bytes;
        }

        if(byte < lower || byte > upper) {
            // The byte goes back into the queue, to be read as the start of what follows.
            code  = needed = seen = 0;
            lower = 0x80;
            upper = 0xBF;

            if(fatal)
                return false;

            units.push(REPLACEMENT);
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

    if(flush && needed !== 0) {
        code = needed = seen = 0;

        if(fatal)
            return false;

        units.push(REPLACEMENT);
    }

    state.code   = code;
    state.needed = needed;
    state.seen   = seen;
    state.lower  = lower;
    state.upper  = upper;

    return true;
}

/**
 * The shared UTF-16 decoder (§14.2.1), over one call's bytes, as decodeUtf8 is.
 *
 * @param {object} state   - { leadByte, leadSurrogate, bigEndian }
 * @param {number[]} bytes
 * @param {number[]} units - where the code units go
 * @param {boolean} fatal  - whether an error stops the decoding
 * @param {boolean} flush
 * @returns {boolean} false when an error stopped it
 */
function decodeUtf16(state /*:object*/, bytes /*:number[]*/, units /*:number[]*/, fatal /*:boolean*/, flush /*:boolean*/) /*:boolean*/ {
    const bigEndian = state.bigEndian;

    let leadByte        = state.leadByte
        , leadSurrogate = state.leadSurrogate;

    bytes: for(let index = 0; index < bytes.length; ++index) {
        const byte = bytes[index];

        if(leadByte === null) {
            leadByte = byte;

            continue bytes;
        }

        const unit = bigEndian ? (leadByte << 8) + byte : (byte << 8) + leadByte;

        leadByte = null;

        if(leadSurrogate !== null) {
            const lead = leadSurrogate;

            leadSurrogate = null;

            if(unit >= 0xDC00 && unit <= 0xDFFF /* trail surrogates */) {
                units.push(lead, unit);

                continue bytes;
            }

            // The unit's two bytes go back into the queue, where they make the same
            // unit again, so it is read on below.
            if(fatal)
                return false;

            units.push(REPLACEMENT);
        }

        if(unit >= 0xD800 && unit <= 0xDBFF /* lead surrogates */) {
            leadSurrogate = unit
        } else if(unit >= 0xDC00 && unit <= 0xDFFF /* trail surrogates */) {
            if(fatal)
                return false;

            units.push(REPLACEMENT);
        } else {
            units.push(unit)
        }
    } // :bytes

    if(flush && (leadByte !== null || leadSurrogate !== null)) {
        leadByte = leadSurrogate = null;

        if(fatal)
            return false;

        units.push(REPLACEMENT);
    }

    state.leadByte      = leadByte;
    state.leadSurrogate = leadSurrogate;

    return true;
}

/**
 * The single-byte decoder (§9.1) for windows-1252, and the x-user-defined decoder
 * (§14.5.1): one code point for each byte, so never an error.
 *
 * @param {object} state   - { userDefined }
 * @param {number[]} bytes
 * @param {number[]} units - where the code units go
 * @returns {boolean} true
 */
function decodeSingleByte(state /*:object*/, bytes /*:number[]*/, units /*:number[]*/) /*:boolean*/ {
    bytes: for(let index = 0; index < bytes.length; ++index) {
        const byte = bytes[index];

        if(byte < 0x80)
            units.push(byte);
        else if(state.userDefined)
            units.push(0xF780 + byte - 0x80);
        else
            units.push(byte < 0xA0 ? WINDOWS_1252[byte - 0x80] : byte);
    } // :bytes

    return true;
}

/**
 * A new instance of an encoding's decoder: its state, and the function that runs it.
 *
 * @param {string} name - the encoding's name
 * @returns {object}
 */
function newDecoder(name /*:string*/) /*:object*/ {
    if(name === 'UTF-8')
        return { run: decodeUtf8, code: 0, needed: 0, seen: 0, lower: 0x80, upper: 0xBF };

    if(name === 'UTF-16BE' || name === 'UTF-16LE')
        return { run: decodeUtf16, leadByte: null, leadSurrogate: null, bigEndian: name === 'UTF-16BE' };

    return { run: decodeSingleByte, userDefined: name === 'x-user-defined' };
}

/**
 * The Encoding Standard's "UTF-8 encode" hook for other standards (§6): a string's
 * UTF-8 bytes, after Web IDL's USVString conversion, which makes each lone surrogate
 * U+FFFD. fetch uses it for bodies and for percent-encoding.
 *
 * @param {string} text
 * @returns {number[]}
 */
export function utf8Encode(text /*:string*/) /*:number[]*/ {
    return encodeUtf8(text, Infinity).bytes;
}

/**
 * The Encoding Standard's "UTF-8 decode" hook for other standards (§6): a leading
 * byte order mark is dropped, and each byte that cannot start or go on a character
 * becomes U+FFFD. fetch uses it for bodies and for percent-decoding.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
export function utf8Decode(bytes /*:number[]*/) /*:string*/ {
    const units = [];

    decodeUtf8(newDecoder('UTF-8'), bytes, units, false, true);

    return unitsText(units, units.length > 0 && units[0] === BOM ? 1 : 0);
}

/**
 * TextDecoder (§7.2): decodes bytes into a string, by one encoding.
 */
export class TextDecoder {
    /**
     * @param {string} label   - the encoding's label, "utf-8" when left out
     * @param {object} options - `fatal`: whether an error throws a TypeError rather than
     *     give U+FFFD; `ignoreBOM`: whether a byte order mark stays in the text
     */
    constructor(label /*:any*/ = 'utf-8', options /*:any*/ = void null) {
        const text      = domString(label)
            , fatal     = booleanMember(options, 'fatal', "TextDecoder")
            , ignoreBOM = booleanMember(options, 'ignoreBOM', "TextDecoder");

        // Getting an encoding (§4.2): the label without ASCII whitespace around it,
        // ASCII lower-cased. Every label is ASCII, so toLowerCase does no more.
        const trimmed = text.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '')
            , name    = /^[\x00-\x7F]*$/.test(trimmed) ? ENCODINGS.get(trimmed.toLowerCase()) : void null;

        if(name === void null)
            throw new RangeError("TextDecoder: the encoding \"" + text + "\" is not supported.");

        DECODERS.set(this, { name, fatal, ignoreBOM, decoder: null, doNotFlush: false, bomSeen: false });
    }

    /**
     * Decodes bytes (decode, §7.2). With `stream`, an unfinished character at the end
     * waits for the next call's bytes.
     *
     * @param {*} input        - an ArrayBuffer or an ArrayBufferView
     * @param {object} options - `stream`: whether more bytes follow
     * @returns {string}
     */
    decode(input /*:any*/ = void null, options /*:any*/ = void null) /*:string*/ {
        const slots = DECODERS.get(this);

        if(slots === void null)
            throw new TypeError("TextDecoder.decode: Illegal invocation");

        const bytes  = input === void null ? [] : bufferBytes(input, "TextDecoder.decode")
            , stream = booleanMember(options, 'stream', "TextDecoder.decode")
            , units  = [];

        // Step 1: a new decoder, unless a stream goes on.
        if(!slots.doNotFlush) {
            slots.decoder = newDecoder(slots.name);
            slots.bomSeen = false;
        }

        slots.doNotFlush = stream;

        if(!slots.decoder.run(slots.decoder, bytes, units, slots.fatal, !stream)) {
            slots.doNotFlush = false;

            throw new TypeError("TextDecoder.decode: the data is not valid " + slots.name + ".");
        }

        // Serializing the output (§7.1): a byte order mark that starts a UTF-8 or
        // UTF-16 text is dropped, unless ignoreBOM.
        let start = 0;

        if(true
            && units.length > 0
            && !slots.ignoreBOM
            && !slots.bomSeen
            && slots.name !== 'windows-1252'
            && slots.name !== 'x-user-defined'
        ) {
            slots.bomSeen = true;

            if(units[0] === BOM)
                start = 1;
        }

        return unitsText(units, start);
    }

    /** The encoding's name, lower-cased. */
    get encoding() /*:string*/ {
        const slots = DECODERS.get(this);

        if(slots === void null)
            throw new TypeError("TextDecoder.encoding: Illegal invocation");

        return slots.name.toLowerCase();
    }

    /** Whether an error throws. */
    get fatal() /*:boolean*/ {
        const slots = DECODERS.get(this);

        if(slots === void null)
            throw new TypeError("TextDecoder.fatal: Illegal invocation");

        return slots.fatal;
    }

    /** Whether a byte order mark stays in the text. */
    get ignoreBOM() /*:boolean*/ {
        const slots = DECODERS.get(this);

        if(slots === void null)
            throw new TypeError("TextDecoder.ignoreBOM: Illegal invocation");

        return slots.ignoreBOM;
    }
}

/**
 * TextEncoder (§7.4): encodes strings as UTF-8.
 */
export class TextEncoder {
    constructor() {
        ENCODERS.add(this);
    }

    /**
     * A string's UTF-8 bytes (encode, §7.4).
     *
     * @param {*} input - the string, "" when left out
     * @returns {Uint8Array}
     */
    encode(input /*:any*/ = '') /*:Uint8Array*/ {
        if(!ENCODERS.has(this))
            throw new TypeError("TextEncoder.encode: Illegal invocation");

        const text   = domString(input)
            , bytes  = encodeUtf8(text, Infinity).bytes
            , result = new Uint8Array(bytes.length);

        result.set(bytes);

        return result;
    }

    /**
     * Writes as much of a string's UTF-8 as fits into a Uint8Array, from its start,
     * whole characters only (encodeInto, §7.4).
     *
     * @param {*} source - the string
     * @param {Uint8Array} destination
     * @returns {{ read: number, written: number }} the code units read, and the bytes written
     */
    encodeInto(source /*:any*/, destination /*:any*/) /*:object*/ {
        if(!ENCODERS.has(this))
            throw new TypeError("TextEncoder.encodeInto: Illegal invocation");

        if(arguments.length < 2)
            throw new TypeError("TextEncoder.encodeInto: 2 arguments required, but only " + arguments.length + " present.");

        const text = domString(source);

        if(TYPED_ARRAY_NAME.call(destination) !== 'Uint8Array')
            throw new TypeError("TextEncoder.encodeInto: parameter 2 is not of type 'Uint8Array'.");

        const { bytes, read } = encodeUtf8(text, destination.length);

        destination.set(bytes);

        return { read, written: bytes.length };
    }

    /** "utf-8", the one encoding. */
    get encoding() /*:string*/ {
        if(!ENCODERS.has(this))
            throw new TypeError("TextEncoder.encoding: Illegal invocation");

        return 'utf-8';
    }
}

// Web IDL's shape: members enumerable on the prototype, and the class string.
const MEMBERS = new Map([[TextDecoder, ['decode', 'encoding', 'fatal', 'ignoreBOM']], [TextEncoder, ['encode', 'encodeInto', 'encoding']]]);

shaping: for(const [type, members] of MEMBERS) {
    Object.defineProperty(type.prototype, Symbol.toStringTag, { value: type.name, writable: false, enumerable: false, configurable: true });

    members: for(const member of members)
        Object.defineProperty(type.prototype, member, { enumerable: true });
} // :shaping

// Installed where the host has none of its own.
const INSTALLED = { TextDecoder, TextEncoder };

install: for(const name of Object.keys(INSTALLED))
    if(typeof globalThis[name] !== 'function')
        Object.defineProperty(globalThis, name, { value: INSTALLED[name], writable: true, enumerable: false, configurable: true });
