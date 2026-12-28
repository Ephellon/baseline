// TextDecoder (Encoding Standard §7.2): labels, the UTF-8, UTF-16, windows-1252 and
// x-user-defined decoders, byte order marks, fatal mode and streams. Every string is
// printed as its code units in hex, so the output stays ASCII.

function attempt(label, run) {
    try {
        console.log(label, '->', run());
    } catch(error) {
        console.log(label, '->', error.name);
    }
}

const units = (text) => Array.from(text, (character) => Array.from({ length: character.length }, (unused, index) => character.charCodeAt(index).toString(16)).join('+')).join(' ');

const decode = (label, bytes, options) => units(new TextDecoder(label, options).decode(new Uint8Array(bytes)));

// Labels: case and ASCII whitespace around them do not matter (§4.2).
for(const label of ['utf-8', 'UTF8', ' unicode-1-1-utf-8\n', 'utf-16', 'UTF-16LE', 'ucs-2', 'utf-16be', 'unicodeFFFE', 'latin1', 'ASCII', 'iso-8859-1', 'us-ascii', 'windows-1252', 'x-user-defined'])
    console.log(JSON.stringify(label), '->', new TextDecoder(label).encoding);

console.log('no label:', new TextDecoder().encoding, 'undefined:', new TextDecoder(void null).encoding);
attempt('a label for no encoding', () => new TextDecoder('utf-9'));
attempt('the replacement label', () => new TextDecoder('iso-2022-kr'));
attempt('null, as "null"', () => new TextDecoder(null));
attempt('options that are a string', () => new TextDecoder('utf-8', 'fatal'));

// UTF-8 (§8.1.1): each byte that cannot start or go on a character is U+FFFD; a
// byte that breaks a sequence off starts what follows.
const UTF8 = [
    ['ASCII', [0x48, 0x69]]
    , ['two, three and four bytes', [0xC3, 0xA9, 0xE2, 0x82, 0xAC, 0xF0, 0x9F, 0x98, 0x80]]
    , ['a stray continuation', [0x80, 0x41]]
    , ['C0 and C1, overlong', [0xC0, 0x80, 0xC1, 0xBF]]
    , ['E0 overlong', [0xE0, 0x80, 0x80]]
    , ['ED, a surrogate', [0xED, 0xA0, 0x80]]
    , ['F0 overlong', [0xF0, 0x80, 0x80, 0x80]]
    , ['F4 past U+10FFFF', [0xF4, 0x90, 0x80, 0x80]]
    , ['F5 and FF', [0xF5, 0xFF]]
    , ['broken off by ASCII', [0xE2, 0x82, 0x41]]
    , ['cut short at the end', [0x41, 0xF0, 0x9F, 0x98]]
    , ['the largest', [0xF4, 0x8F, 0xBF, 0xBF]]
];

for(const [label, bytes] of UTF8)
    console.log('utf-8', label + ':', decode('utf-8', bytes));

// Byte order marks: dropped at the start, unless ignoreBOM; kept anywhere else.
console.log('utf-8 BOM:', decode('utf-8', [0xEF, 0xBB, 0xBF, 0x41]), 'kept:', decode('utf-8', [0xEF, 0xBB, 0xBF, 0x41], { ignoreBOM: true }), 'second:', decode('utf-8', [0xEF, 0xBB, 0xBF, 0xEF, 0xBB, 0xBF]));
console.log('utf-16le BOM:', decode('utf-16le', [0xFF, 0xFE, 0x41, 0x00]), 'utf-16be BOM:', decode('utf-16be', [0xFE, 0xFF, 0x00, 0x41]), 'the other order:', decode('utf-16le', [0xFE, 0xFF, 0x41, 0x00]));
console.log('windows-1252 keeps it:', decode('windows-1252', [0xEF, 0xBB, 0xBF]));

// UTF-16 (§14.2.1).
const UTF16 = [
    ['a pair', [0x3D, 0xD8, 0x00, 0xDE]]
    , ['a lone lead, then a letter', [0x00, 0xD8, 0x41, 0x00]]
    , ['a lone trail', [0x00, 0xDC, 0x41, 0x00]]
    , ['two leads, then a trail', [0x00, 0xD8, 0x00, 0xD8, 0x00, 0xDC]]
    , ['an odd byte at the end', [0x41, 0x00, 0x42]]
    , ['a lead at the end', [0x41, 0x00, 0x00, 0xD8]]
];

for(const [label, bytes] of UTF16) {
    console.log('utf-16le', label + ':', decode('utf-16le', bytes));
    console.log('utf-16be', label + ':', decode('utf-16be', bytes.map((unused, index) => bytes[(index ^ 1) < bytes.length ? index ^ 1 : index])));
}

// windows-1252 and x-user-defined: every byte is a character.
const high = Array.from({ length: 128 }, (unused, index) => 0x80 + index);

console.log('windows-1252 80-FF:', decode('windows-1252', high));
console.log('x-user-defined:', decode('x-user-defined', [0x41, 0x80, 0xFF]));

