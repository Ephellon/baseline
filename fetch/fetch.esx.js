// fetch.esx.js
// The fetch() method of the WHATWG Fetch Living Standard (https://fetch.spec.whatwg.org/),
// with its Headers, Request and Response classes, for Windows Script Host. Algorithm
// names below are that page's. Importing this module installs each of them on the
// global object when the host has none.
//
// It fetches:
//   - files, by an absolute path (C:\games\data.json, \\server\share\data.json), a
//     file: URL, or a path that starts with ./ or ../, which resolves from the folder
//     of the program you ran, as a page's relative URLs resolve from the page;
//   - http: and https: URLs, through WinHttp, without blocking: the event loop asks
//     the request every few milliseconds whether its answer has come;
//   - data: URLs.
// A bare name ("data.json") is refused, as a module specifier would be, so that it
// can never be taken for a web address.
//
// The algorithms are followed about three calls deep from fetch(): request and
// response construction, header lists, body extraction and consumption, and each
// scheme's fetch. Below that the host does the work: WinHttp follows redirects and
// keeps its own connections, and there are no origins, CORS, caches or service workers.
// A body is a ReadableStream (streams.esx.js); Blob and FormData have no host here,
// so blob() and formData() reject.

import { ReadableStream, closedStream, disturbed, readAll, teeStream } from './streams.esx.js';

// HTTP_WHITESPACE (HTTP tab or space, and the newline bytes) is stripped from both
// ends of a header value when it is normalized.
const HTTP_WHITESPACE = /^[\t\n\r ]+|[\t\n\r ]+$/g;

// TOKEN is a header name or a method (RFC 9110 §5.6.2).
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

// REASON_PHRASE is what a status message may hold (RFC 9112 §4).
const REASON_PHRASE = /^[\t\x20-\x7E\x80-\xFF]*$/;

// NULL_BODY_STATUS and REDIRECT_STATUS are the standard's null body status and redirect status lists.
const NULL_BODY_STATUS = [101, 103, 204, 205, 304];
const REDIRECT_STATUS  = [301, 302, 303, 307, 308];

// The values of the RequestInit enumerations.
const ENUMS = {
    'mode':             ['same-origin', 'no-cors', 'cors', 'navigate']
    , 'credentials':    ['omit', 'same-origin', 'include']
    , 'cache':          ['default', 'no-store', 'reload', 'no-cache', 'force-cache', 'only-if-cached']
    , 'redirect':       ['follow', 'error', 'manual']
    , 'referrerPolicy': ['', 'no-referrer', 'no-referrer-when-downgrade', 'same-origin', 'origin', 'strict-origin', 'origin-when-cross-origin', 'strict-origin-when-cross-origin', 'unsafe-url']
    , 'duplex':         ['half']
    , 'priority':       ['high', 'low', 'auto']
};

// MEDIA_TYPES gives a file's Content-Type by its extension; a file with another
// extension is application/octet-stream.
const MEDIA_TYPES = {
    'css':    'text/css'
    , 'csv':  'text/csv'
    , 'gif':  'image/gif'
    , 'htm':  'text/html'
    , 'html': 'text/html'
    , 'ico':  'image/x-icon'
    , 'jpeg': 'image/jpeg'
    , 'jpg':  'image/jpeg'
    , 'js':   'text/javascript'
    , 'json': 'application/json'
    , 'md':   'text/markdown'
    , 'mjs':  'text/javascript'
    , 'pdf':  'application/pdf'
    , 'png':  'image/png'
    , 'svg':  'image/svg+xml'
    , 'txt':  'text/plain'
    , 'wasm': 'application/wasm'
    , 'webp': 'image/webp'
    , 'xml':  'text/xml'
};

// WinHttp's options (WinHttpRequestOption): the URL it ended on, and whether it
// follows redirects.
const WINHTTP_URL       = 1;
const WINHTTP_REDIRECTS = 6;

// POLL_INTERVAL is how often, in milliseconds, the event loop asks WinHttp whether a
// request's answer has come.
const POLL_INTERVAL = 5;

// Each object's internal slots, kept here so that the classes can reach each other's.
const HEADERS   = new WeakMap();
const REQUESTS  = new WeakMap();
const RESPONSES = new WeakMap();

// HEX_BYTES maps two lower-case hex digits to their byte, and BYTE_HEX the other way.
const HEX_BYTES = {};
const BYTE_HEX  = [];

table: for(let byte = 0; byte < 256; ++byte) {
    BYTE_HEX[byte] = (byte < 16 ? '0' : '') + byte.toString(16);
    HEX_BYTES[BYTE_HEX[byte]] = byte;
} // :table

/**
 * An object's internal slots, or a TypeError when it is not one of the class's
 * objects (WebIDL's brand check).
 *
 * @param {WeakMap} table   - the class's slots
 * @param {*} object        - the `this` of the call
 * @param {string} where    - the operation, for the message
 * @returns {object}
 */
function slotsOf(table /*:WeakMap*/, object /*:any*/, where /*:string*/) /*:object*/ {
    const slots = object !== null && typeof object === 'object' ? table.get(object) : void null;

    if(slots === void null)
        throw new TypeError(where + ": Illegal invocation");

    return slots;
}

/**
 * WebIDL's ByteString conversion: text whose every character fits in a byte.
 *
 * @param {*} value
 * @returns {string}
 */
function byteString(value /*:any*/) /*:string*/ {
    const text = String(value);

    check: for(let index = 0; index < text.length; ++index) {
        if(text.charCodeAt(index) > 0xFF)
            throw new TypeError("Cannot convert argument to a ByteString because the character at index " + index + " has a value of " + text.charCodeAt(index) + " which is greater than 255.");
    } // :check

    return text;
}

/**
 * The Encoding standard's UTF-8 encode, after WebIDL's USVString conversion, which replaces each
 * lone surrogate with U+FFFD.
 *
 * @param {string} text
 * @returns {number[]} the bytes
 */
function utf8Encode(text /*:string*/) /*:number[]*/ {
    const bytes = [];

    encode: for(let index = 0; index < text.length; ++index) {
        let code = text.charCodeAt(index);

        if(true
            && code >= 0xD800
            && code <= 0xDBFF /* lead surrogates */
            && index + 1 < text.length
        ) {
            const next = text.charCodeAt(index + 1);

            if(next >= 0xDC00 && next <= 0xDFFF /* trail surrogates */) {
                code = 0x10000 + ((code - 0xD800) << 10) + (next - 0xDC00);
                ++index;
            }
        }

        if(code >= 0xD800 && code <= 0xDFFF /* lone surrogates */)
            code = 0xFFFD /* <REPLACEMENT CHARACTER> */;

        if(code < 0x80)
            bytes.push(code);
        else if(code < 0x800)
            bytes.push(0xC0 | code >> 6, 0x80 | code & 0x3F);
        else if(code < 0x10000)
            bytes.push(0xE0 | code >> 12, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);
        else
            bytes.push(0xF0 | code >> 18, 0x80 | code >> 12 & 0x3F, 0x80 | code >> 6 & 0x3F, 0x80 | code & 0x3F);
    } // :encode

    return bytes;
}

/**
 * The Encoding standard's UTF-8 decode: a leading byte order mark is dropped, and each byte that
 * cannot start or continue a character becomes U+FFFD.
 *
 * @param {number[]} bytes - bytes, in an array or a Uint8Array
 * @returns {string}
 */
