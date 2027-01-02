// @compiled-only
// "use powershell": crypto.subtle hands RSA key generation, RSA's private operations
// and PBKDF2 to .NET, through one PowerShell process, and the answers are the same as
// without it: Node's, which ignores the flag. The work ESX would take minutes over (a
// 2048-bit key, 600,000 iterations) shows it went to .NET, since the run would outlast
// the runner's limit otherwise. What .NET can't do stays in ESX: a public exponent
// other than 65537, an RSA-PSS salt of another length, an RSA-OAEP label, a PBKDF2
// salt shorter than 8 bytes. "use crypto" is on too, so its seed comes from the same
// process.
"use crypto";
"use powershell";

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

// The key tests\crypto\fixtures\rsa.esx.js uses, as Node gave it.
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

// "a message", and bytes for salts and labels.
const MESSAGE = new Uint8Array([97, 32, 109, 101, 115, 115, 97, 103, 101])
    , SALT    = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);

/*
 * main
 * Runs the checks in order: a new key, RSASSA-PKCS1-v1_5, RSA-PSS, RSA-OAEP, PBKDF2,
 * and the work that stays in ESX.
 */
async function main() {
    const pair = await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);

    await attempt('a new 2048-bit key', () => pair.privateKey.algorithm.modulusLength + ' bits, exponent ' + Array.from(pair.privateKey.algorithm.publicExponent).join());
    await attempt('its signature verifies', async () => subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, await subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, MESSAGE), MESSAGE));

    hashes: for(const hash of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        const signer = await subtle.importKey('jwk', JWK, { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['sign']);

        await attempt('RSASSA-PKCS1-v1_5 with ' + hash, () => subtle.sign('RSASSA-PKCS1-v1_5', signer, MESSAGE));
    } // :hashes

    const pssSigner   = await subtle.importKey('jwk', JWK, { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['sign'])
        , pssVerifier = await subtle.importKey('jwk', PUBLIC, { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['verify']);

    salts: for(const saltLength of [32, 20]) {
        const signature = await subtle.sign({ name: 'RSA-PSS', saltLength }, pssSigner, MESSAGE);

        await attempt('RSA-PSS with a salt of ' + saltLength + ' verifies', () => subtle.verify({ name: 'RSA-PSS', saltLength }, pssVerifier, signature, MESSAGE));
    } // :salts

    const decrypter = await subtle.importKey('jwk', JWK, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt', 'unwrapKey'])
        , encrypter = await subtle.importKey('jwk', PUBLIC, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt', 'wrapKey']);

    labels: for(const label of [void null, new Uint8Array(0), new Uint8Array([1, 2, 3])]) {
        const algorithm = label === void null ? { name: 'RSA-OAEP' } : { name: 'RSA-OAEP', label };

        await attempt('RSA-OAEP with ' + (label === void null ? 'no label' : 'a label of ' + label.length), async () => hex(await subtle.decrypt(algorithm, decrypter, await subtle.encrypt(algorithm, encrypter, MESSAGE))));
    } // :labels

    await attempt('RSA-OAEP of bytes that are not a message', () => subtle.decrypt({ name: 'RSA-OAEP' }, decrypter, new Uint8Array(128)));

    const aes     = await subtle.importKey('raw', SALT, 'AES-GCM', true, ['encrypt'])
        , wrapped = await subtle.wrapKey('raw', aes, encrypter, { name: 'RSA-OAEP' });

    await attempt('an AES key unwrapped', async () => subtle.exportKey('raw', await subtle.unwrapKey('raw', wrapped, decrypter, { name: 'RSA-OAEP' }, 'AES-GCM', true, ['encrypt'])));

    const password = await subtle.importKey('raw', MESSAGE, 'PBKDF2', false, ['deriveBits', 'deriveKey']);

    await attempt('PBKDF2 with SHA-256, 600,000 iterations', () => subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: 600000 }, password, 256));
    await attempt('and as a key', async () => subtle.exportKey('raw', await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: 600000 }, password, { name: 'AES-GCM', length: 256 }, true, ['encrypt'])));
    await attempt('PBKDF2 with SHA-512, a salt of 8', () => subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: SALT.slice(0, 8), iterations: 1000 }, password, 512));
    await attempt('PBKDF2 with SHA-1, a salt of 4, in ESX', () => subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-1', salt: SALT.slice(0, 4), iterations: 1000 }, password, 160));

    const odd = await subtle.generateKey({ name: 'RSA-OAEP', hash: 'SHA-1', modulusLength: 512, publicExponent: new Uint8Array([3]) }, true, ['encrypt', 'decrypt']);

    await attempt('a key with the exponent 3, in ESX', () => odd.privateKey.algorithm.modulusLength + ' bits, exponent ' + Array.from(odd.privateKey.algorithm.publicExponent).join());

    const small = await subtle.importKey('pkcs8', await subtle.exportKey('pkcs8', odd.privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, false, ['sign']);

    await attempt('RSASSA-PKCS1-v1_5 with SHA-512 on 512 bits', () => subtle.sign('RSASSA-PKCS1-v1_5', small, MESSAGE));
}

main();
