// @wsh-only
// crypto.subtle where Node differs from the Web Cryptography API: HMAC keys whose
// length is not a whole number of bytes, a JWK's data that is bytes, the order of a
// dictionary's members, ASCII case-insensitive names, and wrapped JWKs.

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

    // §14.3.11: a JWK is wrapped as its JSON, in UTF-8, its members in Web IDL's order.
    const wrapping = await subtle.importKey('raw', new Uint8Array(16).fill(2), 'AES-GCM', false, ['wrapKey', 'decrypt'])
        , iv       = new Uint8Array(12)
        , sealed   = await subtle.wrapKey('jwk', key, wrapping, { name: 'AES-GCM', iv });

    console.log('a wrapped jwk:', String.fromCharCode(...new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, wrapping, sealed))));

    // §14.3.12's "parse a JWK": JSON.parse's SyntaxError, and a DataError without "kty".
    const unwrapping = await subtle.importKey('raw', new Uint8Array(16).fill(2), 'AES-CBC', false, ['encrypt', 'unwrapKey'])
        , text       = (json) => subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, unwrapping, new Uint8Array(Array.from(json, (character) => character.charCodeAt(0))));

    await attempt('unwrap JSON that is not', async () => subtle.unwrapKey('jwk', await text('{"kty":'), unwrapping, { name: 'AES-CBC', iv: new Uint8Array(16) }, 'AES-GCM', true, ['encrypt']));
    await attempt('unwrap a jwk without kty', async () => subtle.unwrapKey('jwk', await text('{"k":"AAAAAAAAAAAAAAAAAAAAAA"}'), unwrapping, { name: 'AES-CBC', iv: new Uint8Array(16) }, 'AES-GCM', true, ['encrypt']));
    await attempt('unwrap a jwk', async () => (await subtle.unwrapKey('jwk', await text('{"kty":"oct","k":"AAAAAAAAAAAAAAAAAAAAAA"}'), unwrapping, { name: 'AES-CBC', iv: new Uint8Array(16) }, 'AES-GCM', true, ['encrypt'])).algorithm.length);

    // RFC 3394 wraps at least two 64-bit blocks.
    const kw = await subtle.importKey('raw', new Uint8Array(16), 'AES-KW', false, ['wrapKey']);

    await attempt('AES-KW of a 64-bit key', async () => subtle.wrapKey('raw', await subtle.importKey('raw', new Uint8Array(8), { name: 'HMAC', hash: 'SHA-1' }, true, ['sign']), kw, 'AES-KW'));
    await attempt('AES-KW of a 40-bit key', async () => subtle.wrapKey('raw', await subtle.importKey('raw', new Uint8Array(5), { name: 'HMAC', hash: 'SHA-1' }, true, ['sign']), kw, 'AES-KW'));
    console.log('AES members:', Object.keys((await subtle.generateKey({ name: 'AES-CTR', length: 128 }, true, ['encrypt'])).algorithm).join(','));

    // The rest of an operation runs in a task of its own, after the promise callbacks
    // already waiting.
    const order = [];

    const done = subtle.digest('SHA-1', new Uint8Array(0)).then(() => order.push('digest'));

    Promise.resolve().then(() => order.push('a promise callback'));
    await done;
    console.log('order:', order.join(', '));
}

main();
