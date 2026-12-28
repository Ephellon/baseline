// crypto.subtle's AES algorithms (Web Cryptography §27 to §30): AES-CTR, AES-CBC,
// AES-GCM and AES-KW, against FIPS 197's examples, NIST SP 800-38A's and the GCM
// specification's test vectors, and RFC 3394's, with their keys and their errors.
// Each result is printed as hex, and each object with its keys sorted.

const subtle = crypto.subtle;

const fromHex = (text) => new Uint8Array(text.match(/../g).map((pair) => parseInt(pair, 16)));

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

const ALL = ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'];

const aesKey = (bytes, name, usages = ALL, extractable = true) => subtle.importKey('raw', bytes, name, extractable, usages);

async function main() {
    // FIPS 197 Appendix C: one block, as the first block of AES-CBC with a zero IV.
    const block = fromHex('00112233445566778899aabbccddeeff');

    for(const size of [16, 24, 32]) {
        const key = await aesKey(range(size, 0), 'AES-CBC');

        await attempt('FIPS 197, AES-' + size * 8, async () => hex(await subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key, block)).slice(0, 32));
    }

    // SP 800-38A F.2.1 and F.5.1: CBC-AES128 and CTR-AES128 on four blocks.
    const key128 = await aesKey(fromHex('2b7e151628aed2a6abf7158809cf4f3c'), 'AES-CBC')
        , ctr128 = await aesKey(fromHex('2b7e151628aed2a6abf7158809cf4f3c'), 'AES-CTR')
        , plain  = fromHex('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710')
        , cbc    = await subtle.encrypt({ name: 'AES-CBC', iv: range(16, 0) }, key128, plain);

    console.log('SP 800-38A CBC:', hex(cbc).slice(0, 128), 'and a block of padding:', cbc.byteLength);
    await attempt('CBC decrypted', async () => hex(await subtle.decrypt({ name: 'AES-CBC', iv: range(16, 0) }, key128, cbc)) === hex(plain));
    await attempt('SP 800-38A CTR', () => subtle.encrypt({ name: 'AES-CTR', counter: range(16, 0xF0), length: 64 }, ctr128, plain));
    await attempt('CTR decrypted', async () => hex(await subtle.decrypt({ name: 'AES-CTR', counter: range(16, 0xF0), length: 64 }, ctr128, await subtle.encrypt({ name: 'AES-CTR', counter: range(16, 0xF0), length: 64 }, ctr128, plain))) === hex(plain));
    await attempt('CTR of 5 bytes', () => subtle.encrypt({ name: 'AES-CTR', counter: range(16, 0xF0), length: 64 }, ctr128, range(5, 1)));

    // A counter of 4 bits from 0xE wraps to 0, and the bits to its left stay.
    const counter = range(16, 0xF0);

    counter[15] = 0xFE;
    await attempt('CTR wraps within 4 bits', () => subtle.encrypt({ name: 'AES-CTR', counter, length: 4 }, ctr128, new Uint8Array(48)));

    // The GCM specification's test cases 2 to 4, and one with a 60-byte IV (case 6).
    const gcmKey = await aesKey(fromHex('feffe9928665731c6d6a8f9467308308'), 'AES-GCM')
        , gcmIv  = fromHex('cafebabefacedbaddecaf888')
        , gcmP   = fromHex('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255')
        , aad    = fromHex('feedfacedeadbeeffeedfacedeadbeefabaddad2');

    await attempt('GCM case 2', async () => subtle.encrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, await aesKey(new Uint8Array(16), 'AES-GCM'), new Uint8Array(16)));
    await attempt('GCM case 3', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv }, gcmKey, gcmP));
    await attempt('GCM case 4', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv, additionalData: aad }, gcmKey, gcmP.slice(0, 60)));
    await attempt('GCM case 6', () => subtle.encrypt({ name: 'AES-GCM', iv: fromHex('9313225df88406e555909c5aff5269aa6a7a9538534f7da1e4c303d2a318a728c3c0c95156809539fcf0e2429a6b525416aedbf5a0de6a57a637b39b'), additionalData: aad }, gcmKey, gcmP.slice(0, 60)));
    await attempt('GCM with a 96-bit tag', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv, additionalData: aad, tagLength: 96 }, gcmKey, gcmP.slice(0, 20)));
    await attempt('GCM of nothing', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv }, gcmKey, new Uint8Array(0)));

    const sealed = await subtle.encrypt({ name: 'AES-GCM', iv: gcmIv, additionalData: aad }, gcmKey, gcmP)
        , forged = new Uint8Array(sealed.slice(0));

    forged[3] ^= 1;
    await attempt('GCM decrypted', async () => hex(await subtle.decrypt({ name: 'AES-GCM', iv: gcmIv, additionalData: aad }, gcmKey, sealed)) === hex(gcmP));
    await attempt('GCM with a changed byte', () => subtle.decrypt({ name: 'AES-GCM', iv: gcmIv, additionalData: aad }, gcmKey, forged));
    await attempt('GCM without its additional data', () => subtle.decrypt({ name: 'AES-GCM', iv: gcmIv }, gcmKey, sealed));
    await attempt('GCM shorter than its tag', () => subtle.decrypt({ name: 'AES-GCM', iv: gcmIv }, gcmKey, new Uint8Array(15)));
    await attempt('GCM with a 100-bit tag', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv, tagLength: 100 }, gcmKey, gcmP));
    await attempt('GCM with a 256-bit tag', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv, tagLength: 256 }, gcmKey, gcmP));
    await attempt('GCM without an iv', () => subtle.encrypt({ name: 'AES-GCM' }, gcmKey, gcmP));

    // The parameters CBC and CTR check.
    await attempt('CBC with a 15-byte iv', () => subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(15) }, key128, plain));
    await attempt('CBC of 17 bytes', () => subtle.decrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key128, new Uint8Array(17)));
    await attempt('CBC of nothing', () => subtle.decrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key128, new Uint8Array(0)));
    await attempt('CBC with the wrong key', async () => subtle.decrypt({ name: 'AES-CBC', iv: range(16, 0) }, await aesKey(range(16, 9), 'AES-CBC'), cbc));
    await attempt('CTR with a 15-byte counter', () => subtle.encrypt({ name: 'AES-CTR', counter: new Uint8Array(15), length: 64 }, ctr128, plain));
    await attempt('CTR of length 0', () => subtle.encrypt({ name: 'AES-CTR', counter: new Uint8Array(16), length: 0 }, ctr128, plain));
    await attempt('CTR of length 129', () => subtle.encrypt({ name: 'AES-CTR', counter: new Uint8Array(16), length: 129 }, ctr128, plain));
    await attempt('CTR without a length', () => subtle.encrypt({ name: 'AES-CTR', counter: new Uint8Array(16) }, ctr128, plain));
    await attempt('a CBC key for GCM', () => subtle.encrypt({ name: 'AES-GCM', iv: gcmIv }, key128, plain));
    await attempt('a key without encrypt', async () => subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, await aesKey(range(16, 0), 'AES-CBC', ['decrypt']), plain));
    await attempt('AES-KW to encrypt', async () => subtle.encrypt('AES-KW', await aesKey(range(16, 0), 'AES-KW', ['wrapKey']), plain));

    // Keys: generated, imported and exported.
    for(const name of ['AES-CTR', 'AES-CBC', 'AES-GCM', 'AES-KW']) {
        const made = await subtle.generateKey({ name, length: 192 }, true, name === 'AES-KW' ? ['wrapKey'] : ['encrypt'])
            , jwk  = await subtle.exportKey('jwk', made);

        console.log('generated ' + name + ':', sorted(made.algorithm), JSON.stringify(made.usages), (await subtle.exportKey('raw', made)).byteLength, 'bytes', jwk.alg, jwk.k.length);
    }

    const one = await subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt'])
        , two = await subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt']);

    console.log('two generated keys differ:', hex(await subtle.exportKey('raw', one)) !== hex(await subtle.exportKey('raw', two)));
    await attempt('generate 100 bits', () => subtle.generateKey({ name: 'AES-GCM', length: 100 }, true, ['encrypt']));
    await attempt('generate without a length', () => subtle.generateKey('AES-GCM', true, ['encrypt']));
    await attempt('generate for sign', () => subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['sign']));
    await attempt('generate AES-KW for encrypt', () => subtle.generateKey({ name: 'AES-KW', length: 128 }, true, ['encrypt']));
    await attempt('generate with no usages', () => subtle.generateKey({ name: 'AES-CBC', length: 128 }, true, []));
    await attempt('import 20 bytes', () => aesKey(new Uint8Array(20), 'AES-GCM'));
    await attempt('import with no usages', () => aesKey(new Uint8Array(16), 'AES-GCM', []));
    await attempt('import as spki', () => subtle.importKey('spki', new Uint8Array(16), 'AES-GCM', true, ['encrypt']));

    const jwk = await subtle.exportKey('jwk', gcmKey);

    console.log('exported jwk:', sorted(jwk));
    await attempt('the jwk imported back', async () => hex(await subtle.exportKey('raw', await subtle.importKey('jwk', jwk, 'AES-GCM', true, ['encrypt']))));
    await attempt('the jwk for AES-CBC', () => subtle.importKey('jwk', jwk, 'AES-CBC', true, ['encrypt']));
    await attempt('a jwk whose use is "sig"', () => subtle.importKey('jwk', { kty: 'oct', k: jwk.k, use: 'sig' }, 'AES-GCM', true, ['encrypt']));
    await attempt('a jwk of 20 bytes', () => subtle.importKey('jwk', { kty: 'oct', k: 'AAAAAAAAAAAAAAAAAAAAAAAAAAA' }, 'AES-GCM', true, ['encrypt']));
    await attempt('a key not extractable', async () => subtle.exportKey('raw', await aesKey(new Uint8Array(16), 'AES-GCM', ['encrypt'], false)));

    // RFC 3394 §4.1, §4.3 and §4.6: AES-KW wrapping 128-bit and 256-bit keys.
    const kek128 = await aesKey(range(16, 0), 'AES-KW', ['wrapKey', 'unwrapKey'])
        , kek256 = await aesKey(range(32, 0), 'AES-KW', ['wrapKey', 'unwrapKey'])
        , data   = await aesKey(fromHex('00112233445566778899aabbccddeeff'), 'AES-GCM', ['encrypt'])
        , data32 = await aesKey(fromHex('00112233445566778899aabbccddeeff000102030405060708090a0b0c0d0e0f'), 'AES-GCM', ['encrypt']);

    await attempt('RFC 3394 4.1', () => subtle.wrapKey('raw', data, kek128, 'AES-KW'));
    await attempt('RFC 3394 4.3', () => subtle.wrapKey('raw', data, kek256, 'AES-KW'));
    await attempt('RFC 3394 4.6', () => subtle.wrapKey('raw', data32, kek256, 'AES-KW'));

    const wrapped = await subtle.wrapKey('raw', data, kek128, 'AES-KW')
        , broken  = new Uint8Array(wrapped.slice(0));

    broken[0] ^= 1;
    await attempt('unwrapped', async () => sorted((await subtle.unwrapKey('raw', wrapped, kek128, 'AES-KW', 'AES-GCM', true, ['decrypt', 'encrypt'])).algorithm));
    await attempt('unwrapped bytes', async () => subtle.exportKey('raw', await subtle.unwrapKey('raw', wrapped, kek128, 'AES-KW', 'AES-GCM', true, ['encrypt'])));
    await attempt('unwrapped with a changed byte', () => subtle.unwrapKey('raw', broken, kek128, 'AES-KW', 'AES-GCM', true, ['encrypt']));
    await attempt('unwrapped with another key', () => subtle.unwrapKey('raw', wrapped, kek256, 'AES-KW', 'AES-GCM', true, ['encrypt']));
    await attempt('unwrapped with no usages', () => subtle.unwrapKey('raw', wrapped, kek128, 'AES-KW', 'AES-GCM', true, []));
    await attempt('wrap a key not extractable', async () => subtle.wrapKey('raw', await aesKey(new Uint8Array(16), 'AES-GCM', ['encrypt'], false), kek128, 'AES-KW'));
    await attempt('wrap with a key not for wrapKey', async () => subtle.wrapKey('raw', data, await aesKey(range(16, 0), 'AES-KW', ['unwrapKey']), 'AES-KW'));
    await attempt('wrap with HMAC', async () => subtle.wrapKey('raw', data, await subtle.importKey('raw', range(16, 0), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), 'HMAC'));
    await attempt('wrap a PBKDF2 key', async () => subtle.wrapKey('raw', await subtle.importKey('raw', range(8, 0), 'PBKDF2', false, ['deriveBits']), kek128, 'AES-KW'));

    // Wrapping by encryption: an HMAC key under AES-GCM and AES-CBC, and back.
    const hmacKey = await subtle.importKey('raw', range(32, 1), { name: 'HMAC', hash: 'SHA-256' }, true, ['sign'])
        , gcmWrap = await aesKey(range(16, 0), 'AES-GCM', ['wrapKey', 'unwrapKey'])
        , byGcm   = await subtle.wrapKey('raw', hmacKey, gcmWrap, { name: 'AES-GCM', iv: gcmIv });

    console.log('an HMAC key wrapped by AES-GCM:', hex(byGcm));
    await attempt('and unwrapped', async () => hex(await subtle.exportKey('raw', await subtle.unwrapKey('raw', byGcm, gcmWrap, { name: 'AES-GCM', iv: gcmIv }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']))));
    await attempt('as a jwk and back', async () => sorted((await subtle.unwrapKey('jwk', await subtle.wrapKey('jwk', hmacKey, gcmWrap, { name: 'AES-GCM', iv: gcmIv }), gcmWrap, { name: 'AES-GCM', iv: gcmIv }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign'])).algorithm));
    await attempt('by AES-CBC and back', async () => {
        const cbcWrap = await aesKey(range(16, 0), 'AES-CBC', ['wrapKey', 'unwrapKey'])
            , byCbc   = await subtle.wrapKey('raw', hmacKey, cbcWrap, { name: 'AES-CBC', iv: range(16, 0) });

        return hex(await subtle.exportKey('raw', await subtle.unwrapKey('raw', byCbc, cbcWrap, { name: 'AES-CBC', iv: range(16, 0) }, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign'])));
    });
    await attempt('unwrapped as an AES-GCM key of 32 bytes', async () => sorted((await subtle.unwrapKey('raw', byGcm, gcmWrap, { name: 'AES-GCM', iv: gcmIv }, 'AES-GCM', false, ['encrypt'])).algorithm));

    // deriveKey: AES keys from PBKDF2 and HKDF.
    const password = await subtle.importKey('raw', range(8, 0x61), 'PBKDF2', false, ['deriveKey'])
        , material = await subtle.importKey('raw', range(16, 0), 'HKDF', false, ['deriveKey']);

    await attempt('derived AES-GCM key', async () => subtle.exportKey('raw', await subtle.deriveKey({ name: 'PBKDF2', salt: range(8, 0), iterations: 2, hash: 'SHA-256' }, password, { name: 'AES-GCM', length: 256 }, true, ['encrypt'])));
    await attempt('derived AES-KW key', async () => subtle.exportKey('raw', await subtle.deriveKey({ name: 'HKDF', salt: range(8, 0), info: range(4, 0), hash: 'SHA-256' }, material, { name: 'AES-KW', length: 128 }, true, ['wrapKey'])));
    await attempt('derived at 100 bits', () => subtle.deriveKey({ name: 'HKDF', salt: range(8, 0), info: range(4, 0), hash: 'SHA-256' }, material, { name: 'AES-CBC', length: 100 }, true, ['encrypt']));
    await attempt('derived without a length', () => subtle.deriveKey({ name: 'HKDF', salt: range(8, 0), info: range(4, 0), hash: 'SHA-256' }, material, 'AES-CBC', true, ['encrypt']));
}

main();
