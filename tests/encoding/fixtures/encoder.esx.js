// TextEncoder (Encoding Standard §7.4): encode() and encodeInto(), in UTF-8. Every
// string is printed as its code units in hex, so the output stays ASCII.

function attempt(label, run) {
    try {
        console.log(label, '->', run());
    } catch(error) {
        console.log(label, '->', error.name);
    }
}

const encoder = new TextEncoder();

const bytes = (array) => Array.from(array, (byte) => byte.toString(16)).join(' ');

// One character of each length, a pair of surrogates, and lone surrogates, which
// become U+FFFD.
for(const [label, text] of [['empty', ''], ['ASCII', 'Hello'], ['two bytes', 'é߿'], ['three bytes', 'ࠀ€￿'], ['four bytes', '😀􏿿'], ['a lone lead', 'a\uD800b'], ['a lone trail', '\uDC00'], ['a lead at the end', 'x\uDBFF'], ['two leads', '\uD800𐀀']])
    console.log(label + ':', bytes(encoder.encode(text)));

// encode() takes any value, as a string; undefined is "".
console.log('no argument:', encoder.encode().length, 'undefined:', encoder.encode(void null).length);
console.log('null:', bytes(encoder.encode(null)), 'a number:', bytes(encoder.encode(12.5)));
console.log('a fresh array each time:', encoder.encode('a') !== encoder.encode('a'), encoder.encode('a') instanceof Uint8Array);

// encodeInto() writes whole characters only, from the start, and says how far it got.
const target = 'aé€😀b';

for(const size of [0, 1, 2, 3, 5, 6, 9, 10, 12]) {
    const destination = new Uint8Array(size).fill(0xEE)
        , { read, written } = encoder.encodeInto(target, destination);

    console.log('into ' + size + ':', 'read', read, 'written', written, bytes(destination));
}

// A view that starts inside its buffer writes there only.
const buffer = new ArrayBuffer(8)
    , inner  = new Uint8Array(buffer, 2, 4);

console.log('into a view:', JSON.stringify(encoder.encodeInto('xyz', inner)), bytes(new Uint8Array(buffer)));
console.log('a lone surrogate into:', JSON.stringify(encoder.encodeInto('\uD800', new Uint8Array(3))));

attempt('into an Int8Array', () => encoder.encodeInto('a', new Int8Array(2)));
attempt('into a plain array', () => encoder.encodeInto('a', [0, 0]));
attempt('into nothing', () => encoder.encodeInto('a'));

// The interface.
console.log('encoding:', encoder.encoding);
console.log('class string:', Object.prototype.toString.call(encoder));
console.log('members:', Object.keys(TextEncoder.prototype).sort().join(','));
attempt('called without new', () => TextEncoder());
attempt('encode on another object', () => TextEncoder.prototype.encode.call({}, 'a'));
attempt('encoding of another object', () => Object.getOwnPropertyDescriptor(TextEncoder.prototype, 'encoding').get.call({}));