// Fatal mode: an error is a TypeError, and the next call starts afresh.
const fatal = new TextDecoder('utf-8', { fatal: true });

console.log('fatal:', fatal.fatal, 'ignoreBOM:', fatal.ignoreBOM, 'by default:', new TextDecoder().fatal, new TextDecoder().ignoreBOM);
attempt('fatal, a bad byte', () => fatal.decode(new Uint8Array([0x41, 0xFF])));
attempt('fatal, cut short', () => fatal.decode(new Uint8Array([0xE2, 0x82])));
attempt('fatal, after an error', () => units(fatal.decode(new Uint8Array([0x82, 0x41]).subarray(1))));
attempt('fatal, cut short in a stream', () => units(fatal.decode(new Uint8Array([0xE2, 0x82]), { stream: true })));
attempt('fatal, the end of that stream', () => fatal.decode());
attempt('fatal utf-16, an odd byte', () => new TextDecoder('utf-16le', { fatal: true }).decode(new Uint8Array([0x41])));
attempt('fatal utf-16, a lone trail', () => new TextDecoder('utf-16be', { fatal: true }).decode(new Uint8Array([0xDC, 0x00])));

// Streams: split anywhere, the text comes out the same; at the end, what is left
// unfinished is U+FFFD.
const text = [0xEF, 0xBB, 0xBF, 0x61, 0xC3, 0xA9, 0xE2, 0x82, 0xAC, 0xF0, 0x9F, 0x98, 0x80, 0x7A]
    , whole = units(new TextDecoder().decode(new Uint8Array(text)))
    , splits = [];

for(let cut = 0; cut <= text.length; ++cut) {
    const decoder = new TextDecoder()
        , pieces = decoder.decode(new Uint8Array(text.slice(0, cut)), { stream: true }) + decoder.decode(new Uint8Array(text.slice(cut)));

    splits.push(units(pieces) === whole);
}

console.log('utf-8 split anywhere:', whole, splits.every(Boolean));

const sixteen = [0xFF, 0xFE, 0x61, 0x00, 0x3D, 0xD8, 0x00, 0xDE, 0x7A, 0x00]
    , whole16 = units(new TextDecoder('utf-16le').decode(new Uint8Array(sixteen)))
    , splits16 = [];

for(let cut = 0; cut <= sixteen.length; ++cut) {
    const decoder = new TextDecoder('utf-16le')
        , pieces = decoder.decode(new Uint8Array(sixteen.slice(0, cut)), { stream: true }) + decoder.decode(new Uint8Array(sixteen.slice(cut)));

    splits16.push(units(pieces) === whole16);
}

console.log('utf-16le split anywhere:', whole16, splits16.every(Boolean));

const streaming = new TextDecoder();

console.log('a stream left unfinished:', units(streaming.decode(new Uint8Array([0x41, 0xF0, 0x9F]), { stream: true })), '/', units(streaming.decode()), '/ then afresh:', units(streaming.decode(new Uint8Array([0x98, 0x80]))));
console.log('a BOM after the first chunk stays:', units(((decoder) => decoder.decode(new Uint8Array([0x41]), { stream: true }) + decoder.decode(new Uint8Array([0xEF, 0xBB, 0xBF])))(new TextDecoder())));
console.log('a BOM split over chunks goes:', units(((decoder) => decoder.decode(new Uint8Array([0xEF, 0xBB]), { stream: true }) + decoder.decode(new Uint8Array([0xBF, 0x42])))(new TextDecoder())));

// Inputs: an ArrayBuffer, a DataView, a wider typed array, and a view inside a
// buffer, which gives only its own bytes.
const buffer = new Uint8Array([0x30, 0x31, 0x32, 0x33, 0x34, 0x35]).buffer;

console.log('ArrayBuffer:', units(new TextDecoder().decode(buffer)));
console.log('DataView:', units(new TextDecoder().decode(new DataView(buffer, 1, 2))));
console.log('Uint16Array:', units(new TextDecoder().decode(new Uint16Array(buffer, 2, 2))));
console.log('no input:', JSON.stringify(new TextDecoder().decode()), 'undefined:', JSON.stringify(new TextDecoder().decode(void null)));
attempt('null', () => new TextDecoder().decode(null));
attempt('a number', () => new TextDecoder().decode(5));
attempt('a plain array', () => new TextDecoder().decode([0x41]));
attempt('options that are a number', () => new TextDecoder().decode(new Uint8Array(1), 5));

// The interface.
console.log('class string:', Object.prototype.toString.call(new TextDecoder()));
console.log('members:', Object.keys(TextDecoder.prototype).sort().join(','));
attempt('called without new', () => TextDecoder());
attempt('decode on another object', () => TextDecoder.prototype.decode.call({}));
attempt('encoding of another object', () => Object.getOwnPropertyDescriptor(TextDecoder.prototype, 'encoding').get.call({}));
