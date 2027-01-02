// rsa-check.js
// Checks crypto's RSA (crypto/rsa.esx.js) against Node's own crypto, with keys of
// Node's of 1024 and 2048 bits: RSASSA-PKCS1-v1_5's signatures byte for byte with each
// hash, RSA-PSS and RSA-OAEP both ways round (what one side signs or encrypts, the
// other verifies or decrypts), a wrong label or salt length refused, and then keys the
// module makes itself, which Node must take and sign with. The module runs under Node
// here; tests/crypto's rsa fixture runs it under cscript, through crypto.subtle.
//
// Usage: node tests/tools/rsa-check.js [keys]   (keys: 2 of each length)

'use strict';

const path       = require('path');
const url        = require('url');
const nodeCrypto = require('crypto');

const keys = Number(process.argv[2] || 2);

const HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

let failures = 0, checks = 0;

const moduleAt = (name) => import(url.pathToFileURL(path.join(__dirname, '..', '..', 'crypto', name)).href);
const random   = (count) => Array.from(nodeCrypto.randomBytes(count));
const nodeHash = (hash) => hash.replace('-', '').toLowerCase();

/*
 * check
 * Counts one check, and prints it when it fails: the first 20 of them.
 */
function check(label, got, wanted) {
    ++checks;

    if(got !== wanted) {
        ++failures;

        if(failures <= 20)
            console.log('FAILED ' + label + ': got ' + got + ', wanted ' + wanted);
    }
}

/*
 * checkKey
 * One of Node's keys through every scheme and hash, both ways round.
 */
function checkKey(rsa, big, bits) {
    const { privateKey, publicKey } = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: bits })
        , jwk = privateKey.export({ format: 'jwk' })
        , key = {};

    members: for(const member of ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'])
        key[member] = big.fromBytes(Array.from(Buffer.from(jwk[member], 'base64url')));

    check(bits + ': a valid key', rsa.validPrivateKey(key), true);

    hashes: for(const hash of HASHES) {
        const message = nodeCrypto.randomBytes(37)
            , short   = message.subarray(0, 16)
            , size    = nodeCrypto.createHash(nodeHash(hash)).digest().length
            , label   = bits + ', ' + hash + ': ';

        check(label + 'RSASSA-PKCS1-v1_5 signature', Buffer.from(rsa.pkcs1Sign(key, hash, Array.from(message))).toString('hex'), nodeCrypto.sign(nodeHash(hash), message, privateKey).toString('hex'));
        check(label + 'RSASSA-PKCS1-v1_5, another message', rsa.pkcs1Verify(key, hash, [...message, 0], rsa.pkcs1Sign(key, hash, Array.from(message))), false);

        const ours   = rsa.pssSign(key, hash, Array.from(message), random(20))
            , theirs = nodeCrypto.sign(nodeHash(hash), message, { key: privateKey, padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 });

        check(label + 'RSA-PSS, ours verified by Node', nodeCrypto.verify(nodeHash(hash), message, { key: publicKey, padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 20 }, Buffer.from(ours)), true);
        check(label + 'RSA-PSS, Node\'s verified', rsa.pssVerify(key, hash, Array.from(message), Array.from(theirs), 32), true);
        check(label + 'RSA-PSS, another salt length', rsa.pssVerify(key, hash, Array.from(message), Array.from(theirs), 31), false);

        // OAEP needs room for two hashes and two bytes besides the message.
        if(bits / 8 < 2 * size + 2 + short.length)
            continue hashes;

        const sealed = rsa.oaepEncrypt(key, hash, Array.from(short), [1, 2, 3], random(size))
            , theirSealed = nodeCrypto.publicEncrypt({ key: publicKey, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: nodeHash(hash) }, short);

        check(label + 'RSA-OAEP, ours opened by Node', nodeCrypto.privateDecrypt({ key: privateKey, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: nodeHash(hash), oaepLabel: Buffer.from([1, 2, 3]) }, Buffer.from(sealed)).toString('hex'), short.toString('hex'));
        check(label + 'RSA-OAEP, Node\'s opened', Buffer.from(rsa.oaepDecrypt(key, hash, Array.from(theirSealed), [])).toString('hex'), short.toString('hex'));
        check(label + 'RSA-OAEP, another label', rsa.oaepDecrypt(key, hash, Array.from(theirSealed), [9]), null);
    } // :hashes
}

/*
 * main
 * Loads the modules, without Node's warning for an ESX file read as a module.
 */
async function main() {
    process.removeAllListeners('warning');

    const rsa = await moduleAt('rsa.esx.js')
        , big = await moduleAt('bignum.esx.js');

    keying: for(let index = 0; index < keys; ++index) {
        checkKey(rsa, big, 1024);
        checkKey(rsa, big, 2048);
    }

    // Keys of the module's own, which Node must take.
    const e = big.fromBytes([1, 0, 1]);

    making: for(const bits of [512, 1024, 1536]) {
        const key    = rsa.makePrivateKey(bits, e, random)
            , base64 = (limbs) => Buffer.from(rsa.numberBytes(limbs)).toString('base64url')
            , jwk    = { kty: 'RSA' };

        members: for(const member of ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'])
            jwk[member] = base64(key[member]);

        const secret  = nodeCrypto.createPrivateKey({ key: jwk, format: 'jwk' })
            , message = Buffer.from('a message');

        check(bits + ': our key, its length', rsa.bits(key.n), bits);
        check(bits + ': our key, valid', rsa.validPrivateKey(key), true);
        check(bits + ': our key, Node signs with it', rsa.pkcs1Verify(key, 'SHA-256', Array.from(message), Array.from(nodeCrypto.sign('sha256', message, secret))), true);
    } // :making

    console.log(checks + ' checks, ' + failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