function utf8Decode(bytes /*:number[]*/) /*:string*/ {
    const parts = [];

    let index = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF ? 3 : 0
        , run = []
        , code = 0, needed = 0, seen = 0, lower = 0x80, upper = 0xBF;

    // emit adds one code point, flushing the run of UTF-16 units every few thousand.
    const emit = (point) => {
        if(point < 0x10000) {
            run.push(point)
        } else {
            point -= 0x10000;
            run.push(0xD800 + (point >> 10), 0xDC00 + (point & 0x3FF));
        }

        if(run.length >= 4096) {
            parts.push(String.fromCharCode.apply(null, run));
            run = [];
        }
    };

    decode: for(; index < bytes.length; ++index) {
        const byte = bytes[index];

        if(needed === 0) {
            if(byte <= 0x7F) {
                emit(byte)
            } else if(byte >= 0xC2 && byte <= 0xDF) {
                needed = 1;
                code = byte & 0x1F;
            } else if(byte >= 0xE0 && byte <= 0xEF) {
                lower = byte === 0xE0 ? 0xA0 : 0x80;
                upper = byte === 0xED ? 0x9F : 0xBF;
                needed = 2;
                code = byte & 0xF;
            } else if(byte >= 0xF0 && byte <= 0xF4) {
                lower = byte === 0xF0 ? 0x90 : 0x80;
                upper = byte === 0xF4 ? 0x8F : 0xBF;
                needed = 3;
                code = byte & 0x7;
            } else {
                emit(0xFFFD /* <REPLACEMENT CHARACTER> */)
            }

            continue decode;
        }

        if(byte < lower || byte > upper) {
            // The byte is read again, as the start of what follows.
            code = needed = seen = 0;
            lower = 0x80;
            upper = 0xBF;
            emit(0xFFFD /* <REPLACEMENT CHARACTER> */);
            --index;

            continue decode;
        }

        lower = 0x80;
        upper = 0xBF;
        code = code << 6 | byte & 0x3F;

        if(++seen === needed) {
            emit(code);
            code = needed = seen = 0;
        }
    } // :decode

    if(needed !== 0)
        emit(0xFFFD /* <REPLACEMENT CHARACTER> */);

    parts.push(String.fromCharCode.apply(null, run));

    return parts.join('');
}

/**
 * Bytes as lower-case hex digits, and back: MSXML's bin.hex carries bytes between
 * JScript and COM, which hands them over as arrays JScript cannot index.
 *
 * @param {string} hex
 * @returns {number[]}
 */
function hexBytes(hex /*:string*/) /*:number[]*/ {
    const bytes = new Array(hex.length >> 1)
        , lower = hex.toLowerCase();

    pairs: for(let index = 0; index < bytes.length; ++index)
        bytes[index] = HEX_BYTES[lower.substr(index * 2, 2)];

    return bytes;
}

/**
 * Bytes, in an array, as lower-case hex digits.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
function bytesHex(bytes /*:number[]*/) /*:string*/ {
    const hex = [];

    pairs: for(let index = 0; index < bytes.length; ++index)
        hex.push(BYTE_HEX[bytes[index]]);

    return hex.join('');
}

/**
 * A COM byte array (VT_ARRAY | VT_UI1) as hex digits.
 *
 * @param {*} variant - what ADODB.Stream.Read or WinHttp's ResponseBody gave
 * @returns {string}
 */
function variantHex(variant /*:any*/) /*:string*/ {
    const node = new ActiveXObject("Msxml2.DOMDocument.6.0").createElement('bytes');

    node.dataType = 'bin.hex';

    try {
        node.nodeTypedValue = variant;
    } catch(empty) {
        // An empty body comes as an empty variant, which bin.hex refuses.
        return '';
    }

    return node.text.toLowerCase();
}

/**
 * Hex digits as a COM byte array, for WinHttp's Send and ADODB.Stream's Write.
 *
 * @param {string} hex
 * @returns {*}
 */
function hexVariant(hex /*:string*/) /*:any*/ {
    const node = new ActiveXObject("Msxml2.DOMDocument.6.0").createElement('bytes');

    node.dataType = 'bin.hex';
    node.text = hex;

    return node.nodeTypedValue;
}

/**
 * Text as UTF-8, in hex digits, by ADODB.Stream, which writes a lone surrogate as
 * U+FFFD, as WebIDL's USVString conversion does. A loop over the characters would
 * take seconds for a large body in compiled code; the stream takes milliseconds.
 *
 * @param {string} text
 * @returns {string}
 */
function utf8Hex(text /*:string*/) /*:string*/ {
    if(text === '')
        return '';

    const stream = new ActiveXObject("ADODB.Stream");

    stream.Type = 2; // adTypeText
    stream.Charset = 'utf-8';
    stream.Open();
    stream.WriteText(text);
    stream.Position = 0;
    stream.Type = 1; // adTypeBinary

    const hex = variantHex(stream.Read());

    stream.Close();

    // The stream starts its UTF-8 with a byte order mark.
    return hex.slice(6);
}

/**
 * UTF-8 decode, of hex digits. ADODB.Stream decodes valid UTF-8 as the Encoding
 * standard does, dropping one byte order mark, but it stops at, skips or throws on
 * bytes that are not; so its text counts only when it encodes back to the same bytes,
 * and otherwise the bytes are decoded here, which is exact but slow.
 *
 * @param {string} hex
 * @returns {string}
 */
function utf8Text(hex /*:string*/) /*:string*/ {
    if(hex === '')
        return '';

    let text = null;

    try {
        const stream = new ActiveXObject("ADODB.Stream");

        stream.Type = 1; // adTypeBinary
        stream.Open();
        stream.Write(hexVariant(hex));
        stream.Position = 0;
        stream.Type = 2; // adTypeText
        stream.Charset = 'utf-8';
        text = stream.ReadText();
        stream.Close();
    } catch(refused) {
        text = null;
    }

    if(text !== null && utf8Hex(text) === (hex.slice(0, 6) === 'efbbbf' ? hex.slice(6) : hex))
        return text;

    return utf8Decode(hexBytes(hex));
}

// -- URLs --

/**
 * The file you ran, which relative paths resolve from: under xscript.js or run.js,
 * the script they were given, and otherwise the script Windows Script Host runs.
 *
 * @returns {string} a full path
 */
function programPath() /*:string*/ {
    const files  = new ActiveXObject("Scripting.FileSystemObject")
        , host   = WScript.ScriptFullName
        , folder = files.GetParentFolderName(host)
        , name   = files.GetFileName(host).toLowerCase();

    if(true
        && (name === 'xscript.js' || name === 'run.js')
        && WScript.Arguments.length > 0
        && files.FileExists(folder + "\\baseline.js")
    )
        return files.GetAbsolutePathName(WScript.Arguments.Item(0));

    return host;
}

/**
 * The URL standard's percent-decode, of text whose escapes stand for UTF-8 bytes.
 *
 * @param {string} text
 * @returns {string}
 */
function percentDecode(text /*:string*/) /*:string*/ {
    if(text.indexOf('%') < 0)
        return text;

    return utf8Decode(percentBytes(text));
}

/**
 * The bytes a percent-encoded string stands for: each %XX is its byte, and each other
 * character its UTF-8 bytes.
 *
 * @param {string} text
 * @returns {number[]}
 */
function percentBytes(text /*:string*/) /*:number[]*/ {
    const bytes = [];

    scan: for(let index = 0; index < text.length; ++index) {
        if(text.charAt(index) === '%' && /^[0-9A-Fa-f]{2}$/.test(text.substr(index + 1, 2))) {
            bytes.push(parseInt(text.substr(index + 1, 2), 16));
            index += 2;

            continue scan;
        }

        bytes.push.apply(bytes, utf8Encode(text.charAt(index)));
    } // :scan

    return bytes;
}

/**
 * The URL standard's UTF-8 percent-encode, with the characters `unsafe` matches escaped.
 *
 * @param {string} text
 * @param {RegExp} unsafe - matches one character that must be escaped
 * @returns {string}
 */
function percentEncode(text /*:string*/, unsafe /*:RegExp*/) /*:string*/ {
    let encoded = '';

    scan: for(let index = 0; index < text.length; ++index) {
        let character = text.charAt(index);

        if(/[\uD800-\uDBFF]/.test(character) && index + 1 < text.length)
            character += text.charAt(++index);

        if(!unsafe.test(character)) {
            encoded += character;

            continue scan;
        }

        bytes: for(const byte of utf8Encode(character))
            encoded += '%' + BYTE_HEX[byte].toUpperCase();
    } // :scan

    return encoded;
}

