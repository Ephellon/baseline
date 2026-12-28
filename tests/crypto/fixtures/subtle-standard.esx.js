// @wsh-only
// crypto.subtle where Node differs from the Web Cryptography API: HMAC keys whose
// length is not a whole number of bytes, a JWK's data that is bytes, the order of a
// dictionary's members, ASCII case-insensitive names, and the algorithms not here.

const subtle = crypto.subtle;

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => (byte < 16 ? '0' : '') + byte.toString(16)).join('');

async function attempt(label, run) {
    try {
        const value = await run();

        console.log(label, '->', value instanceof ArrayBuffer ? hex(value) : value);
    } catch(error) {
        console.log(label, '->', error.name);
    }
}

async function main() {
    // §31.6.4: a length may cut up to 7 bits off the key; the bits past it are cleared.
    const cut = await subtle.importKey('raw', new Uint8Array(32).fill(0xFF), { name: 'HMAC', hash: 'SHA-256', length: 255 }, true, ['sign']);

    console.log('length 255:', cut.algorithm.length, hex(await subtle.exportKey('raw', cut)).slice(-4));

    const seven = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-1', length: 7 }, true, ['sign'])
        , bits  = new Uint8Array(await subtle.exportKey('raw', seven));

    console.log('generated with 7 bits:', seven.algorithm.length, bits.length, 'last bit clear:', (bits[0] & 1) === 0);

    // §14.3.9: "jwk" wants a JsonWebKey, so bytes are a TypeError (Node: DataError).
    await attempt('a jwk given as bytes', () => subtle.importKey('jwk', new Uint8Array(4), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));

    // Web IDL lists a dictionary's members the base dictionary's first, each by name.
    const key = await subtle.importKey('raw', new Uint8Array(16).fill(1), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);

    console.log('algorithm members:', Object.keys(key.algorithm).join(','), 'jwk members:', Object.keys(await subtle.exportKey('jwk', key)).join(','));

    // §18.4.4: a name matches ignoring ASCII case only.
    await attempt('a long s in SHA-1', () => subtle.digest('ſha-1', new Uint8Array(0)));

    // Web IDL converts the arguments first, so bad data wins over a bad name.
    await attempt('a bad name and bad data', () => subtle.digest('MD5', 'abc'));
    await attempt('digest called on another object', () => SubtleCrypto.prototype.digest.call({}, 'SHA-1', new Uint8Array(0)));
    console.log('rejected, not thrown:', SubtleCrypto.prototype.digest.call({}, 'SHA-1', new Uint8Array(0)).catch(() => null) instanceof Promise);

    // No algorithm here encrypts or wraps keys yet.
    await attempt('encrypt with AES-GCM', () => subtle.encrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, key, new Uint8Array(4)));
    await attempt('decrypt with AES-CBC', () => subtle.decrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key, new Uint8Array(16)));
    await attempt('wrapKey with AES-KW', () => subtle.wrapKey('raw', key, key, 'AES-KW'));
    await attempt('unwrapKey with AES-KW', () => subtle.unwrapKey('raw', new Uint8Array(24), key, 'AES-KW', { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('import an AES key', () => subtle.importKey('raw', new Uint8Array(16), 'AES-GCM', true, ['encrypt']));

    // The rest of an operation runs in a task of its own, after the promise callbacks
    // already waiting.
    const order = [];

    const done = subtle.digest('SHA-1', new Uint8Array(0)).then(() => order.push('digest'));

    Promise.resolve().then(() => order.push('a promise callback'));
    await done;
    console.log('order:', order.join(', '));
}

main();
