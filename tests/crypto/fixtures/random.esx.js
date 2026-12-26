// crypto.getRandomValues and crypto.randomUUID (Web Cryptography §10.1). The values
// are random, so what is printed is what must hold for any of them.

function attempt(label, run) {
    try {
        console.log(label, '->', run());
    } catch(error) {
        // A DOMException's code is the standard's; Node gives its TypeErrors codes of its own.
        console.log(label, '->', error.name, error instanceof DOMException ? error.code : '');
    }
}

// Every integer typed array is filled and handed back; its length stays.
for(const Type of [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, BigInt64Array, BigUint64Array]) {
    const array = new Type(8)
        , same  = crypto.getRandomValues(array) === array;

    // A value is read as text, since baseline's BigInts do not compare with numbers (D5).
    console.log(Type.name, 'filled:', same, array.length, array.some((value) => String(value) !== '0'));
}

// Only the view's own bytes change.
const buffer = new ArrayBuffer(16)
    , view   = new Uint8Array(buffer, 4, 8);

crypto.getRandomValues(view);
console.log('outside the view:', Array.from(new Uint8Array(buffer, 0, 4)).concat(Array.from(new Uint8Array(buffer, 12, 4))).join(','));

// Other types: not an integer typed array.
attempt('Float32Array', () => crypto.getRandomValues(new Float32Array(2)));
attempt('Float64Array', () => crypto.getRandomValues(new Float64Array(2)));
attempt('DataView', () => crypto.getRandomValues(new DataView(new ArrayBuffer(2))));

// The quota: 65536 bytes is allowed, one more is not.
attempt('65536 bytes', () => crypto.getRandomValues(new Uint8Array(65536)).length);
attempt('65537 bytes', () => crypto.getRandomValues(new Uint8Array(65537)).length);
attempt('16385 Uint32 values', () => crypto.getRandomValues(new Uint32Array(16385)).length);
attempt('an empty array', () => crypto.getRandomValues(new Uint8Array(0)).length);

// Every byte value comes up among 65536 random bytes, about 256 times each.
const counts = new Array(256).fill(0);

for(const byte of crypto.getRandomValues(new Uint8Array(65536)))
    ++counts[byte];

console.log('every byte value seen:', counts.every((count) => count > 150 && count < 380));

// UUIDs: version 4, the RFC 4122 variant, lower-case, and different each time.
const FORM  = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    , uuids = [];

for(let count = 0; count < 200; ++count)
    uuids.push(crypto.randomUUID());

console.log('UUIDs in form:', uuids.every((uuid) => FORM.test(uuid)), 'all different:', new Set(uuids).size === uuids.length);
console.log('variants seen:', [...new Set(uuids.map((uuid) => uuid.charAt(19)))].sort().join(''));

// The interface.
console.log('class string:', Object.prototype.toString.call(crypto));
attempt('new Crypto()', () => new Crypto());
attempt('getRandomValues on another object', () => Crypto.prototype.getRandomValues.call({}, new Uint8Array(1)));
