// Uint8Array to and from base64 and hex (ES2026): both alphabets, padding,
// white space, each lastChunkHandling, decoding into an existing array (which
// stops before a chunk that would not fit, and keeps what it wrote before an
// error), and the type checks. Node 24 has none of it, so base64-hex.ref.js
// states the expected lines.

const hex = (array) => Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');

const attempt = (action) => {
    try {
        return hex(action());
    } catch(error) {
        return error.constructor.name;
    }
};

// Decoding.
log(hex(Uint8Array.fromBase64('SGVsbG8gd29ybGQ=')), hex(Uint8Array.fromBase64(' SGVs\tbG8\n')), hex(Uint8Array.fromBase64('-_8', { alphabet: 'base64url' })), hex(Uint8Array.fromBase64('')), Uint8Array.fromBase64('AAAA') instanceof Uint8Array);

// lastChunkHandling.
for(const input of ['QQ', 'QQ==', 'QR==', 'QQ=', 'Q', 'QQ==QQ', '=', 'QQ==\n ', 'QUJD', 'QU@D', '+/8=', 'QQ=\t='])
    log(JSON.stringify(input), attempt(() => Uint8Array.fromBase64(input)), attempt(() => Uint8Array.fromBase64(input, { lastChunkHandling: 'strict' })), attempt(() => Uint8Array.fromBase64(input, { lastChunkHandling: 'stop-before-partial' })));

log(attempt(() => Uint8Array.fromBase64('+/8=', { alphabet: 'base64url' })), attempt(() => Uint8Array.fromBase64('-_8=')));

// Encoding.
const data = new Uint8Array([251, 255, 0, 1]);

log(data.toBase64(), data.toBase64({ alphabet: 'base64url' }), data.toBase64({ omitPadding: true }), data.subarray(0, 3).toBase64(), data.subarray(0, 2).toBase64({ alphabet: 'base64url', omitPadding: true }), new Uint8Array(0).toBase64(), data.toHex(), new Uint8Array(0).toHex());

// Hex.
log(hex(Uint8Array.fromHex('00ffAa')), attempt(() => Uint8Array.fromHex('abc')), attempt(() => Uint8Array.fromHex('zz')), hex(Uint8Array.fromHex('')));

// Decoding into an existing array.
const into = new Uint8Array(4);

log(JSON.stringify(into.setFromBase64('AQIDBAUG')), hex(into), JSON.stringify(new Uint8Array(6).setFromBase64('AQID BA==')), JSON.stringify(new Uint8Array(1).setFromBase64('AQ', { lastChunkHandling: 'stop-before-partial' })));
log(JSON.stringify(new Uint8Array(3).setFromHex('01020304')), JSON.stringify(new Uint8Array(4).subarray(1).setFromHex('ff')));

const partial = new Uint8Array(5)
    , partialHex = new Uint8Array(4);

log(attempt(() => partial.setFromBase64('AQID@')), hex(partial), attempt(() => partialHex.setFromHex('0102zz')), hex(partialHex));

const errors = [];

for(const action of [
    () => Uint8Array.fromBase64(1)
    , () => Uint8Array.fromBase64('', 3)
    , () => Uint8Array.fromBase64('', { alphabet: 'base32' })
    , () => Uint8Array.fromBase64('', { lastChunkHandling: 'lenient' })
    , () => Uint8Array.fromHex(12)
    , () => Uint8Array.prototype.toBase64.call(new Int8Array(1))
    , () => Uint8Array.prototype.toHex.call(new Uint8ClampedArray(1))
    , () => Uint8Array.prototype.setFromHex.call([], '00')
    , () => new Uint8Array(1).toBase64(null)
    , () => new Uint8Array(1).setFromBase64(5)
])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join(), Uint8Array.fromBase64.length, Uint8Array.fromHex.length, Uint8Array.prototype.toBase64.length, Uint8Array.prototype.setFromBase64.length, typeof Int8Array.fromBase64);
