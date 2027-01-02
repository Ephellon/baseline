// @compiled-only
// crypto.subtle's RSA algorithms (Web Cryptography §20 to §22): RSASSA-PKCS1-v1_5,
// RSA-PSS and RSA-OAEP, with a 1024-bit key Node made, the spki, pkcs8 and jwk formats
// both ways, a generated pair, and the errors, in the order the standard checks for
// them. An RSASSA-PKCS1-v1_5 signature is the same in every engine; RSA-PSS's salt and
// RSA-OAEP's seed are random, so those are checked by verifying and decrypting.

const subtle = crypto.subtle;

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => (byte < 16 ? '0' : '') + byte.toString(16)).join('');

// An object's JSON with its keys sorted, at every depth; a Uint8Array as its bytes.
const sorted = (value) => JSON.stringify(value, (key, member) => member instanceof Uint8Array ? Array.from(member) : member !== null && typeof member === 'object' && !Array.isArray(member) ? Object.fromEntries(Object.keys(member).sort().map((name) => [name, member[name]])) : member);

async function attempt(label, run) {
    try {
        const value = await run();

        console.log(label, '->', value instanceof ArrayBuffer ? hex(value) : value);
    } catch(error) {
        console.log(label, '->', error.name);
    }
}

// A key's attributes, the same in both engines.
const shape = (key) => sorted({ type: key.type, extractable: key.extractable, algorithm: key.algorithm, usages: key.usages });

// The key, as Node gave it.
const JWK = {
    kty: 'RSA'
    , n: 'vVpGfvTJa03FMqEtr39NsVA8s8lLo7CP6-CFT5BDayHCsleLVTqx2hwIklM-fL7SywNYQi8u1VseCyMv6OKPbq75uyWy2fmr7U1kv6kF_nlNuBIae9TZGXWlUETDSXxOxEokWC1he7eB1_WD5m3RjWizydmYbfwaax3m0SEat10'
    , e: 'AQAB'
    , d: 'lrtoZuPh-yNbmWQpBA1pAX-H8u6I4fNJflGqjZ2frYaggGukJOKmdaPfRuwxUAhvsOAmv_jjZUA1eFQ4bUD9P5WeCczipND4EDsoFZfT7SHRPIDEamt1-7-fwC7bFMMIQHFyH2Z3MZtWiD78ZJZX-mfwlFPlBca4WQP9I3nh2Zk'
    , p: '6mr6uj2VbuKkg_sKu5vemSZKAHIipBnq5MBd3ApHB__nmBB-Je8vprMQ-f1-A12lc5Tec-pRLd6I-IGoutTBhw'
    , q: 'zskl8RgVqYeIsycu7TDxasQhL39oeLYeGZPLmeyaoXepaKVZ1bc2D1W-DdhCYfh7DRn91eM30zMAwSdK5BVI-w'
    , dp: 'WB3Mj9N0Z5EkXEQynaESxKji6lX89YiUhlZVMdBfMP-d08hnUuUdGWF4QTBrfOJnvhG4qQPsbfyXqio6_bfZ4w'
    , dq: 'Y-x1hjSCO0LAPvo_ReTxtAsEkkQ6AqLWlruBlmbsLfx6A5RrfcejuvNO_Le1FEyTgbg-nf3HeypZQf0vxlm2ww'
    , qi: 'S88e4a5rlTQNN8beNiezDbHJrIgGB9CFWT2L-qAKDIHhfouP9193NMC36PsBS3DTg3iMdZAZymwRElb35AJC6Q'
};

const PUBLIC = { kty: 'RSA', n: JWK.n, e: JWK.e };
const PKCS1  = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

/*
 * main
 * Runs the checks in order: RSASSA-PKCS1-v1_5, the formats, RSA-PSS, RSA-OAEP, the
 * errors, and a generated pair.
 */
