// @compiled-only
// crypto.subtle's ECDSA and ECDH (Web Cryptography §23 and §24) on P-256, P-384 and
// P-521: RFC 6979 §A.2.5's key and signature, RFC 5903 §8.1's shared secret, the raw,
// spki, pkcs8 and jwk formats both ways, compressed points, generated key pairs, and
// the errors, in the order the standard checks for them. Node's ECDSA draws its k at
// random, so its signatures are checked by verifying them; ours are RFC 6979's.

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

// A P-256 PrivateKeyInfo around an ECPrivateKey of a 32-byte key alone (RFC 5915 §3).
const p256Pkcs8 = (d) => fromHex('3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420' + d);

// A key's attributes, the same in both engines.
const shape = (key) => sorted({ type: key.type, extractable: key.extractable, algorithm: key.algorithm, usages: key.usages });

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };

/*
 * main
 * Runs the checks in order: ECDSA's vector, the formats, the errors, ECDH, and
 * generated pairs on each curve.
 */
async function main() {
    // RFC 6979 §A.2.5: P-256, SHA-256, the message "sample".
    const message = new TextEncoder().encode('sample')
        , signer  = await subtle.importKey('pkcs8', p256Pkcs8('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721'), P256, true, ['sign'])
        , jwk     = await subtle.exportKey('jwk', signer)
        , checker = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, P256, true, ['verify'])
        , rfc     = fromHex('efd48b2aacb6a8fd1140dd9cd45e81d69d2c877b56aaf991c34d0ea84eaf3716f7cb1c942d657c41d436c7a1b6e29f65f3e900dbb9aff4064dc4ab2f843acda8');

    await attempt('the private key as a JWK', () => sorted(jwk));
    await attempt('RFC 6979\'s signature verifies', () => subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, checker, rfc, message));
    await attempt('and not with SHA-384', () => subtle.verify({ name: 'ECDSA', hash: 'SHA-384' }, checker, rfc, message));
    await attempt('or for another message', () => subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, checker, rfc, new TextEncoder().encode('samplf')));
    await attempt('a signature of our own is RFC 6979\'s', async () => hex(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, message)) === hex(rfc));
    await attempt('and verifies, with each hash', async () => {
        const results = [];

        hashes: for(const hash of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
            const signature = await subtle.sign({ name: 'ECDSA', hash }, signer, message);

            results.push(signature.byteLength, await subtle.verify({ name: 'ECDSA', hash }, checker, signature, message));
        }

        return results.join(' ');
    });

    // The formats, both ways.
    await attempt('raw', () => subtle.exportKey('raw', checker));
    await attempt('spki', () => subtle.exportKey('spki', checker));
    await attempt('pkcs8', () => subtle.exportKey('pkcs8', signer));
    await attempt('public jwk', async () => sorted(await subtle.exportKey('jwk', checker)));
    await attempt('spki back', async () => shape(await subtle.importKey('spki', await subtle.exportKey('spki', checker), P256, false, ['verify'])));
    await attempt('spki back, as raw', async () => hex(await subtle.exportKey('raw', await subtle.importKey('spki', await subtle.exportKey('spki', checker), P256, true, []))).slice(0, 20));
    await attempt('jwk back', async () => shape(await subtle.importKey('jwk', jwk, P256, false, ['sign'])));
    await attempt('compressed', async () => {
        const raw        = new Uint8Array(await subtle.exportKey('raw', checker))
            , compressed = new Uint8Array([2 + (raw[64] & 1), ...raw.subarray(1, 33)]);

        return hex(await subtle.exportKey('raw', await subtle.importKey('raw', compressed, P256, true, ['verify']))) === hex(raw);
    });
    await attempt('shapes', () => shape(signer) + ' ' + shape(checker));

    // Errors, in the order the standard checks them.
    const raw = new Uint8Array(await subtle.exportKey('raw', checker));

    await attempt('raw, a curve not supported', () => subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-192' }, true, ['verify']));
    await attempt('raw, usage sign', () => subtle.importKey('raw', raw, P256, true, ['sign']));
    await attempt('raw, off the curve', () => subtle.importKey('raw', raw.map((byte, index) => index === 64 ? byte ^ 1 : byte), P256, true, ['verify']));
    await attempt('raw, on P-384', () => subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-384' }, true, ['verify']));
    await attempt('raw, the point at infinity', () => subtle.importKey('raw', new Uint8Array([0]), P256, true, ['verify']));
    await attempt('raw, x of p', () => subtle.importKey('raw', fromHex('02ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), P256, true, ['verify']));
    await attempt('spki, on P-384', async () => subtle.importKey('spki', await subtle.exportKey('spki', checker), { name: 'ECDSA', namedCurve: 'P-384' }, true, ['verify']));
    await attempt('spki, no parameters', () => subtle.importKey('spki', fromHex('304f300906072a8648ce3d0201034200' + hex(raw)), P256, true, ['verify']));
    await attempt('spki, Ed25519\'s identifier', () => subtle.importKey('spki', fromHex('302a300506032b6570032100' + '00'.repeat(32)), P256, true, ['verify']));
    await attempt('pkcs8, usage verify', () => subtle.importKey('pkcs8', p256Pkcs8('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721'), P256, true, ['verify']));
    await attempt('pkcs8, a key of 0', () => subtle.importKey('pkcs8', p256Pkcs8('00'.repeat(32)), P256, true, ['sign']));
    await attempt('pkcs8, a key of n', () => subtle.importKey('pkcs8', p256Pkcs8('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'), P256, true, ['sign']));
    await attempt('pkcs8, version 2 inside', () => subtle.importKey('pkcs8', fromHex('3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201020420' + 'c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721'), P256, true, ['sign']));
    await attempt('pkcs8, P-384 named inside', () => subtle.importKey('pkcs8', fromHex('304a020100301306072a8648ce3d020106082a8648ce3d0301070430302e0201010420' + 'c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721' + 'a00706052b81040022'), P256, true, ['sign']));
    await attempt('jwk, kty', () => subtle.importKey('jwk', { ...jwk, kty: 'OKP' }, P256, true, ['sign']));
    await attempt('jwk, crv', () => subtle.importKey('jwk', { ...jwk, crv: 'P-384' }, P256, true, ['sign']));
    await attempt('jwk, alg ES384', () => subtle.importKey('jwk', { ...jwk, alg: 'ES384' }, P256, true, ['sign']));
    await attempt('jwk, alg ES256', async () => shape(await subtle.importKey('jwk', { ...jwk, alg: 'ES256' }, P256, true, ['sign'])));
    await attempt('jwk, use enc', () => subtle.importKey('jwk', { ...jwk, use: 'enc' }, P256, true, ['sign']));
    await attempt('jwk, x of another point', () => subtle.importKey('jwk', { ...jwk, y: jwk.y.replace(/^./, 'A') }, P256, true, ['sign']));
    await attempt('jwk, d short', () => subtle.importKey('jwk', { ...jwk, d: jwk.d.slice(2) }, P256, true, ['sign']));
    await attempt('jwk, d with usage verify', () => subtle.importKey('jwk', jwk, P256, true, ['verify']));
    await attempt('sign with a public key', () => subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, checker, message));
    await attempt('sign without a hash', () => subtle.sign('ECDSA', signer, message));
    await attempt('verify, 63 bytes', () => subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, checker, rfc.slice(0, 63), message));
    await attempt('verify, s of 0', () => subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, checker, new Uint8Array([...rfc.slice(0, 32), ...new Uint8Array(32)]), message));
    await attempt('export pkcs8 of a public key', () => subtle.exportKey('pkcs8', checker));

    // RFC 5903 §8.1: two P-256 keys and the secret they share.
    const ECDH  = { name: 'ECDH', namedCurve: 'P-256' }
        , mine  = await subtle.importKey('pkcs8', p256Pkcs8('c88f01f510d9ac3f70a292daa2316de544e9aab8afe84049c62a9c57862d1433'), ECDH, true, ['deriveBits', 'deriveKey'])
        , yours = await subtle.importKey('pkcs8', p256Pkcs8('c6ef9c5d78ae012a011164acb397ce2088685d8f06bf9be0b283ab46476bee53'), ECDH, true, ['deriveBits'])
        , theirs = async (key) => {
            const exported = await subtle.exportKey('jwk', key);

            return subtle.importKey('jwk', { kty: 'EC', crv: exported.crv, x: exported.x, y: exported.y }, ECDH, true, []);
        };

    const yoursPublic = await theirs(yours)
        , minePublic  = await theirs(mine);

    await attempt('RFC 5903, one way', () => subtle.deriveBits({ name: 'ECDH', public: yoursPublic }, mine, 256));
    await attempt('RFC 5903, the other', () => subtle.deriveBits({ name: 'ECDH', public: minePublic }, yours, null));
    await attempt('RFC 5903, 100 bits', () => subtle.deriveBits({ name: 'ECDH', public: yoursPublic }, mine, 100));
    await attempt('ECDH deriveKey', async () => {
        const key = await subtle.deriveKey({ name: 'ECDH', public: yoursPublic }, mine, { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);

        return shape(key) + ' ' + hex(await subtle.exportKey('raw', key));
    });
    await attempt('ECDH public jwk', async () => sorted(await subtle.exportKey('jwk', yoursPublic)));
    await attempt('ECDH, 257 bits', () => subtle.deriveBits({ name: 'ECDH', public: yoursPublic }, mine, 257));
    await attempt('ECDH, public is a private key', () => subtle.deriveBits({ name: 'ECDH', public: yours }, mine, 256));
    await attempt('ECDH, public is an ECDSA key', () => subtle.deriveBits({ name: 'ECDH', public: checker }, mine, 256));
    await attempt('ECDH, raw with a usage', () => subtle.importKey('raw', raw, ECDH, true, ['deriveBits']));
    await attempt('ECDH, jwk use sig', async () => subtle.importKey('jwk', { ...await subtle.exportKey('jwk', mine), use: 'sig' }, ECDH, true, ['deriveBits']));

    // Generated pairs, on each curve.
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, false, ['sign', 'verify']);

    await attempt('P-384 generated', () => shape(pair.privateKey) + ' ' + shape(pair.publicKey));
    await attempt('P-384, signed and verified', async () => subtle.verify({ name: 'ECDSA', hash: 'SHA-384' }, pair.publicKey, await subtle.sign({ name: 'ECDSA', hash: 'SHA-384' }, pair.privateKey, message), message));
    await attempt('generated, usage deriveBits', () => subtle.generateKey(P256, true, ['sign', 'deriveBits']));
    await attempt('generated, a curve not supported', () => subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-192' }, true, ['sign']));
    await attempt('generated, no curve', () => subtle.generateKey({ name: 'ECDSA' }, true, ['sign']));

    const exchange = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-521' }, true, ['deriveBits']);

    await attempt('P-521 generated', () => shape(exchange.privateKey) + ' ' + shape(exchange.publicKey));
    await attempt('P-521, a secret of 66 bytes', async () => (await subtle.deriveBits({ name: 'ECDH', public: exchange.publicKey }, exchange.privateKey, null)).byteLength);
    await attempt('P-521, the curves differ', () => subtle.deriveBits({ name: 'ECDH', public: yoursPublic }, exchange.privateKey, 256));
}

main();