// PATH_UNSAFE is URL's path percent-encode set, with % added for a file name that
// holds one; QUERY_UNSAFE is its special-query percent-encode set.
const PATH_UNSAFE  = /[\x00-\x20"#<>?`{}%\x7F-\uFFFF]/;
const QUERY_UNSAFE = /[\x00-\x20"#<>'\x7F-\uFFFF]/;

/**
 * Applies `.` and `..` segments, as the URL parser's path state does.
 *
 * @param {string[]} segments
 * @returns {string[]}
 */
function normalizeSegments(segments /*:string[]*/) /*:string[]*/ {
    const kept = [];

    walk: for(let index = 0; index < segments.length; ++index) {
        const segment = segments[index]
            , last    = index === segments.length - 1;

        if(segment === '.' || /^%2e$/i.test(segment)) {
            if(last)
                kept.push('');
        } else if(segment === '..' || /^(\.|%2e){2}$/i.test(segment)) {
            if(kept.length)
                kept.pop();

            if(last)
                kept.push('');
        } else {
            kept.push(segment)
        }
    } // :walk

    return kept;
}

/**
 * A file location: `root` is `C:` or `\\server\share`, `segments` the path's names
 * (decoded), and `rest` the query and fragment of a URL, which a file read ignores.
 *
 * @param {string} root
 * @param {string[]} segments
 * @param {string} rest
 * @returns {object} a parsed URL: { scheme, href, path }
 */
function fileLocation(root /*:string*/, segments /*:string[]*/, rest /*:string*/) /*:object*/ {
    const encoded = segments.map((segment) => percentEncode(segment, PATH_UNSAFE)).join('/')
        , unc     = root.charAt(0) === '\\'
        , query   = rest.replace(/#.*$/, '')
        , href    = (unc ? 'file:' + root.replace(/\\/g, '/') + '/' : 'file:///' + root.toUpperCase() + '/') + encoded + percentEncode(query, QUERY_UNSAFE) + rest.slice(query.length);

    return { scheme: 'file', href, path: root + '\\' + segments.join('\\') };
}

/**
 * Splits a path into its root and segments: `C:\a\b` into `C:` and `a`, `b`;
 * `\\server\share\a` into `\\server\share` and `a`.
 *
 * @param {string} path
 * @returns {object} { root, segments }
 */
function splitPath(path /*:string*/) /*:object*/ {
    const unc = /^[\\\/]{2}([^\\\/]+)[\\\/]+([^\\\/]+)(.*)$/.exec(path);

    if(unc)
        return { root: '\\\\' + unc[1] + '\\' + unc[2], segments: unc[3].split(/[\\\/]/).slice(1) };

    return { root: path.slice(0, 2), segments: path.slice(2).split(/[\\\/]/).slice(1) };
}

/**
 * Parses a URL, or a path this module accepts in its place, the way the Request
 * constructor parses its input: against the program's folder, for a reference that
 * starts with `./`, `../` or `/`.
 *
 * @param {*} input
 * @returns {?object} { scheme, href, path? } or null when it is not one
 */
export function parseLocation(input /*:any*/) /*:?object*/ {
    // The URL parser: leading and trailing C0 controls and spaces go, and so do tabs and newlines.
    const text   = String(input).replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '').replace(/[\t\n\r]/g, '')
        , scheme = /^([A-Za-z][A-Za-z0-9+.\-]*):/.exec(text);

    if(scheme && scheme[1].length > 1) {
        const name = scheme[1].toLowerCase();

        if(name === 'file')
            return fileURL(text.slice(5));

        if(name === 'http' || name === 'https')
            return httpURL(name, text.slice(name.length + 1));

        return { scheme: name, href: name + text.slice(name.length) };
    }

    if(/^[A-Za-z]:([\\\/]|$)/.test(text) || /^[\\\/]{2}[^\\\/]/.test(text)) {
        const parts = splitPath(text);

        return fileLocation(parts.root, normalizeSegments(parts.segments.length ? parts.segments : ['']), '');
    }

    // A dot path resolves from the program's folder, and a path from the root of its drive.
    if(/^\.\.?([\\\/?#]|$)/.test(text) || /^[\\\/](?![\\\/])/.test(text)) {
        const base     = splitPath(programPath())
            , rest     = /[?#].*$/.exec(text)
            , path     = rest ? text.slice(0, rest.index) : text
            , relative = path.split(/[\\\/]/).map(percentDecode)
            , folder   = base.segments.slice(0, -1);

        return fileLocation(base.root, normalizeSegments(path.charAt(0) === '.' ? folder.concat(relative) : relative.slice(1)), rest ? rest[0] : '');
    }

    return null;
}

/**
 * A file: URL's location, from what follows `file:`.
 *
 * @param {string} text
 * @returns {?object}
 */
function fileURL(text /*:string*/) /*:?object*/ {
    const rest = /[?#].*$/.exec(text)
        , body = (rest ? text.slice(0, rest.index) : text).replace(/\\/g, '/');

    let host = ''
        , path = body;

    if(body.slice(0, 2) === '//') {
        const end = body.indexOf('/', 2);

        host = end < 0 ? body.slice(2) : body.slice(2, end);
        path = end < 0 ? '/' : body.slice(end);
    }

    const segments = path.split('/').slice(1).map(percentDecode);

    if(host !== '' && host.toLowerCase() !== 'localhost') {
        if(segments.length < 1 || segments[0] === '')
            return null;

        return fileLocation('\\\\' + host + '\\' + segments[0], normalizeSegments(segments.slice(1)), rest ? rest[0] : '');
    }

    const drive = /^([A-Za-z])[:|]$/.exec(segments[0] || '');

    if(!drive)
        return null;

    return fileLocation(drive[1] + ':', normalizeSegments(segments.slice(1).length ? segments.slice(1) : ['']), rest ? rest[0] : '');
}

/**
 * An http: or https: URL, serialized as the URL serializer does: the scheme and host in lower
 * case, a default port dropped, an empty path as `/`, and unsafe characters escaped.
 *
 * @param {string} scheme - 'http' or 'https'
 * @param {string} text   - what follows the scheme's colon
 * @returns {?object}
 */
function httpURL(scheme /*:string*/, text /*:string*/) /*:?object*/ {
    const parts = /^[\\\/]*([^\\\/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(text);

    if(!parts)
        return null;

    const authority = parts[1]
        , at        = authority.lastIndexOf('@')
        , hostPort  = authority.slice(at + 1)
        , address   = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?$/.exec(hostPort);

    if(false
        || !address
        || address[1] === ''
        || /[\x00-\x20#%\/:<>?@\[\\\]^|]/.test(address[1].replace(/^\[.*\]$/, 'v6'))
    )
        return null;

    const port = address[2] ? parseInt(address[2], 10) : null;

    if(port !== null && port > 65535)
        return null;

    const shownPort = port === null || (scheme === 'http' && port === 80) || (scheme === 'https' && port === 443) ? '' : ':' + port
        , segments  = normalizeSegments((parts[2] || '/').replace(/\\/g, '/').split('/').slice(1))
        , query     = parts[3] ? percentEncode(parts[3], QUERY_UNSAFE) : ''
        , fragment  = parts[4] ? parts[4] : '';

    return {
        scheme
        , href: scheme + '://' + (at >= 0 ? authority.slice(0, at) + '@' : '') + address[1].toLowerCase() + shownPort + '/' + segments.map((segment) => percentEncode(segment, /[\x00-\x20"#<>?`{}\x7F-\uFFFF]/)).join('/') + query + fragment
        , credentials: at >= 0
    };
}

/**
 * Parses a URL as the Request constructor does, or throws the TypeError it throws.
 *
 * @param {*} input
 * @returns {object}
 */
function locate(input /*:any*/) /*:object*/ {
    const location = parseLocation(input);

    if(location === null) {
        const text = String(input);

        throw new TypeError("Failed to parse URL from " + text + (/^[^\\\/:.?#][^:]*$/.test(text) ? "; a file beside the program is written \"./" + text + "\"" : ""));
    }

    return location;
}

/**
 * A URL without its fragment, as a response's URL is serialized.
 *
 * @param {string} href
 * @returns {string}
 */
function withoutFragment(href /*:string*/) /*:string*/ {
    return href.replace(/#[\s\S]*$/, '');
}

// -- The Headers class --

/**
 * A header value normalized: HTTP whitespace stripped from both ends.
 *
 * @param {*} value
 * @returns {string}
 */
function normalizeValue(value /*:any*/) /*:string*/ {
    return byteString(value).replace(HTTP_WHITESPACE, '');
}

/**
 * Throws the TypeError for a header name or value that is not valid (the Headers class's validate).
 *
 * @param {string} name
 * @param {?string} value - normalized, or null when only the name is checked
 * @param {string} where
 */
function validateHeader(name /*:string*/, value /*:?string*/, where /*:string*/) /*:void*/ {
    if(!TOKEN.test(name))
        throw new TypeError(where + ": \"" + name + "\" is an invalid header name.");

    if(value !== null && /[\0\r\n]/.test(value))
        throw new TypeError(where + ": \"" + value + "\" is an invalid header value.");
}

/**
 * The header list's "sort and combine": names in lower case and byte order,
 * each one's values joined by ", ", except Set-Cookie, whose values stay apart.
 *
 * @param {Array} list - [name, value] pairs
 * @returns {Array}
 */
function sortAndCombine(list /*:Array*/) /*:Array*/ {
    const names  = []
        , values = {}
        , pairs  = [];

    collect: for(const [name, value] of list) {
        const lower = name.toLowerCase();

        if(!Object.prototype.hasOwnProperty.call(values, '$' + lower)) {
            names.push(lower);
            values['$' + lower] = [];
        }

        values['$' + lower].push(value);
    } // :collect

    names.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);

    combine: for(const name of names) {
        if(name === 'set-cookie') {
            values: for(const value of values['$' + name])
                pairs.push([name, value]);

            continue combine;
        }

        pairs.push([name, values['$' + name].join(', ')]);
    } // :combine

    return pairs;
}

/**
 * Throws when a Headers object may not change: its guard is "immutable".
 *
 * @param {object} slots
 * @param {string} where
 */
function checkMutable(slots /*:object*/, where /*:string*/) /*:void*/ {
    if(slots.guard === 'immutable')
        throw new TypeError(where + ": Headers are immutable");
}

/**
 * Headers: a request's or response's header list. Names compare in any case,
 * and iteration gives them in lower case and sorted, with their values combined.
 *
 * For experienced developers:
 * the forbidden request and response header names are not enforced, as in
 * Node: a script is not a page, and has no user to protect from itself.
 */
export class Headers {
    /**
     * @param {*} init - a Headers object, a sequence of [name, value] pairs, or a record
     */
    constructor(init /*:any*/ = void null) {
        HEADERS.set(this, { list: [], guard: 'none' });

        if(init !== void null)
            fillHeaders(this, init, "Headers constructor");
    }

    append(name /*:any*/, value /*:any*/) /*:void*/ {
        const slots      = slotsOf(HEADERS, this, "Headers.append")
            , normalized = normalizeValue(value)
            , text       = byteString(name);

        validateHeader(text, normalized, "Headers.append");
        checkMutable(slots, "Headers.append");
        slots.list.push([text, normalized]);
    }

    delete(name /*:any*/) /*:void*/ {
        const slots = slotsOf(HEADERS, this, "Headers.delete")
            , text  = byteString(name);

        validateHeader(text, null, "Headers.delete");
        checkMutable(slots, "Headers.delete");
        slots.list = slots.list.filter((pair) => pair[0].toLowerCase() !== text.toLowerCase());
    }

    /**
     * Headers.prototype.get: the values of every header of that name, joined with
     * ", ", or null.
     *
     * @param {*} name
     * @returns {?string}
     */
    get(name /*:any*/) /*:?string*/ {
        const slots  = slotsOf(HEADERS, this, "Headers.get")
            , text   = byteString(name).toLowerCase()
            , values = [];

        validateHeader(text, null, "Headers.get");

        collect: for(const [key, value] of slots.list)
            if(key.toLowerCase() === text)
                values.push(value);

        return values.length ? values.join(', ') : null;
    }

    getSetCookie() /*:string[]*/ {
        const slots = slotsOf(HEADERS, this, "Headers.getSetCookie");

        return slots.list.filter((pair) => pair[0].toLowerCase() === 'set-cookie').map((pair) => pair[1]);
    }

    has(name /*:any*/) /*:boolean*/ {
        const slots = slotsOf(HEADERS, this, "Headers.has")
            , text  = byteString(name).toLowerCase();

        validateHeader(text, null, "Headers.has");

        return slots.list.some((pair) => pair[0].toLowerCase() === text);
    }

    /**
     * Headers.prototype.set: the first header of that name takes the value, and the
     * others go; a new name is added at the end.
     *
     * @param {*} name
     * @param {*} value
     */
    set(name /*:any*/, value /*:any*/) /*:void*/ {
        const slots      = slotsOf(HEADERS, this, "Headers.set")
            , normalized = normalizeValue(value)
            , text       = byteString(name)
            , lower      = text.toLowerCase();

        validateHeader(text, normalized, "Headers.set");
        checkMutable(slots, "Headers.set");

        // A header list's set: the first header of that name takes the value, the others go.
        const index = slots.list.findIndex((pair) => pair[0].toLowerCase() === lower);

        if(index < 0) {
            slots.list.push([text, normalized])
        } else {
            slots.list[index][1] = normalized;
            slots.list = slots.list.filter((pair, at) => at <= index || pair[0].toLowerCase() !== lower);
        }
    }

    /**
     * Headers.prototype.forEach: calls the callback for each header, sorted and
     * combined, sorting again at each step so that a change the callback makes is
     * seen.
     *
     * @param {function} callback
     * @param {void} [thisArg]
     */
    forEach(callback /*:function*/, thisArg /*:any*/ = void null) /*:void*/ {
        const slots = slotsOf(HEADERS, this, "Headers.forEach");

        if(typeof callback !== 'function')
            throw new TypeError("Headers.forEach: Argument 1 is not a function");

        // WebIDL's pair iteration sorts the list again at each step, so a callback
        // that changes the headers sees its change.
        visit: for(let index = 0; ; ++index) {
            const pairs = sortAndCombine(slots.list);

            if(index >= pairs.length)
                break visit;

            callback.call(thisArg, pairs[index][1], pairs[index][0], this);
        } // :visit
    }

    /**
     * Headers.prototype.entries: the headers, sorted and combined, as [name, value]
     * pairs, sorted again at each step.
     *
     * @returns {Iterator}
     */
    *entries() /*:Iterator*/ {
        const slots = slotsOf(HEADERS, this, "Headers.entries");

        walk: for(let index = 0; ; ++index) {
            const pairs = sortAndCombine(slots.list);

            if(index >= pairs.length)
                return;

            yield pairs[index];
        } // :walk
    }

    *keys() /*:Iterator*/ {
        entries: for(const [name] of this.entries())
            yield name;
    }

    *values() /*:Iterator*/ {
        entries: for(const [, value] of this.entries())
            yield value;
    }
}

Object.defineProperty(Headers.prototype, Symbol.iterator, { value: Headers.prototype.entries, writable: true, configurable: true });
Object.defineProperty(Headers.prototype, Symbol.toStringTag, { value: 'Headers', configurable: true });

/**
 * The Headers class's fill: from a Headers object or any iterable of pairs, or else from an
 * object's own enumerable properties.
 *
 * @param {Headers} headers
 * @param {*} init
 * @param {string} where
 */
function fillHeaders(headers /*:Headers*/, init /*:any*/, where /*:string*/) /*:void*/ {
    if(init === null || (typeof init !== 'object' && typeof init !== 'function'))
        throw new TypeError(where + ": The provided value is not of type '(record<ByteString, ByteString> or sequence<sequence<ByteString>>)'.");

    if(typeof init[Symbol.iterator] === 'function') {
        pairs: for(const pair of init) {
            const items = typeof pair === 'string' || pair == null || typeof pair[Symbol.iterator] !== 'function' ? null : Array.from(pair);

            if(items === null || items.length !== 2)
                throw new TypeError(where + ": a header must be a [name, value] pair");

            headers.append(items[0], items[1]);
        } // :pairs

        return;
    }

    record: for(const name of Object.keys(init))
        headers.append(name, init[name]);
}

/**
 * A Headers object filled from a list, with a guard.
 *
 * @param {Array} list    - [name, value] pairs, already valid
 * @param {string} guard  - 'none', 'request', 'response' or 'immutable'
 * @returns {Headers}
 */
function headersFrom(list /*:Array*/, guard /*:string*/) /*:Headers*/ {
    const headers = new Headers();

    HEADERS.get(headers).list = list.map((pair) => [pair[0], pair[1]]);
    HEADERS.get(headers).guard = guard;

    return headers;
}

// -- Bodies: BodyInit and the Body mixin --

/**
 * A body: its bytes, as hex digits, when the module knows them, or the stream that
 * holds it. The stream is made the first time someone asks for it, so reading a body
 * the usual way (text(), json()) never goes through one. Hex digits, a string, cost
 * nothing to keep, where an array of a million numbers takes seconds to fill in
 * compiled code.
 *
 * @param {?string} hex
 * @param {?ReadableStream} stream
 * @returns {object}
 */
function makeBody(hex /*:?string*/, stream /*:?ReadableStream*/) /*:object*/ {
    return { hex, stream, used: false };
}

/**
 * Extract a body, with its type: a string as UTF-8 text, the bytes of a buffer or
 * a view of one, a ReadableStream as it is; anything else as its string.
 *
 * @param {*} object
 * @param {string} where
 * @returns {object} { body, type }
 */
function extractBody(object /*:any*/, where /*:string*/) /*:object*/ {
    if(object instanceof ReadableStream) {
        if(disturbed(object) || object.locked)
            throw new TypeError(where + ": the ReadableStream is locked or has been read");

        return { body: makeBody(null, object), type: null };
    }

    if(object instanceof ArrayBuffer || (typeof SharedArrayBuffer === 'function' && object instanceof SharedArrayBuffer))
        return { body: makeBody(new Uint8Array(object).toHex(), null), type: null };

    if(ArrayBuffer.isView(object))
        return { body: makeBody(new Uint8Array(object.buffer, object.byteOffset, object.byteLength).toHex(), null), type: null };

    return { body: makeBody(utf8Hex(String(object)), null), type: 'text/plain;charset=UTF-8' };
}

/**
 * A body's stream, made from its bytes the first time it is asked for. A body already
 * read without one gets a stream that is closed and has been read.
 *
 * @param {object} body
 * @returns {ReadableStream}
 */
function bodyStream(body /*:object*/) /*:ReadableStream*/ {
    if(body.stream === null) {
        const hex = body.hex;

        body.stream = body.used
            ? closedStream()
            : new ReadableStream({
                start(controller) {
                    if(hex !== '')
                        controller.enqueue(Uint8Array.fromHex(hex));

                    controller.close();
                }
            });
    }

    return body.stream;
}

/**
 * Whether a body can no longer be read (unusable): it was read, or its stream is
 * locked to a reader.
 *
 * @param {?object} body
 * @returns {boolean}
 */
function bodyUsed(body /*:?object*/) /*:boolean*/ {
    return body !== null && (body.used || (body.stream !== null && disturbed(body.stream)));
}

/**
 * Whether a body can no longer be read: used, or its stream locked.
 *
 * @param {?object} body
 * @returns {boolean}
 */
function unusable(body /*:?object*/) /*:boolean*/ {
    return body !== null && (bodyUsed(body) || (body.stream !== null && body.stream.locked));
}

/**
 * Consume body: all of a body's bytes, then converted.
 *
 * @param {?object} body
 * @param {function} convert - from the bytes, as hex digits, to the result
 * @param {string} where
 * @returns {Promise}
 */
function consume(body /*:?object*/, convert /*:function*/, where /*:string*/) /*:Promise*/ {
    if(unusable(body))
        return Promise.reject(new TypeError(where + ": Body is unusable: Body has already been read"));

    let hex;

    if(body === null) {
        hex = Promise.resolve('')
    } else if(body.stream === null) {
        body.used = true;
        hex = Promise.resolve(body.hex);
    } else {
        hex = readAll(body.stream)
    }

    return hex.then(convert);
}

/**
 * The bytes a request's body will send, as hex digits: known already, or read from
 * its stream.
 *
 * @param {?object} body
 * @returns {Promise}
 */
function bodyHex(body /*:?object*/) /*:Promise*/ {
    if(body === null)
        return Promise.resolve(null);

    if(body.stream === null) {
        body.used = true;

        return Promise.resolve(body.hex);
    }

    return readAll(body.stream);
}

/**
 * A copy of a body that can be read apart from it (clone a body): the same bytes,
 * or the two branches of its stream, the first of which the original keeps.
 *
 * @param {?object} body
 * @returns {?object}
 */
function cloneBody(body /*:?object*/) /*:?object*/ {
    if(body === null)
        return null;

    if(body.stream === null)
        return makeBody(body.hex, null);

    const [kept, copy] = teeStream(body.stream);

    body.stream = kept;

    return makeBody(null, copy);
}

// The body readers shared by Request and Response (the Body mixin).
const READERS = {
    arrayBuffer: (hex) => Uint8Array.fromHex(hex).buffer
    , bytes:     (hex) => Uint8Array.fromHex(hex)
    , json:      (hex) => JSON.parse(utf8Text(hex))
    , text:      (hex) => utf8Text(hex)
};

/**
 * Rejects for what no host here can make: a Blob or FormData.
 *
 * @param {?object} body
 * @param {string} what  - 'Blob' or 'FormData'
 * @param {string} where
 * @returns {Promise}
 */
function unsupported(body /*:?object*/, what /*:string*/, where /*:string*/) /*:Promise*/ {
    return consume(body, () => {
        throw new TypeError(where + ": Windows Script Host has no " + what);
    }, where);
}

// -- The Request class --

/**
 * One of a RequestInit enumeration's values, or a TypeError.
 *
 * @param {string} member
 * @param {*} value
 * @returns {string}
 */
function enumValue(member /*:string*/, value /*:any*/) /*:string*/ {
    const text = String(value);

    if(ENUMS[member].indexOf(text) < 0)
        throw new TypeError("Request constructor: '" + text + "' is not a valid value for '" + member + "'");

    return text;
}

/**
 * Request: what fetch() asks for.
 *
 * For experienced developers:
 * `signal` is the AbortSignal the init gave, or null: this module has no AbortController
 * of its own, so it takes any object with `aborted`, `reason` and `addEventListener`.
 */
export class Request {
    /**
     * @param {*} input  - a URL, a path, or a Request
     * @param {*} init   - a RequestInit
     */
    constructor(input /*:any*/, init /*:any*/ = void null) {
        const where = "Request constructor";

        if(init === null || init === void null)
            init = {};
        else if(typeof init !== 'object' && typeof init !== 'function')
            throw new TypeError(where + ": init must be an object");

        const source = input instanceof Request ? REQUESTS.get(input) : null
            , slots  = source
                ? Object.assign({}, source, { headers: null, body: null })
                : {
                    method: 'GET', location: null, headers: null, body: null, mode: 'cors', credentials: 'same-origin'
                    , cache: 'default', redirect: 'follow', referrer: 'about:client', referrerPolicy: '', integrity: ''
                    , keepalive: false, signal: null, duplex: 'half', priority: 'auto'
                };

        if(!source) {
            const location = locate(input);

            if(location.credentials)
                throw new TypeError(where + ": Request cannot be constructed from a URL that includes credentials: " + String(input));

            slots.location = location;
        }

        if(init.referrer !== void null) {
            const referrer = String(init.referrer);

            slots.referrer = referrer === '' ? '' : referrer === 'about:client' ? referrer : locate(referrer).href;
        }

        members: for(const member of ['referrerPolicy', 'mode', 'credentials', 'cache', 'redirect', 'duplex', 'priority'])
            if(init[member] !== void null)
                slots[member] = enumValue(member, init[member]);

        if(slots.mode === 'navigate')
            throw new TypeError(where + ": invalid request mode navigate.");

        if(slots.cache === 'only-if-cached' && slots.mode !== 'same-origin')
            throw new TypeError(where + ": 'only-if-cached' can be set only with 'same-origin' mode");

        if(init.integrity !== void null)
            slots.integrity = String(init.integrity);

        if(init.keepalive !== void null)
            slots.keepalive = !!init.keepalive;

        if(init.method !== void null) {
            const method = byteString(init.method)
                , upper  = method.toUpperCase();

            if(!TOKEN.test(method))
                throw new TypeError(where + ": '" + method + "' is not a valid HTTP method.");

            if(false
                || upper === 'CONNECT'
                || upper === 'TRACE'
                || upper === 'TRACK'
            )
                throw new TypeError(where + ": '" + method + "' HTTP method is unsupported.");

            // Normalize a method: these six are written in upper case.
            slots.method = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'POST', 'PUT'].indexOf(upper) >= 0 ? upper : method;
        }

        if(init.signal !== void null)
            slots.signal = init.signal;

        // The headers: the init's, or else a copy of the input's.
        slots.headers = init.headers !== void null
            ? new Headers(init.headers)
            : headersFrom(source ? HEADERS.get(source.headers).list : [], 'request');

        HEADERS.get(slots.headers).guard = 'request';

        if(slots.mode === 'no-cors' && ['GET', 'HEAD', 'POST'].indexOf(slots.method) < 0)
            throw new TypeError(where + ": '" + slots.method + "' is unsupported in no-cors mode.");

        const inputBody = source ? source.body : null
            , hasBody   = (init.body !== void null && init.body !== null) || inputBody !== null;

        if(hasBody && (slots.method === 'GET' || slots.method === 'HEAD'))
            throw new TypeError(where + ": Request with GET/HEAD method cannot have body.");

        if(init.body !== void null && init.body !== null) {
            const extracted = extractBody(init.body, where);

            if(extracted.body.stream !== null && init.duplex === void null)
                throw new TypeError(where + ": RequestInit: duplex option is required when sending a body.");

            if(extracted.type !== null && !slots.headers.has('content-type'))
                HEADERS.get(slots.headers).list.push(['Content-Type', extracted.type]);

            slots.body = extracted.body;
        } else if(inputBody !== null) {
            if(unusable(inputBody))
                throw new TypeError(where + ": Cannot construct a Request with a Request object that has already been used.");

            // The constructor's last steps: the new request takes the input's body, which is then used.
            slots.body = makeBody(inputBody.hex, inputBody.stream);
            inputBody.used = true;
            inputBody.stream = null;
        }

        REQUESTS.set(this, slots);
    }

    get url() /*:string*/ {
        return slotsOf(REQUESTS, this, "Request.url").location.href;
    }

    get body() /*:?ReadableStream*/ {
        const body = slotsOf(REQUESTS, this, "Request.body").body;

        return body === null ? null : bodyStream(body);
    }

    get bodyUsed() /*:boolean*/ {
        return bodyUsed(slotsOf(REQUESTS, this, "Request.bodyUsed").body);
    }

    /**
     * Request.prototype.clone: a copy with headers of its own and the body teed. A
     * TypeError when the body has been used.
     *
     * @returns {Request}
     */
    clone() /*:Request*/ {
        const slots = slotsOf(REQUESTS, this, "Request.clone");

        if(unusable(slots.body))
            throw new TypeError("Request.clone: Body has already been consumed.");

        const copy = Object.create(Request.prototype);

        REQUESTS.set(copy, Object.assign({}, slots, {
            headers: headersFrom(HEADERS.get(slots.headers).list, HEADERS.get(slots.headers).guard)
            , body: cloneBody(slots.body)
        }));

        return copy;
    }
}

/**
 * Puts a class's plain attributes on its prototype, as WebIDL does: an enumerable
 * getter for each, which reads the slot of the same name; and the Body mixin's
 * readers.
 *
 * @param {function} Class
 * @param {WeakMap} table  - the class's slots
 * @param {Object} fixed   - attributes whose value never changes, by name
 * @param {string[]} names - attributes read from the slots
 */
function defineMembers(Class /*:function*/, table /*:WeakMap*/, fixed /*:Object*/, names /*:string[]*/) /*:void*/ {
    const prefix = Class === Request ? "Request." : "Response.";

    slots: for(const name of names) {
        Object.defineProperty(Class.prototype, name, {
            get() {
                return slotsOf(table, this, prefix + name)[name];
            }
            , enumerable: true, configurable: true
        });
    } // :slots

    constants: for(const name of Object.keys(fixed)) {
        Object.defineProperty(Class.prototype, name, {
            get() {
                slotsOf(table, this, prefix + name);

                return fixed[name];
            }
            , enumerable: true, configurable: true
        });
    } // :constants

    readers: for(const name of Object.keys(READERS)) {
        Object.defineProperty(Class.prototype, name, {
            value: function() /*:Promise*/ {
                return consumeOf(table, this, name, prefix + name);
            }
            , writable: true, enumerable: true, configurable: true
        });
    } // :readers

    Object.defineProperty(Class.prototype, 'blob', {
        value: function() /*:Promise*/ {
            return unsupportedOf(table, this, 'Blob', prefix + "blob");
        }
        , writable: true, enumerable: true, configurable: true
    });

    Object.defineProperty(Class.prototype, 'formData', {
        value: function() /*:Promise*/ {
            return unsupportedOf(table, this, 'FormData', prefix + "formData");
        }
        , writable: true, enumerable: true, configurable: true
    });

    Object.defineProperty(Class.prototype, Symbol.toStringTag, { value: Class === Request ? 'Request' : 'Response', configurable: true });
}

defineMembers(Request, REQUESTS, { destination: '', isReloadNavigation: false, isHistoryNavigation: false }, [
    'method', 'headers', 'referrer', 'referrerPolicy', 'mode', 'credentials', 'cache', 'redirect', 'integrity', 'keepalive', 'signal', 'duplex'
]);

/**
 * A Body mixin reader, called on a Request or a Response.
 *
 * @param {WeakMap} table
 * @param {*} object
 * @param {string} reader - a READERS key
 * @param {string} where
 * @returns {Promise}
 */
function consumeOf(table /*:WeakMap*/, object /*:any*/, reader /*:string*/, where /*:string*/) /*:Promise*/ {
    let slots;

    try {
        slots = slotsOf(table, object, where);
    } catch(error) {
        return Promise.reject(error);
    }

    return consume(slots.body, READERS[reader], where);
}

/**
 * blob() and formData(), called on a Request or a Response.
 *
 * @param {WeakMap} table
 * @param {*} object
 * @param {string} what
 * @param {string} where
 * @returns {Promise}
 */
function unsupportedOf(table /*:WeakMap*/, object /*:any*/, what /*:string*/, where /*:string*/) /*:Promise*/ {
    let slots;

    try {
        slots = slotsOf(table, object, where);
    } catch(error) {
        return Promise.reject(error);
    }

    return unsupported(slots.body, what, where);
}

// -- The Response class --

/**
 * Initialize a response: the status, its message and the headers from an init,
 * then the body, which a null body status may not have.
 *
 * @param {object} slots
 * @param {*} init
 * @param {?object} extracted - { body, type }, or null
 * @param {string} where
 */
function initializeResponse(slots /*:object*/, init /*:any*/, extracted /*:?object*/, where /*:string*/) /*:void*/ {
    if(init === null || init === void null)
        init = {};
    else if(typeof init !== 'object' && typeof init !== 'function')
        throw new TypeError(where + ": init must be an object");

    const status     = init.status === void null ? 200 : Number(init.status) & 0xFFFF
        , statusText = init.statusText === void null ? '' : byteString(init.statusText);

    if(status < 200 || status > 599)
        throw new RangeError(where + ": init[\"status\"] must be in the range of 200 to 599, inclusive.");

    if(!REASON_PHRASE.test(statusText))
        throw new TypeError(where + ": Invalid statusText");

    slots.status = status;
    slots.statusText = statusText;

    if(init.headers !== void null)
        fillHeaders(slots.headers, init.headers, where);

    if(extracted !== null) {
        if(NULL_BODY_STATUS.indexOf(status) >= 0)
            throw new TypeError(where + ": Response constructor: Invalid response status code " + status);

        slots.body = extracted.body;

        if(extracted.type !== null && !slots.headers.has('content-type'))
            HEADERS.get(slots.headers).list.push(['Content-Type', extracted.type]);
    }
}

/**
 * A new Response, made from its slots without running the constructor.
 *
 * @param {object} slots
 * @returns {Response}
 */
function responseFrom(slots /*:object*/) /*:Response*/ {
    const response = Object.create(Response.prototype);

    RESPONSES.set(response, Object.assign({
        type: 'default', location: null, redirected: false, status: 200, statusText: '', headers: null, body: null
    }, slots));

    return response;
}

/**
 * Response: what fetch() gives back.
 */
export class Response {
    /**
     * @param {*} body - what Request's body may be, or null
     * @param {*} init - { status, statusText, headers }
     */
    constructor(body /*:any*/ = null, init /*:any*/ = void null) {
        const slots = {
            type: 'default', location: null, redirected: false, status: 200, statusText: ''
            , headers: headersFrom([], 'response'), body: null
        };

        initializeResponse(slots, init, body === null || body === void null ? null : extractBody(body, "Response constructor"), "Response constructor");
        RESPONSES.set(this, slots);
    }

    static error() /*:Response*/ {
        return responseFrom({ type: 'error', status: 0, headers: headersFrom([], 'immutable') });
    }

    static redirect(url /*:any*/, status /*:any*/ = 302) /*:Response*/ {
        const location = locate(url)
            , code     = Number(status) & 0xFFFF;

        if(REDIRECT_STATUS.indexOf(code) < 0)
            throw new RangeError("Response.redirect: Invalid status code " + code);

        return responseFrom({ status: code, headers: headersFrom([['Location', location.href]], 'immutable') });
    }

    /**
     * Response.json: a response whose body is the data's JSON, of the type
     * application/json.
     *
     * @param {*} data
     * @param {Response} [init]
     * @returns {Response}
     */
    static json(data /*:any*/, init /*:any*/ = void null) /*:Response*/ {
        const text = JSON.stringify(data);

        if(text === void null)
            throw new TypeError("Response.json: Value is not JSON serializable");

        const slots = { headers: headersFrom([], 'response') };

        initializeResponse(slots, init, { body: makeBody(utf8Hex(text), null), type: 'application/json' }, "Response.json");

        return responseFrom(slots);
    }

    get url() /*:string*/ {
        const location = slotsOf(RESPONSES, this, "Response.url").location;

        return location === null ? '' : withoutFragment(location.href);
    }

    get ok() /*:boolean*/ {
        const status = slotsOf(RESPONSES, this, "Response.ok").status;

        return status >= 200 && status <= 299;
    }

    get body() /*:?ReadableStream*/ {
        const body = slotsOf(RESPONSES, this, "Response.body").body;

        return body === null ? null : bodyStream(body);
    }

    get bodyUsed() /*:boolean*/ {
        return bodyUsed(slotsOf(RESPONSES, this, "Response.bodyUsed").body);
    }

    /**
     * Response.prototype.clone: a copy with headers of its own and the body teed. A
     * TypeError when the body has been used.
     *
     * @returns {Response}
     */
    clone() /*:Response*/ {
        const slots = slotsOf(RESPONSES, this, "Response.clone");

        if(unusable(slots.body))
            throw new TypeError("Response.clone: Body has already been consumed.");

        return responseFrom(Object.assign({}, slots, {
            headers: headersFrom(HEADERS.get(slots.headers).list, HEADERS.get(slots.headers).guard)
            , body: cloneBody(slots.body)
        }));
    }
}

defineMembers(Response, RESPONSES, {}, ['type', 'redirected', 'status', 'statusText', 'headers']);

// -- The fetch method, and scheme fetch --

/**
 * The TypeError a network error rejects with, as Node words it, with the reason as
 * its cause.
 *
 * @param {string} reason
 * @returns {TypeError}
 */
function networkError(reason /*:string*/) /*:TypeError*/ {
    return new TypeError("fetch failed", { cause: new Error(reason) });
}

/**
 * A response a scheme fetch made: headers that may not change, its URL and type.
 *
 * @param {object} request    - the request's slots
 * @param {number} status
 * @param {string} statusText
 * @param {Array} list        - header pairs
 * @param {?string} hex       - the body, as hex digits, or null for none
 * @returns {Response}
 */
function fetchedResponse(request /*:object*/, status /*:number*/, statusText /*:string*/, list /*:Array*/, hex /*:?string*/) /*:Response*/ {
    return responseFrom({
        type: 'basic', location: request.location, status, statusText
        , headers: headersFrom(list, 'immutable')
        , body: hex === null || request.method === 'HEAD' || NULL_BODY_STATUS.indexOf(status) >= 0 ? null : makeBody(hex, null)
    });
}

/**
 * Scheme fetch, for data:, by the data: URL processor: the media type before the comma, then the body,
 * percent-decoded, and decoded again when the type ends in `;base64`.
 *
 * @param {object} request
 * @returns {Response}
 */
function fetchData(request /*:object*/) /*:Response*/ {
    const text  = withoutFragment(request.location.href).slice(5)
        , comma = text.indexOf(',');

    if(comma < 0)
        throw networkError("a data: URL needs a comma before its data");

    let type  = text.slice(0, comma).replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '')
        , bytes = percentBytes(text.slice(comma + 1));

    const base64 = /;[\t\n\f\r ]*base64[\t\n\f\r ]*$/i.exec(type);

    if(base64) {
        bytes = forgivingBase64(bytes);

        if(bytes === null)
            throw networkError("the data: URL's base64 is not valid");

        type = type.slice(0, base64.index).replace(/[\t\n\f\r ]+$/, '');
    }

    if(type.charAt(0) === ';')
        type = 'text/plain' + type;

    const media = /^([!#$%&'*+\-.^_`|~0-9A-Za-z]+)\/([!#$%&'*+\-.^_`|~0-9A-Za-z]+)[\t\n\f\r ]*(;.*)?$/.exec(type);

    return fetchedResponse(request, 200, 'OK', [['Content-Type', media ? media[1].toLowerCase() + '/' + media[2].toLowerCase() + (media[3] || '').replace(/[\t\n\f\r ]*;[\t\n\f\r ]*/g, ';') : 'text/plain;charset=US-ASCII']], bytesHex(bytes));
}

/**
 * The Infra standard's forgiving-base64 decode, of bytes that should be base64 text.
 *
 * @param {number[]} bytes
 * @returns {?number[]} the decoded bytes, or null when they are not base64
 */
function forgivingBase64(bytes /*:number[]*/) /*:?number[]*/ {
    let text = String.fromCharCode.apply(null, bytes).replace(/[\t\n\f\r ]/g, '');

    if(text.length % 4 === 0)
        text = text.replace(/==?$/, '');

    if(text.length % 4 === 1 || /[^A-Za-z0-9+\/]/.test(text))
        return null;

    const decoded = []
        , ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

    let buffer = 0, bits = 0;

    sextets: for(let index = 0; index < text.length; ++index) {
        buffer = buffer << 6 | ALPHABET.indexOf(text.charAt(index));
        bits += 6;

        if(bits >= 8) {
            bits -= 8;
            decoded.push(buffer >> bits & 0xFF);
        }
    } // :sextets

    return decoded;
}

/**
 * Scheme fetch, for file: — left to the implementation by the standard: a GET or
 * HEAD of a file reads it whole, with its size and a Content-Type by its extension.
 *
 * @param {object} request
 * @returns {Response}
 */
function fetchFile(request /*:object*/) /*:Response*/ {
    const files = new ActiveXObject("Scripting.FileSystemObject")
        , path  = request.location.path;

    if(request.method !== 'GET' && request.method !== 'HEAD')
        throw networkError("a file: URL can be fetched with GET or HEAD only, not " + request.method);

    if(!files.FileExists(path))
        throw networkError(files.FolderExists(path) ? path + " is a folder" : "no file " + path);

    const stream = new ActiveXObject("ADODB.Stream");

    let hex = '';

    stream.Type = 1; // adTypeBinary
    stream.Open();

    try {
        stream.LoadFromFile(path);

        if(stream.Size > 0)
            hex = variantHex(stream.Read());
    } catch(error) {
        throw networkError(path + " could not be read: " + error.message);
    } finally {
        stream.Close();
    }

    const extension = /\.([^.\\]+)$/.exec(path);

    return fetchedResponse(request, 200, 'OK', [
        ['Content-Length', String(hex.length / 2)]
        , ['Content-Type', (extension && MEDIA_TYPES[extension[1].toLowerCase()]) || 'application/octet-stream']
    ], hex);
}

/**
 * Scheme fetch, for http: and https:, through WinHttp, asked every few
 * milliseconds whether its answer has come, so that timers and other fetches run
 * meanwhile. WinHttp follows redirects itself when the request's redirect mode is
 * "follow"; otherwise a redirect is the response, which "error" turns into a
 * network error and "manual" into an opaque-redirect response, as HTTP-redirect fetch does.
 *
 * @param {object} request
 * @param {?string} hex     - the body to send, as hex digits
 * @param {function} settle - called once, with (error) or (null, response)
 */
function fetchHTTP(request /*:object*/, hex /*:?string*/, settle /*:function*/) /*:void*/ {
    const url  = withoutFragment(request.location.href)
        , list = HEADERS.get(request.headers).list;

    let http = null
        , timer = null
        , settled = false;

    /**
     * Settles the fetch, once: stops the timer, then hands on the error or the
     * response.
     *
     * @param {*} error
     * @param {*} response
     */
    const finish = (error, response) => {
        if(settled)
            return;

        settled = true;

        if(timer !== null)
            clearTimeout(timer);

        settle(error, response);
    };

    try {
        http = new ActiveXObject("WinHttp.WinHttpRequest.5.1");
        http.Open(request.method, url, true);
        http.Option(WINHTTP_REDIRECTS) = request.redirect === 'follow';

        // Fetch: a request without Accept accepts anything.
        if(!request.headers.has('accept'))
            http.SetRequestHeader('Accept', '*/*');

        list: for(const [name, value] of list)
            http.SetRequestHeader(name, value);

        if(hex === null || hex === '')
            http.Send();
        else
            http.Send(hexVariant(hex));
    } catch(error) {
        finish(networkError(error.message));

        return;
    }

    const signal = request.signal;

    if(signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', () => {
            try {
                http.Abort();
            } catch(ignored) {
                /* INTENTIONALLY LEFT BLANK */
            }

            finish(signal.reason);
        })
    }

    /**
     * Checks, without waiting, whether the request has its answer. A network error
     * ends the fetch, and no answer yet checks again later.
     */
    const poll = () => {
        timer = null;

        let done;

        try {
            done = http.WaitForResponse(0);
        } catch(error) {
            finish(networkError(error.message));

            return;
        }

        if(!done) {
            timer = setTimeout(poll, POLL_INTERVAL);

            return;
        }

        try {
            finish(null, httpResponse(request, http));
        } catch(error) {
            finish(error);
        }
    };

    timer = setTimeout(poll, 0);
}

/**
 * The response WinHttp received, as a Response.
 *
 * @param {object} request
 * @param {object} http - the WinHttpRequest
 * @returns {Response}
 */
function httpResponse(request /*:object*/, http /*:object*/) /*:Response*/ {
    const status = http.Status
        , list   = [];

    if(REDIRECT_STATUS.indexOf(status) >= 0 && request.redirect === 'error')
        throw networkError("unexpected redirect");

    if(REDIRECT_STATUS.indexOf(status) >= 0 && request.redirect === 'manual')
        return responseFrom({ type: 'opaqueredirect', location: request.location, status: 0, headers: headersFrom([], 'immutable') });

    lines: for(const line of String(http.GetAllResponseHeaders()).split(/\r?\n/)) {
        const colon = line.indexOf(':');

        if(colon > 0)
            list.push([line.slice(0, colon), line.slice(colon + 1).replace(HTTP_WHITESPACE, '')]);
    } // :lines

    const response = fetchedResponse(request, status, String(http.StatusText), list, NULL_BODY_STATUS.indexOf(status) >= 0 || request.method === 'HEAD' ? null : variantHex(http.ResponseBody))
        , slots    = RESPONSES.get(response)
        , ended    = String(http.Option(WINHTTP_URL));

    if(ended !== withoutFragment(request.location.href)) {
        const location = parseLocation(ended);

        if(location !== null) {
            slots.location = location;
            slots.redirected = true;
        }
    }

    return response;
}

/**
 * fetch(): asks for a resource, and gives a promise of its response.
 *
 * For experienced developers:
 * the promise settles in a later task, as the standard's "in parallel" fetch does:
 * a file is read, and an http answer collected, from a timer. A network error
 * rejects with `TypeError: fetch failed`, whose cause says what went wrong.
 *
 * @param {*} input - a URL, a path, or a Request
 * @param {*} init  - a RequestInit
 * @returns {Promise}
 */
export function fetch(input /*:any*/, init /*:any*/ = void null) /*:Promise*/ {
    return new Promise((resolve, reject) => {
        let request;

        try {
            request = REQUESTS.get(new Request(input, init));
        } catch(error) {
            reject(error);

            return;
        }

        if(request.signal && request.signal.aborted) {
            reject(request.signal.reason);

            return;
        }

        const settle = (error, response) => error ? reject(error) : resolve(response);

        bodyHex(request.body).then((hex) => {
            const scheme = request.location.scheme;

            if(scheme === 'http' || scheme === 'https') {
                fetchHTTP(request, hex, settle);

                return;
            }

            setTimeout(() => {
                if(request.signal && request.signal.aborted) {
                    reject(request.signal.reason);

                    return;
                }

                try {
                    if(scheme === 'file')
                        resolve(fetchFile(request));
                    else if(scheme === 'data')
                        resolve(fetchData(request));
                    else
                        reject(networkError("the " + scheme + ": scheme is not fetched here"));
                } catch(error) {
                    reject(error);
                }
            }, 0);
        }, reject);
    });
}

// Installed where the host has none of its own.
const INSTALLED = { fetch, Headers, Request, Response, ReadableStream };

install: for(const name of Object.keys(INSTALLED))
    if(typeof globalThis[name] !== 'function')
        Object.defineProperty(globalThis, name, { value: INSTALLED[name], writable: true, enumerable: false, configurable: true });
