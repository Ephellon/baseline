// crypto.subtle (Web Cryptography §14): digest, HMAC keys with sign and verify,
// PBKDF2 and HKDF, against the RFCs' test vectors where they give one. Each result
// is printed as hex, and each object with its keys sorted, since Node lists a
// dictionary's members in an order of its own.

const subtle = crypto.subtle;

const bytes = (text) => new Uint8Array(Array.from(text, (character) => character.charCodeAt(0)));

const range = (length, first) => new Uint8Array(Array.from({ length }, (unused, index) => first + index & 0xFF));

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => (byte < 16 ? '0' : '') + byte.toString(16)).join('');

// An object's JSON with its keys sorted, at every depth.
const sorted = (value) => JSON.stringify(value, (key, member) => member !== null && typeof member === 'object' && !Array.isArray(member) ? Object.fromEntries(Object.keys(member).sort().map((name) => [name, member[name]])) : member);

async function attempt(label, run) {
    try {
        const value = await run();

        console.log(label, '->', value instanceof ArrayBuffer ? hex(value) : value);
    } catch(error) {
        console.log(label, '->', error.name);
    }
}

async function main() {
    // digest (§32): FIPS 180-4's "abc" examples, an empty message, and a long one.
    for(const name of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        await attempt(name + ' of "abc"', () => subtle.digest(name, bytes('abc')));
        await attempt(name + ' of nothing', () => subtle.digest(name, new Uint8Array(0)));
        await attempt(name + ' of 1000 bytes', () => subtle.digest(name, range(1000, 7)));
    }

    await attempt('a name in other cases', () => subtle.digest({ name: 'sHa-256' }, bytes('abc')));
    await attempt('an ArrayBuffer', () => subtle.digest('SHA-1', bytes('abc').buffer));
    await attempt('a DataView', () => subtle.digest('SHA-1', new DataView(bytes('xabcx').buffer, 1, 3)));
    await attempt('a Uint16Array', () => subtle.digest('SHA-1', new Uint16Array(bytes('abcd').buffer)));
    await attempt('MD5', () => subtle.digest('MD5', bytes('abc')));
    await attempt('a number for a name', () => subtle.digest(5, bytes('abc')));
    await attempt('no name', () => subtle.digest({}, bytes('abc')));
    await attempt('a string for data', () => subtle.digest('SHA-1', 'abc'));
    await attempt('no data', () => subtle.digest('SHA-1'));
    console.log('a promise:', subtle.digest('SHA-1', bytes('')) instanceof Promise, 'rejected, not thrown:', subtle.digest('MD5', bytes('')).catch(() => 'caught') instanceof Promise);

    // HMAC (§31): RFC 4231's test case 2, with each hash.
    const jefe = bytes('Jefe')
        , want = bytes('what do ya want for nothing?');

    for(const name of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        const key = await subtle.importKey('raw', jefe, { name: 'HMAC', hash: name }, true, ['verify', 'sign', 'sign']);

        await attempt('HMAC ' + name, () => subtle.sign('HMAC', key, want));
    }

    const key = await subtle.importKey('raw', range(32, 1), { name: 'hmac', hash: { name: 'sha-256' } }, true, ['sign', 'verify'])
        , mac = await subtle.sign({ name: 'HMAC' }, key, bytes('message'));

    console.log('key:', key.type, key.extractable, sorted(key.algorithm), JSON.stringify(key.usages), Object.prototype.toString.call(key));
    console.log('the same algorithm and usages each time:', key.algorithm === key.algorithm, key.usages === key.usages);
    await attempt('verify', () => subtle.verify('HMAC', key, mac, bytes('message')));
    await attempt('verify another message', () => subtle.verify('HMAC', key, mac, bytes('massage')));
    await attempt('verify a short MAC', () => subtle.verify('HMAC', key, mac.slice(0, 31), bytes('message')));
    await attempt('export raw', () => subtle.exportKey('raw', key));
    await attempt('export jwk', async () => sorted(await subtle.exportKey('jwk', key)));

    const jwk = await subtle.exportKey('jwk', key);

    await attempt('import the jwk back', async () => hex(await subtle.sign('HMAC', await subtle.importKey('jwk', jwk, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), bytes('message'))) === hex(mac));
    await attempt('a jwk of another kty', () => subtle.importKey('jwk', { kty: 'RSA', k: jwk.k }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('a jwk for another hash', () => subtle.importKey('jwk', jwk, { name: 'HMAC', hash: 'SHA-1' }, true, ['sign']));
    await attempt('a jwk whose key_ops leave out a usage', () => subtle.importKey('jwk', { kty: 'oct', k: jwk.k, key_ops: ['sign'] }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']));
    await attempt('a jwk not extractable, imported extractable', () => subtle.importKey('jwk', { kty: 'oct', k: jwk.k, ext: false }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('a jwk whose use is "enc"', () => subtle.importKey('jwk', { kty: 'oct', k: jwk.k, use: 'enc' }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('a jwk without k', () => subtle.importKey('jwk', { kty: 'oct' }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('a raw key from a jwk', () => subtle.importKey('raw', jwk, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));

    await attempt('length 256 of 32 bytes', async () => (await subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign'])).algorithm.length);
    await attempt('length 248 of 32 bytes', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256', length: 248 }, true, ['sign']));
    await attempt('length 0', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256', length: 0 }, true, ['sign']));
    await attempt('an empty key', () => subtle.importKey('raw', new Uint8Array(0), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('no usages', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, []));
    await attempt('the usage encrypt', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, ['encrypt']));
    await attempt('a usage that is none', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, ['nope']));
    await attempt('no hash', () => subtle.importKey('raw', range(32, 1), 'HMAC', true, ['sign']));
    await attempt('the hash MD5', () => subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'MD5' }, true, ['sign']));
    await attempt('the format pem', () => subtle.importKey('pem', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));
    await attempt('the format spki', () => subtle.importKey('spki', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));

    const signOnly = await subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);

    await attempt('verify with a key for sign', () => subtle.verify('HMAC', signOnly, mac, bytes('message')));
    await attempt('export a key not extractable', () => subtle.exportKey('raw', signOnly));
    await attempt('export as pkcs8', () => subtle.exportKey('pkcs8', key));
    await attempt('sign with something else', () => subtle.sign('HMAC', {}, bytes('message')));

    // generateKey: the block size is the default length.
    for(const name of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        const made = await subtle.generateKey({ name: 'HMAC', hash: name }, true, ['sign']);

        console.log('generated with ' + name + ':', sorted(made.algorithm), (await subtle.exportKey('raw', made)).byteLength, 'bytes');
    }

    const one = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 128 }, true, ['sign', 'verify'])
        , two = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 128 }, true, ['sign', 'verify']);

    console.log('two keys of 128 bits differ:', hex(await subtle.exportKey('raw', one)) !== hex(await subtle.exportKey('raw', two)), (await subtle.exportKey('raw', one)).byteLength);
    await attempt('generate with length 0', () => subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 0 }, true, ['sign']));
    await attempt('generate with no usages', () => subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, true, []));
    await attempt('generate a PBKDF2 key', () => subtle.generateKey('PBKDF2', false, ['deriveBits']));

    // PBKDF2 (§34): RFC 6070's test vectors 1 and 2, and RFC 7914's for SHA-256.
    const password = await subtle.importKey('raw', bytes('password'), 'PBKDF2', false, ['deriveBits', 'deriveKey']);

    console.log('PBKDF2 key:', sorted(password.algorithm), JSON.stringify(password.usages), password.extractable);
    await attempt('PBKDF2 SHA-1, 1 iteration', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-1' }, password, 160));
    await attempt('PBKDF2 SHA-1, 2 iterations', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 2, hash: 'SHA-1' }, password, 160));
    await attempt('PBKDF2 SHA-256, 1 iteration, 64 bytes', async () => hex(await subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-256' }, await subtle.importKey('raw', bytes('passwd'), 'PBKDF2', false, ['deriveBits']), 512)));
    await attempt('PBKDF2 SHA-512, 3 iterations, 100 bytes', () => subtle.deriveBits({ name: 'PBKDF2', salt: range(16, 9), iterations: 3, hash: 'SHA-512' }, password, 800));
    await attempt('PBKDF2 of 0 bits', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-1' }, password, 0));
    await attempt('PBKDF2 of 7 bits', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-1' }, password, 7));
    await attempt('PBKDF2 without a length', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-1' }, password));
    await attempt('PBKDF2 of 0 iterations', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 0, hash: 'SHA-1' }, password, 160));
    await attempt('PBKDF2 of -1 iterations', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: -1, hash: 'SHA-1' }, password, 160));
    await attempt('PBKDF2 without a salt', () => subtle.deriveBits({ name: 'PBKDF2', iterations: 1, hash: 'SHA-1' }, password, 160));
    await attempt('PBKDF2 imported extractable', () => subtle.importKey('raw', bytes('password'), 'PBKDF2', true, ['deriveBits']));
    await attempt('PBKDF2 for sign', () => subtle.importKey('raw', bytes('password'), 'PBKDF2', false, ['sign']));
    await attempt('PBKDF2 exported', () => subtle.exportKey('raw', password));
    await attempt('sign with a PBKDF2 key', () => subtle.sign('HMAC', password, bytes('message')));

    // deriveKey: an HMAC key from PBKDF2, at a given length and at the default.
    const derived = await subtle.deriveKey({ name: 'PBKDF2', salt: bytes('salt'), iterations: 2, hash: 'SHA-256' }, password, { name: 'HMAC', hash: 'SHA-256', length: 128 }, true, ['sign']);

    console.log('derived:', sorted(derived.algorithm), hex(await subtle.exportKey('raw', derived)));
    await attempt('derived at the default length', async () => sorted((await subtle.deriveKey({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-256' }, password, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])).algorithm));
    await attempt('derive an HKDF key', () => subtle.deriveKey({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-256' }, password, 'HKDF', false, ['deriveBits']));
    await attempt('derive with no usages', () => subtle.deriveKey({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-256' }, password, { name: 'HMAC', hash: 'SHA-1' }, false, []));

    // HKDF (§33): RFC 5869's test cases 1 (SHA-256) and 3 (no salt and no info), and 4 (SHA-1).
    const material = await subtle.importKey('raw', new Uint8Array(22).fill(0x0B), 'HKDF', false, ['deriveBits']);

    await attempt('HKDF case 1', () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: range(13, 0), info: range(10, 0xF0) }, material, 336));
    await attempt('HKDF case 3', () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new Uint8Array(0) }, material, 336));
    await attempt('HKDF case 4', async () => hex(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: range(13, 0), info: range(10, 0xF0) }, await subtle.importKey('raw', new Uint8Array(11).fill(0x0B), 'HKDF', false, ['deriveBits']), 336)));
    await attempt('HKDF of 255 blocks', async () => (await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: new Uint8Array(0), info: new Uint8Array(0) }, material, 255 * 160)).byteLength);
    await attempt('HKDF of more', () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: new Uint8Array(0), info: new Uint8Array(0) }, material, 255 * 160 + 8));
    await attempt('HKDF of 4 bits', () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: new Uint8Array(0), info: new Uint8Array(0) }, material, 4));
    await attempt('HKDF without info', () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: new Uint8Array(0) }, material, 8));
    await attempt('HKDF for deriveKey only', async () => subtle.deriveBits({ name: 'HKDF', hash: 'SHA-1', salt: new Uint8Array(0), info: new Uint8Array(0) }, await subtle.importKey('raw', range(4, 0), 'HKDF', false, ['deriveKey']), 8));
    await attempt('PBKDF2 with an HKDF key', () => subtle.deriveBits({ name: 'PBKDF2', salt: bytes('salt'), iterations: 1, hash: 'SHA-1' }, material, 160));

    // The interfaces.
    console.log('class strings:', Object.prototype.toString.call(subtle), 'the same object:', crypto.subtle === crypto.subtle);
    console.log('the methods:', ['encrypt', 'decrypt', 'sign', 'verify', 'digest', 'generateKey', 'deriveKey', 'deriveBits', 'importKey', 'exportKey', 'wrapKey', 'unwrapKey'].every((name) => typeof SubtleCrypto.prototype[name] === 'function'));
    console.log('CryptoKey members:', Object.keys(CryptoKey.prototype).sort().join(','));
    await attempt('new SubtleCrypto()', () => new SubtleCrypto());
    await attempt('new CryptoKey()', () => new CryptoKey());
    await attempt('type of another object', () => Object.getOwnPropertyDescriptor(CryptoKey.prototype, 'type').get.call({}));
}

main();
