// curve25519-keys.esx.js
// crypto.subtle's Ed25519 (Web Cryptography §25) and X25519 (§26): their operations,
// and their keys in the raw, spki, pkcs8 and jwk formats. subtle.esx.js loads this the
// first time a method makes a key of either; curve25519.esx.js does the arithmetic,
// and der.esx.js reads and writes the formats.

import { DOMException } from './exceptions.esx.js';
import { randomHex } from './random.esx.js';
import { OCTETS, whole, write, readSpki, readPkcs8, writeSpki, writePkcs8 } from './der.esx.js';
import { ed25519PublicKey, ed25519Sign, ed25519Verify, x25519 } from './curve25519.esx.js';
import { KEYS, newKey, checkUsages, checkOnly, intersection, checkJwk, jwkOctets, base64url, firstBits, hexBytes } from './subtle.esx.js';

// Ed25519 and X25519 keys (§25.3, §26.3): their object identifiers (RFC 8410 §3), the
// usages of each kind of key, the JWK "use" their usages call for, and a private key's
// public key, from its 32 bytes. X25519's public key is X25519(a, 9) (RFC 7748 §6.1).
const OKP_KEYS = {
    'Ed25519':  { oid: '1.3.101.112', privateUsages: ['sign'], publicUsages: ['verify'], use: 'sig', derive: (seed) => ed25519PublicKey(seed) }
    , 'X25519': { oid: '1.3.101.110', privateUsages: ['deriveKey', 'deriveBits'], publicUsages: [], use: 'enc', derive: (seed) => x25519(seed, [9, ...new Array(31).fill(0)]) }
};

/**
 * The public key of an Ed25519 or X25519 key's slots: its own bytes, or a private key's,
 * worked out once.
 *
 * @param {object} key - the key's slots
 * @returns {number[]}
 */
function okpPublicKey(key /*:object*/) /*:number[]*/ {
    if(key.type === 'public')
        return key.handle;

    if(key.publicKey === void null)
        key.publicKey = OKP_KEYS[key.algorithm.name].derive(key.handle);

    return key.publicKey;
}

/**
 * The key operations of Ed25519 and X25519 (§25.3.3 to §25.3.5, §26.3.2 to §26.3.4):
 * key pairs of 32-byte keys, in the raw, spki, pkcs8 and jwk formats.
 *
 * @param {string} name - "Ed25519" or "X25519"
 * @returns {object}
 */