async function main() {
    const message = new TextEncoder().encode('a message')
        , signer  = await subtle.importKey('jwk', JWK, PKCS1, true, ['sign'])
        , checker = await subtle.importKey('jwk', PUBLIC, PKCS1, true, ['verify']);

    await attempt('shapes', () => shape(signer) + ' ' + shape(checker));

    hashes: for(const hash of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        const key       = await subtle.importKey('jwk', JWK, { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['sign'])
            , verifier  = await subtle.importKey('jwk', PUBLIC, { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['verify'])
            , signature = await subtle.sign('RSASSA-PKCS1-v1_5', key, message);

        console.log('RSASSA-PKCS1-v1_5 with ' + hash + ':', hex(signature));
        await attempt('  verify', () => subtle.verify('RSASSA-PKCS1-v1_5', verifier, signature, message));
        await attempt('  another message', () => subtle.verify('RSASSA-PKCS1-v1_5', verifier, signature, new TextEncoder().encode('a messagf')));
    } // :hashes

    // The formats, both ways.
    await attempt('spki', () => subtle.exportKey('spki', checker));
    await attempt('pkcs8', async () => hex(await subtle.exportKey('pkcs8', signer)).slice(0, 60));
    await attempt('jwk, as Node gave it', async () => sorted(await subtle.exportKey('jwk', signer)) === sorted({ ...JWK, alg: 'RS256', ext: true, key_ops: ['sign'] }));
    await attempt('public jwk', async () => sorted(await subtle.exportKey('jwk', checker)));
    await attempt('spki back', async () => shape(await subtle.importKey('spki', await subtle.exportKey('spki', checker), PKCS1, true, ['verify'])));
    await attempt('pkcs8 back', async () => {
        const key = await subtle.importKey('pkcs8', await subtle.exportKey('pkcs8', signer), PKCS1, true, ['sign']);

        return hex(await subtle.sign('RSASSA-PKCS1-v1_5', key, message)) === hex(await subtle.sign('RSASSA-PKCS1-v1_5', signer, message));
    });

    // RSA-PSS: random salts, so verified both ways round.
    const pss      = await subtle.importKey('jwk', JWK, { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['sign'])
        , pssCheck = await subtle.importKey('spki', await subtle.exportKey('spki', checker), { name: 'RSA-PSS', hash: 'SHA-256' }, true, ['verify']);

    await attempt('RSA-PSS, salt 32', async () => subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, pssCheck, await subtle.sign({ name: 'RSA-PSS', saltLength: 32 }, pss, message), message));
    await attempt('RSA-PSS, salt 0, the same twice', async () => hex(await subtle.sign({ name: 'RSA-PSS', saltLength: 0 }, pss, message)) === hex(await subtle.sign({ name: 'RSA-PSS', saltLength: 0 }, pss, message)));
    await attempt('RSA-PSS, checked with another salt length', async () => subtle.verify({ name: 'RSA-PSS', saltLength: 20 }, pssCheck, await subtle.sign({ name: 'RSA-PSS', saltLength: 32 }, pss, message), message));
    await attempt('RSA-PSS, a salt too long', () => subtle.sign({ name: 'RSA-PSS', saltLength: 100 }, pss, message));
    await attempt('RSA-PSS jwk', async () => (await subtle.exportKey('jwk', pssCheck)).alg);

    // RSA-OAEP: random seeds, so checked by decrypting.
    const oaep   = await subtle.importKey('jwk', PUBLIC, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['encrypt', 'wrapKey'])
        , opener = await subtle.importKey('jwk', JWK, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt', 'unwrapKey'])
        , label  = new TextEncoder().encode('a label')
        , sealed = await subtle.encrypt({ name: 'RSA-OAEP', label }, oaep, message);

    await attempt('RSA-OAEP, opened', async () => new TextDecoder().decode(await subtle.decrypt({ name: 'RSA-OAEP', label }, opener, sealed)));
    await attempt('RSA-OAEP, another label', () => subtle.decrypt({ name: 'RSA-OAEP' }, opener, sealed));
    await attempt('RSA-OAEP, a changed byte', () => subtle.decrypt({ name: 'RSA-OAEP', label }, opener, new Uint8Array(sealed).map((byte, at) => at === 9 ? byte ^ 1 : byte)));
    await attempt('RSA-OAEP, the longest message', async () => (await subtle.decrypt({ name: 'RSA-OAEP' }, opener, await subtle.encrypt({ name: 'RSA-OAEP' }, oaep, new Uint8Array(62)))).byteLength);
    await attempt('RSA-OAEP, a byte more', () => subtle.encrypt({ name: 'RSA-OAEP' }, oaep, new Uint8Array(63)));
    await attempt('RSA-OAEP, a key wrapped', async () => {
        const aes       = await subtle.importKey('raw', new Uint8Array(16), 'AES-GCM', true, ['encrypt'])
            , wrapped   = await subtle.wrapKey('raw', aes, oaep, { name: 'RSA-OAEP' })
            , unwrapped = await subtle.unwrapKey('raw', wrapped, opener, { name: 'RSA-OAEP' }, 'AES-GCM', true, ['encrypt']);

        return wrapped.byteLength + ' ' + hex(await subtle.exportKey('raw', unwrapped));
    });
    await attempt('RSA-OAEP jwk', async () => (await subtle.exportKey('jwk', oaep)).alg);

    // Errors, in the order the standard checks them.
    await attempt('raw', () => subtle.importKey('raw', new Uint8Array(4), PKCS1, true, ['verify']));
    await attempt('spki, usage sign', async () => subtle.importKey('spki', await subtle.exportKey('spki', checker), PKCS1, true, ['sign']));
    await attempt('jwk, kty', () => subtle.importKey('jwk', { ...JWK, kty: 'EC' }, PKCS1, true, ['sign']));
    await attempt('jwk, alg RS384', () => subtle.importKey('jwk', { ...JWK, alg: 'RS384' }, PKCS1, true, ['sign']));
    await attempt('jwk, alg PS256', () => subtle.importKey('jwk', { ...JWK, alg: 'PS256' }, PKCS1, true, ['sign']));
    await attempt('jwk, no p', () => subtle.importKey('jwk', { ...JWK, p: void null }, PKCS1, true, ['sign']));
    await attempt('jwk, d with usage verify', () => subtle.importKey('jwk', JWK, PKCS1, true, ['verify']));
    await attempt('jwk, a qi that does not fit', () => subtle.importKey('jwk', { ...JWK, qi: JWK.dp }, PKCS1, true, ['sign']));
    await attempt('jwk, e even', () => subtle.importKey('jwk', { ...PUBLIC, e: 'AQAA' }, PKCS1, true, ['verify']));
    await attempt('sign with a public key', () => subtle.sign('RSASSA-PKCS1-v1_5', checker, message));
    await attempt('verify, a byte short', async () => subtle.verify('RSASSA-PKCS1-v1_5', checker, (await subtle.sign('RSASSA-PKCS1-v1_5', signer, message)).slice(1), message));
    await attempt('export pkcs8 of a public key', () => subtle.exportKey('pkcs8', checker));
    await attempt('export spki of a private key', () => subtle.exportKey('spki', signer));
    await attempt('generate, 511 bits', () => subtle.generateKey({ ...PKCS1, modulusLength: 511, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign']));
    await attempt('generate, an even exponent', () => subtle.generateKey({ ...PKCS1, modulusLength: 512, publicExponent: new Uint8Array([1, 0, 0]) }, true, ['sign']));
    await attempt('generate, an exponent as a number', () => subtle.generateKey({ ...PKCS1, modulusLength: 512, publicExponent: 65537 }, true, ['sign']));
    await attempt('generate, usage encrypt', () => subtle.generateKey({ ...PKCS1, modulusLength: 512, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'encrypt']));

    // A generated pair, of the smallest length Node makes.
    const pair = await subtle.generateKey({ name: 'RSA-PSS', hash: 'SHA-1', modulusLength: 512, publicExponent: new Uint8Array([3]) }, true, ['sign', 'verify']);

    await attempt('generated', () => shape(pair.privateKey) + ' ' + shape(pair.publicKey));
    await attempt('generated, signed and verified', async () => subtle.verify({ name: 'RSA-PSS', saltLength: 20 }, pair.publicKey, await subtle.sign({ name: 'RSA-PSS', saltLength: 20 }, pair.privateKey, message), message));
    await attempt('generated, its jwk', async () => Object.keys(await subtle.exportKey('jwk', pair.privateKey)).sort().join(' '));
}

main();
