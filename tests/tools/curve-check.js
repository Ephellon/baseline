// curve-check.js
// Checks crypto's elliptic curves against Node's own crypto: the domain parameters
// (each base point on its curve, with the order its n says), RFC 6979's ECDSA
// signature and RFC 8032's and RFC 7748's test vectors, and then random keys of
// Node's for each curve: the public key of a private one, shared secrets, compressed
// points, and signatures both ways, Ed25519's byte for byte. The modules
// (crypto/ec.esx.js, crypto/curve25519.esx.js) run under Node here; tests/crypto's
// fixtures run them under cscript, through crypto.subtle.
//
// Usage: node tests/tools/curve-check.js [keys]   (keys: 8 of each kind)

'use strict';

const path       = require('path');
const url        = require('url');
const nodeCrypto = require('crypto');

const keys = Number(process.argv[2] || 8);

let failures = 0, checks = 0;

const hex      = (bytes) => Buffer.from(bytes).toString('hex');
const fromHex  = (text) => Array.from(Buffer.from(text, 'hex'));
const moduleAt = (name) => import(url.pathToFileURL(path.join(__dirname, '..', '..', 'crypto', name)).href);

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

// Node's names for the curves, and the hash each is checked with besides SHA-256.
const NIST = [['P-256', 'prime256v1', 'SHA-256'], ['P-384', 'secp384r1', 'SHA-384'], ['P-521', 'secp521r1', 'SHA-512']];

/*
 * checkNist
 * The NIST curves: their parameters, RFC 6979 A.2.5, and Node's random keys.
 */
function checkNist(ec, big) {
    nist: for(const [name, nodeName, hash] of NIST) {
        const c     = ec.curveOf(name)
            , base  = ec.publicPoint(c, [1])
            , minus = ec.publicPoint(c, big.subtract(c.n, [1]));

        check(name + ': G on the curve', ec.decodePoint(c, ec.encodePoint(c, base)) !== null, true);
        check(name + ': [n]G is the point at infinity', ec.publicPoint(c, c.n), null);
        check(name + ': [n - 1]G is -G', String(minus.x) === String(base.x) && String(minus.y) !== String(base.y), true);

        keying: for(let index = 0; index < keys; ++index) {
            const a     = nodeCrypto.createECDH(nodeName)
                , b     = nodeCrypto.createECDH(nodeName)
                , used  = index % 2 === 0 ? 'SHA-256' : hash;

            a.generateKeys();
            b.generateKeys();

            const d       = big.fromBytes(Array.from(a.getPrivateKey()))
                , point   = ec.decodePoint(c, Array.from(a.getPublicKey()))
                , packed  = nodeCrypto.ECDH.convertKey(a.getPublicKey(), nodeName, void 0, void 0, 'compressed')
                , jwk     = { kty: 'EC', crv: name, d: a.getPrivateKey().toString('base64url'), x: a.getPublicKey().subarray(1, 1 + c.bytes).toString('base64url'), y: a.getPublicKey().subarray(1 + c.bytes).toString('base64url') }
                , secret  = nodeCrypto.createPrivateKey({ key: jwk, format: 'jwk' })
                , message = nodeCrypto.randomBytes(index * 13)
                , theirs  = nodeCrypto.sign(used.replace('-', ''), message, { key: secret, dsaEncoding: 'ieee-p1363' })
                , mine    = ec.ecdsaSign(c, used, d, Array.from(message));

            check(name + ': public key', hex(ec.encodePoint(c, ec.publicPoint(c, d))), a.getPublicKey('hex'));
            check(name + ': shared secret', hex(ec.ecdh(c, d, ec.decodePoint(c, Array.from(b.getPublicKey())))), a.computeSecret(b.getPublicKey()).toString('hex'));
            check(name + ': compressed point', hex(ec.encodePoint(c, ec.decodePoint(c, Array.from(packed)))), a.getPublicKey('hex'));
            check(name + ': Node\'s signature, ' + used, ec.ecdsaVerify(c, used, point, Array.from(theirs), Array.from(message)), true);
            check(name + ': our signature, ' + used, nodeCrypto.verify(used.replace('-', ''), message, { key: nodeCrypto.createPublicKey(secret), dsaEncoding: 'ieee-p1363' }, Buffer.from(mine)), true);
            check(name + ': our signature, changed', ec.ecdsaVerify(c, used, point, mine.map((byte, at) => at === 5 ? byte ^ 1 : byte), Array.from(message)), false);
        } // :keying
    } // :nist

    // RFC 6979 A.2.5: P-256 with SHA-256, the message "sample".
    const c = ec.curveOf('P-256')
        , d = big.fromBytes(fromHex('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721'));

    check('RFC 6979 A.2.5', hex(ec.ecdsaSign(c, 'SHA-256', d, Array.from(Buffer.from('sample')))), 'efd48b2aacb6a8fd1140dd9cd45e81d69d2c877b56aaf991c34d0ea84eaf3716f7cb1c942d657c41d436c7a1b6e29f65f3e900dbb9aff4064dc4ab2f843acda8');
}

/*
 * checkCurve25519
 * Ed25519 and X25519: RFC 8032's first test, RFC 7748's, and Node's random keys.
 */
function checkCurve25519(curves) {
    const seed = fromHex('9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60')
        , key  = curves.ed25519PublicKey(seed);

    check('RFC 8032 test 1, public key', hex(key), 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a');
    check('RFC 8032 test 1, signature', hex(curves.ed25519Sign(seed, key, [])), 'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b');
    check('RFC 7748 §5.2', hex(curves.x25519(fromHex('a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4'), fromHex('e6db6867583030db3594c1a424b15f7c726624ec26b3353b10a903a6d0ab1c4c'))), 'c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552');

    keying: for(let index = 0; index < keys; ++index) {
        const pair      = nodeCrypto.generateKeyPairSync('ed25519')
            , secret    = Array.from(pair.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(16))
            , publicKey = Array.from(pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(12))
            , message   = Array.from(nodeCrypto.randomBytes(index * 7))
            , theirs    = Array.from(nodeCrypto.sign(null, Buffer.from(message), pair.privateKey));

        check('Ed25519: public key', hex(curves.ed25519PublicKey(secret)), hex(publicKey));
        check('Ed25519: signature', hex(curves.ed25519Sign(secret, publicKey, message)), hex(theirs));
        check('Ed25519: Node\'s signature', curves.ed25519Verify(publicKey, theirs, message), true);
        check('Ed25519: another message', curves.ed25519Verify(publicKey, theirs, [...message, 0]), false);

        const a      = nodeCrypto.generateKeyPairSync('x25519')
            , b      = nodeCrypto.generateKeyPairSync('x25519')
            , mine   = Array.from(a.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(16))
            , other  = Array.from(b.publicKey.export({ format: 'der', type: 'spki' }).subarray(12));

        check('X25519: shared secret', hex(curves.x25519(mine, other)), nodeCrypto.diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey }).toString('hex'));
    } // :keying
}

/*
 * main
 * Loads the modules, without Node's warning for an ESX file read as a module.
 */
async function main() {
    process.removeAllListeners('warning');

    checkNist(await moduleAt('ec.esx.js'), await moduleAt('bignum.esx.js'));
    checkCurve25519(await moduleAt('curve25519.esx.js'));

    console.log(checks + ' checks, ' + failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