function okpKeyOperations(name /*:string*/) /*:object*/ {
    const curve = OKP_KEYS[name];

    return {
        generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, name);

            const seed       = hexBytes(randomHex(32).toLowerCase())
                , publicKey  = newKey('public', { name }, curve.derive(seed))
                , privateKey = newKey('private', { name }, seed)
                , publicSlots  = KEYS.get(publicKey)
                , privateSlots = KEYS.get(privateKey);

            publicSlots.extractable  = true;
            publicSlots.usages       = intersection(usages, curve.publicUsages);
            privateSlots.extractable = extractable;
            privateSlots.usages      = intersection(usages, curve.privateUsages);
            privateSlots.publicKey   = publicSlots.handle;

            // A CryptoKeyPair dictionary, its members by name.
            return { privateKey, publicKey };
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            if(format === 'spki') {
                checkOnly(usages, curve.publicUsages);

                const info = readSpki(data);

                if(info.algorithm !== curve.oid)
                    throw new DOMException("The key is not an " + name + " key.", 'DataError');

                if(info.parameters !== null)
                    throw new DOMException("An " + name + " key has no parameters.", 'DataError');

                if(info.key.length !== 32)
                    throw new DOMException("An " + name + " public key is 32 bytes.", 'DataError');

                return newKey('public', { name }, info.key);
            }

            if(format === 'pkcs8') {
                checkOnly(usages, curve.privateUsages);

                const info = readPkcs8(data);

                if(info.algorithm !== curve.oid)
                    throw new DOMException("The key is not an " + name + " key.", 'DataError');

                if(info.parameters !== null)
                    throw new DOMException("An " + name + " key has no parameters.", 'DataError');

                // RFC 8410 §7's CurvePrivateKey, an OCTET STRING of the 32 bytes.
                const seed = whole(info.key, OCTETS).content;

                if(seed.length !== 32)
                    throw new DOMException("An " + name + " private key is 32 bytes.", 'DataError');

                return newKey('private', { name }, seed);
            }

            if(format === 'jwk') {
                const secret = data.d !== void null;

                checkOnly(usages, secret ? curve.privateUsages : curve.publicUsages);

                if(data.kty !== 'OKP')
                    throw new DOMException("The JWK's \"kty\" is not \"OKP\".", 'DataError');

                if(data.crv !== name)
                    throw new DOMException("The JWK's \"crv\" is not \"" + name + "\".", 'DataError');

                if(true
                    && name === 'Ed25519'
                    && data.alg !== void null
                    && data.alg !== 'Ed25519'
                    && data.alg !== 'EdDSA'
                )
                    throw new DOMException("The JWK's \"alg\" is not \"Ed25519\" or \"EdDSA\".", 'DataError');

                checkJwk(data, curve.use, extractable, usages);

                // RFC 8037 §2: "x" in both, the public key, and "d" in a private one.
                const x = jwkOctets(data.x, 'x');

                if(x.length !== 32)
                    throw new DOMException("The JWK's \"x\" is not 32 bytes.", 'DataError');

                if(!secret)
                    return newKey('public', { name }, x);

                const seed = jwkOctets(data.d, 'd');

                if(seed.length !== 32)
                    throw new DOMException("The JWK's \"d\" is not 32 bytes.", 'DataError');

                const key   = newKey('private', { name }, seed)
                    , slots = KEYS.get(key);

                if(okpPublicKey(slots).join() !== x.join())
                    throw new DOMException("The JWK's \"x\" is not the public key of its \"d\".", 'DataError');

                return key;
            }

            if(format === 'raw') {
                checkOnly(usages, curve.publicUsages);

                if(data.length !== 32)
                    throw new DOMException("An " + name + " public key is 32 bytes.", 'DataError');

                return newKey('public', { name }, data);
            }

            throw new DOMException("An " + name + " key cannot be imported as " + format + ".", 'NotSupportedError');
        }

        , exportKey: (format, key) => {
            if(format === 'jwk') {
                const jwk = name === 'Ed25519' ? { alg: 'Ed25519', crv: name } : { crv: name };

                if(key.type === 'private')
                    jwk.d = base64url(key.handle);

                // A dictionary's members come in Web IDL's order, by name.
                jwk.ext     = key.extractable;
                jwk.key_ops = key.usages.slice();
                jwk.kty     = 'OKP';
                jwk.x       = base64url(okpPublicKey(key));

                return jwk;
            }

            if(true
                && format !== 'spki'
                && format !== 'pkcs8'
                && format !== 'raw'
            )
                throw new DOMException("An " + name + " key cannot be exported as " + format + ".", 'NotSupportedError');

            if(key.type !== (format === 'pkcs8' ? 'private' : 'public'))
                throw new DOMException("A " + key.type + " key cannot be exported as " + format + ".", 'InvalidAccessError');

            if(format === 'spki')
                return writeSpki(curve.oid, null, key.handle);

            return format === 'pkcs8' ? writePkcs8(curve.oid, null, write(OCTETS, key.handle)) : key.handle.slice();
        }
    };
}

// The operations of each algorithm, by name, for subtle.esx.js's ALGORITHMS.
export const OPERATIONS = {
    'Ed25519': {
        sign: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("Ed25519 signs with a private key.", 'InvalidAccessError');

            return ed25519Sign(key.handle, okpPublicKey(key), data);
        }

        , verify: (algorithm, key, signature, data) => {
            if(key.type !== 'public')
                throw new DOMException("Ed25519 verifies with a public key.", 'InvalidAccessError');

            return ed25519Verify(key.handle, signature, data);
        }
    }
    , 'X25519': {
        // Web Cryptography API §26.3.1 Derive Bits, whose checks come in this order.
        deriveBits: (algorithm, key, length) => {
            const publicKey = KEYS.get(algorithm.public);

            if(publicKey.type !== 'public')
                throw new DOMException("The public member is not a public key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== algorithm.name)
                throw new DOMException("The public key is not an X25519 key.", 'InvalidAccessError');

            if(length !== null && length > 256)
                throw new DOMException("X25519 gives 256 bits.", 'OperationError');

            if(key.type !== 'private')
                throw new DOMException("X25519 derives with a private key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== key.algorithm.name)
                throw new DOMException("The keys are not of one algorithm.", 'InvalidAccessError');

            const secret = x25519(key.handle, publicKey.handle);

            if(secret.every((byte) => byte === 0))
                throw new DOMException("The public key has a small order.", 'OperationError');

            return length === null ? secret : firstBits(secret, length);
        }
    }
};

OPERATIONS.Ed25519 = Object.assign(OPERATIONS.Ed25519, okpKeyOperations('Ed25519'));
OPERATIONS.X25519  = Object.assign(OPERATIONS.X25519, okpKeyOperations('X25519'));
