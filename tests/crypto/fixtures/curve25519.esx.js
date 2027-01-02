// @compiled-only
// crypto.subtle's Ed25519 and X25519 (Web Cryptography §25 and §26): RFC 8032 §7.1's
// signatures and RFC 7748 §6.1's shared secret, the raw, spki, pkcs8 and jwk formats
// both ways, generated key pairs, and the errors, in the order the standard checks
// for them. Each result is printed as hex, and each object with its keys sorted.

const subtle = crypto.subtle;

const fromHex = (text) => new Uint8Array(text.length === 0 ? [] : text.match(/../g).map((pair) => parseInt(pair, 16)));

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

// A PrivateKeyInfo around a 32-byte private key (RFC 8410 §7), for Ed25519 (1.3.101.112)
// or X25519 (1.3.101.110).
const pkcs8 = (oid, seed) => fromHex('302e020100300506032b65' + oid + '04220420' + seed);

// A key's attributes, the same in both engines.
const shape = (key) => sorted({ type: key.type, extractable: key.extractable, algorithm: key.algorithm, usages: key.usages });

// RFC 8032 §7.1, tests 1 to 3: the private key, the public key and the message.
const VECTORS = [
    ['9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60', 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', '']
    , ['4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb', '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', '72']
    , ['c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7', 'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025', 'af82']
];

/*
 * main
 * Runs the checks in order: the signatures, the formats, the errors, generated
 * pairs, X25519's secret, and a private key wrapped.
 */
async function main() {
    const signer = await subtle.importKey('pkcs8', pkcs8('70', VECTORS[0][0]), 'Ed25519', true, ['sign']);

    vectors: for(const [seed, publicHex, message] of VECTORS) {
        const privateKey = await subtle.importKey('pkcs8', pkcs8('70', seed), 'Ed25519', true, ['sign'])
            , publicKey  = await subtle.importKey('raw', fromHex(publicHex), { name: 'Ed25519' }, true, ['verify'])
            , signature  = await subtle.sign('Ed25519', privateKey, fromHex(message));

        console.log('RFC 8032, message "' + message + '": signature', hex(signature));
        await attempt('  verify', () => subtle.verify('Ed25519', publicKey, signature, fromHex(message)));
        await attempt('  verify another message', () => subtle.verify('Ed25519', publicKey, signature, fromHex(message + '00')));
        await attempt('  verify a changed signature', () => subtle.verify('Ed25519', publicKey, new Uint8Array(signature).map((byte, index) => index === 40 ? byte ^ 1 : byte), fromHex(message)));
        await attempt('  jwk', async () => sorted(await subtle.exportKey('jwk', privateKey)));
    }

    // The formats, both ways.
    const publicKey = await subtle.importKey('raw', fromHex(VECTORS[0][1]), 'Ed25519', true, ['verify']);

    await attempt('spki', () => subtle.exportKey('spki', publicKey));
    await attempt('pkcs8', () => subtle.exportKey('pkcs8', signer));
    await attempt('public jwk', async () => sorted(await subtle.exportKey('jwk', publicKey)));
    await attempt('spki back', async () => shape(await subtle.importKey('spki', await subtle.exportKey('spki', publicKey), 'Ed25519', false, ['verify'])));
    await attempt('jwk back', async () => {
        const jwk = await subtle.exportKey('jwk', signer)
            , key = await subtle.importKey('jwk', jwk, 'Ed25519', true, ['sign']);

        return hex(await subtle.sign('Ed25519', key, fromHex('72'))) === hex(await subtle.sign('Ed25519', signer, fromHex('72')));
    });
    await attempt('public jwk back', async () => shape(await subtle.importKey('jwk', await subtle.exportKey('jwk', publicKey), 'Ed25519', true, ['verify'])));
    await attempt('shapes', async () => shape(signer) + ' ' + shape(publicKey));

    // Errors, in the order the standard checks them.
    await attempt('raw, usage sign', () => subtle.importKey('raw', fromHex(VECTORS[0][1]), 'Ed25519', true, ['sign']));
    await attempt('raw, 31 bytes', () => subtle.importKey('raw', new Uint8Array(31), 'Ed25519', true, ['verify']));
    await attempt('spki, usage sign', () => subtle.importKey('spki', fromHex('302a300506032b6570032100' + VECTORS[0][1]), 'Ed25519', true, ['sign']));
    await attempt('spki, X25519\'s identifier', () => subtle.importKey('spki', fromHex('302a300506032b656e032100' + VECTORS[0][1]), 'Ed25519', true, ['verify']));
    await attempt('spki, parameters', () => subtle.importKey('spki', fromHex('302c300706032b65700500032100' + VECTORS[0][1]), 'Ed25519', true, ['verify']));
    await attempt('spki, a byte after', () => subtle.importKey('spki', fromHex('302a300506032b6570032100' + VECTORS[0][1] + '00'), 'Ed25519', true, ['verify']));
    await attempt('spki, a long length', () => subtle.importKey('spki', fromHex('30812a300506032b6570032100' + VECTORS[0][1]), 'Ed25519', true, ['verify']));
    await attempt('spki, unused bits', () => subtle.importKey('spki', fromHex('302a300506032b6570032101' + VECTORS[0][1]), 'Ed25519', true, ['verify']));
    await attempt('pkcs8, usage verify', () => subtle.importKey('pkcs8', pkcs8('70', VECTORS[0][0]), 'Ed25519', true, ['verify']));
    await attempt('pkcs8, version 1', () => subtle.importKey('pkcs8', fromHex('302e020101300506032b657004220420' + VECTORS[0][0]), 'Ed25519', true, ['sign']));
    await attempt('pkcs8, no inner octet string', () => subtle.importKey('pkcs8', fromHex('302c020100300506032b65700420' + VECTORS[0][0]), 'Ed25519', true, ['sign']));
    await attempt('pkcs8, no usages', () => subtle.importKey('pkcs8', pkcs8('70', VECTORS[0][0]), 'Ed25519', true, []));
    await attempt('jwk, kty', () => subtle.importKey('jwk', { kty: 'EC', crv: 'Ed25519', x: 'AAAA' }, 'Ed25519', true, ['verify']));
    await attempt('jwk, crv', () => subtle.importKey('jwk', { kty: 'OKP', crv: 'X25519', x: 'AAAA' }, 'Ed25519', true, ['verify']));
    await attempt('jwk, alg', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', publicKey), alg: 'ES256' }, 'Ed25519', true, ['verify']));
    await attempt('jwk, alg EdDSA', async () => shape(await subtle.importKey('jwk', { ...await subtle.exportKey('jwk', publicKey), alg: 'EdDSA' }, 'Ed25519', true, ['verify'])));
    await attempt('jwk, use enc', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', publicKey), use: 'enc' }, 'Ed25519', true, ['verify']));
    await attempt('jwk, not extractable', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', publicKey), ext: false }, 'Ed25519', true, ['verify']));
    await attempt('jwk, d with usage verify', async () => subtle.importKey('jwk', await subtle.exportKey('jwk', signer), 'Ed25519', true, ['verify']));
    await attempt('jwk, x of another key', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', signer), x: (await subtle.exportKey('jwk', publicKey)).x.replace(/^./, 'A') }, 'Ed25519', true, ['sign']));
    await attempt('jwk, no x', async () => {
        const jwk = await subtle.exportKey('jwk', signer);

        delete jwk.x;

        return subtle.importKey('jwk', jwk, 'Ed25519', true, ['sign']);
    });
    await attempt('sign with a public key', () => subtle.sign('Ed25519', publicKey, new Uint8Array(0)));
    await attempt('verify with a private key', () => subtle.verify('Ed25519', signer, new Uint8Array(64), new Uint8Array(0)));
    await attempt('export pkcs8 of a public key', () => subtle.exportKey('pkcs8', publicKey));
    await attempt('export raw of a private key', () => subtle.exportKey('raw', signer));
    // The neutral point (y = 1) has a small order: the standard's verify says false,
    // where [0]B = R + [k]A holds for S = 0 and R the neutral point.
    await attempt('verify, a public key of small order', async () => subtle.verify('Ed25519', await subtle.importKey('raw', fromHex('01' + '00'.repeat(31)), 'Ed25519', true, ['verify']), fromHex('01' + '00'.repeat(63)), new Uint8Array(0)));
    await attempt('verify, 63 bytes', () => subtle.verify('Ed25519', publicKey, new Uint8Array(63), new Uint8Array(0)));
    await attempt('verify, S of L', () => subtle.verify('Ed25519', publicKey, fromHex('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155' + 'edd3f55c1a631258d69cf7a2def9de1400000000000000000000000000000010'), new Uint8Array(0)));

    // Generated pairs.
    const pair = await subtle.generateKey('Ed25519', false, ['sign', 'verify']);

    await attempt('generated', async () => shape(pair.privateKey) + ' ' + shape(pair.publicKey) + ' ' + Object.keys(pair).sort());
    await attempt('generated, signed and verified', async () => subtle.verify('Ed25519', pair.publicKey, await subtle.sign('Ed25519', pair.privateKey, fromHex('abcd')), fromHex('abcd')));
    await attempt('generated, usage verify only', () => subtle.generateKey('Ed25519', true, ['verify']));
    await attempt('generated, usage encrypt', () => subtle.generateKey('Ed25519', true, ['sign', 'encrypt']));

    // RFC 7748 §6.1: Alice's and Bob's keys, and the secret they share.
    const alice     = await subtle.importKey('pkcs8', pkcs8('6e', '77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a'), 'X25519', true, ['deriveBits', 'deriveKey'])
        , bob       = await subtle.importKey('pkcs8', pkcs8('6e', '5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb'), 'X25519', true, ['deriveBits'])
        , alicePublic = await subtle.importKey('raw', fromHex('8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a'), 'X25519', true, [])
        , bobPublic = await subtle.importKey('spki', fromHex('302a300506032b656e032100de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f'), 'X25519', true, []);

    await attempt('RFC 7748, Alice', () => subtle.deriveBits({ name: 'X25519', public: bobPublic }, alice, 256));
    await attempt('RFC 7748, Bob', () => subtle.deriveBits({ name: 'X25519', public: alicePublic }, bob, null));
    await attempt('RFC 7748, 100 bits', () => subtle.deriveBits({ name: 'X25519', public: bobPublic }, alice, 100));
    await attempt('X25519 jwk', async () => sorted(await subtle.exportKey('jwk', alice)));
    await attempt('X25519 public jwk', async () => sorted(await subtle.exportKey('jwk', alicePublic)));
    await attempt('X25519 spki', () => subtle.exportKey('spki', alicePublic));
    await attempt('X25519 deriveKey', async () => {
        const key = await subtle.deriveKey({ name: 'X25519', public: bobPublic }, alice, { name: 'AES-GCM', length: 128 }, true, ['encrypt']);

        return shape(key) + ' ' + hex(await subtle.exportKey('raw', key));
    });
    await attempt('X25519, 257 bits', () => subtle.deriveBits({ name: 'X25519', public: bobPublic }, alice, 257));
    await attempt('X25519, a point of small order', async () => subtle.deriveBits({ name: 'X25519', public: await subtle.importKey('raw', new Uint8Array(32), 'X25519', true, []) }, alice, 256));
    await attempt('X25519, public is a private key', () => subtle.deriveBits({ name: 'X25519', public: bob }, alice, 256));
    await attempt('X25519, public is an Ed25519 key', () => subtle.deriveBits({ name: 'X25519', public: publicKey }, alice, 256));
    await attempt('X25519, public is not a key', () => subtle.deriveBits({ name: 'X25519', public: 'key' }, alice, 256));
    await attempt('X25519, raw with a usage', () => subtle.importKey('raw', new Uint8Array(32), 'X25519', true, ['deriveBits']));
    await attempt('X25519, jwk use sig', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', alice), use: 'sig' }, 'X25519', true, ['deriveBits']));

    const exchange = await subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);

    await attempt('X25519 generated', async () => shape(exchange.privateKey) + ' ' + shape(exchange.publicKey));
    await attempt('X25519 generated, both ways', async () => hex(await subtle.deriveBits({ name: 'X25519', public: exchange.publicKey }, alice, 256)) === hex(await subtle.deriveBits({ name: 'X25519', public: alicePublic }, exchange.privateKey, 256)));

    // A private key wrapped with AES-KW, as its pkcs8, and back.
    const wrapping = await subtle.importKey('raw', new Uint8Array(16), 'AES-KW', false, ['wrapKey', 'unwrapKey']);

    await attempt('wrapped pkcs8', async () => {
        const wrapped   = await subtle.wrapKey('pkcs8', signer, wrapping, 'AES-KW')
            , unwrapped = await subtle.unwrapKey('pkcs8', wrapped, wrapping, 'AES-KW', 'Ed25519', true, ['sign']);

        return hex(wrapped) + ' ' + shape(unwrapped);
    });
}

main();
