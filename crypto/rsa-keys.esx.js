// rsa-keys.esx.js
// crypto.subtle's RSA algorithms, RSASSA-PKCS1-v1_5 (Web Cryptography §20), RSA-PSS
// (§21) and RSA-OAEP (§22): their operations, and their keys in the spki, pkcs8 and
// jwk formats. subtle.esx.js loads this the first time a method makes a key of one of
// them; rsa.esx.js does the arithmetic, and der.esx.js reads and writes the formats.
// Under "use powershell", .NET makes the keys and does the private operations where it
// can (powershell.esx.js).

import { DOMException } from './exceptions.esx.js';
import { randomHex } from './random.esx.js';
import { HASHES } from './hashing.esx.js';
import { NULL, write, readSpki, readPkcs8, readRsaPublicKey, readRsaPrivateKey, writeSpki, writePkcs8, writeRsaPublicKey, writeRsaPrivateKey } from './der.esx.js';
import { numberBytes, numbersOf, bits, generationExponent, makePrivateKey, validPublicKey, validPrivateKey, pkcs1Sign, pkcs1Verify, pssSign, pssVerify, oaepEncrypt, oaepDecrypt } from './rsa.esx.js';
import { KEYS, newKey, checkUsages, checkOnly, intersection, checkJwk, jwkOctets, base64url, hexBytes } from './subtle.esx.js';
import { netAllowed, netRsaKey, netRsaSign, netRsaDecrypt } from './powershell.esx.js';

// RSA keys (§20.9, §21.4, §22.4): the usages of each kind of key, the JWK "use" their
// usages call for, and each JWK "alg", with the hash it names; and rsaEncryption
// (RFC 8017 §A.1), which all three kinds of key are identified by.
const RSA_KEYS = {
    'RSASSA-PKCS1-v1_5': { privateUsages: ['sign'], publicUsages: ['verify'], use: 'sig', algs: { 'RS1': 'SHA-1', 'RS256': 'SHA-256', 'RS384': 'SHA-384', 'RS512': 'SHA-512' } }
    , 'RSA-PSS':         { privateUsages: ['sign'], publicUsages: ['verify'], use: 'sig', algs: { 'PS1': 'SHA-1', 'PS256': 'SHA-256', 'PS384': 'SHA-384', 'PS512': 'SHA-512' } }
    , 'RSA-OAEP':        { privateUsages: ['decrypt', 'unwrapKey'], publicUsages: ['encrypt', 'wrapKey'], use: 'enc', algs: { 'RSA-OAEP': 'SHA-1', 'RSA-OAEP-256': 'SHA-256', 'RSA-OAEP-384': 'SHA-384', 'RSA-OAEP-512': 'SHA-512' } }
};

const RSA_ENCRYPTION = '1.2.840.113549.1.1.1';

// A private key's numbers, in RSAPrivateKey's and JWA §6.3.2's order.
const PRIVATE_MEMBERS = ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'];

// The smallest modulus generateKey makes, as Node's: a smaller one is refused as a key
// pair that could not be made.
const SMALLEST = 512;

/**
 * What an RSA scheme gives, or an OperationError when it gives null, for a key or data
 * it cannot take (§20.9.1 and the rest: "if performing the operation results in an
 * error").
 *
 * @param {?number[]} result
 * @param {string} message
 * @returns {number[]}
 */
function checked(result /*:?number[]*/, message /*:string*/) /*:number[]*/ {
    if(result === null)
        throw new DOMException(message, 'OperationError');

    return result;
}

/**
 * Some of an RSA key's numbers, as big-endian bytes without zeros at their front, for
 * its formats.
 *
 * @param {object} key - rsa.esx.js's key
 * @param {string[]} members
 * @returns {object}
 */
function bytesOf(key /*:object*/, members /*:string[]*/) /*:object*/ {
    const bytes = {};

    members: for(const member of members)
        bytes[member] = numberBytes(key[member]);

    return bytes;
}

/**
 * A key .NET made (netRsaKey), as rsa.esx.js's key, once it passes the checks an
 * imported key passes and is what was asked for: a wrong answer is an error, not a
 * bad key.
 *
 * @param {object} bytes  - its numbers, as big-endian bytes
 * @param {number} length - the modulus's length asked for
 * @returns {object}
 */
function netKey(bytes /*:object*/, length /*:number*/) /*:object*/ {
    const key = numbersOf(bytes);

    if(false
        || bits(key.n) !== length
        || numberBytes(key.e).join() !== '1,0,1'
        || !validPrivateKey(key)
    )
        throw new DOMException("The key .NET made is not a valid RSA key.", 'OperationError');

    return key;
}

/**
 * The key operations of the three RSA algorithms (§20.9.3 to §20.9.5, and their copies
 * in §21.4 and §22.4): key pairs of two primes, in the spki, pkcs8 and jwk formats. A
 * key's handle is rsa.esx.js's key, and its algorithm an RsaHashedKeyAlgorithm.
 *
 * @param {string} name - "RSASSA-PKCS1-v1_5", "RSA-PSS" or "RSA-OAEP"
 * @returns {object}
 */
function rsaKeyOperations(name /*:string*/) /*:object*/ {
    const kind = RSA_KEYS[name];

    // A key's algorithm: its name, its modulus's length, its public exponent as bytes
    // (a BigInteger, which a key's algorithm gives as a Uint8Array), and its hash.
    const algorithmOf = (key, hash) => ({ name, modulusLength: bits(key.n), publicExponent: numberBytes(key.e), hash: { name: hash } });

    return {
        generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, name);

            // Web Cryptography API §20.5 RSA key generation parameter validation.
            const e = generationExponent(algorithm.modulusLength, algorithm.publicExponent);

            if(e === null)
                throw new DOMException("The modulus length and the public exponent cannot make a key.", 'OperationError');

            if(algorithm.modulusLength < SMALLEST)
                throw new DOMException("A modulus of fewer than " + SMALLEST + " bits is not made.", 'OperationError');

            const made         = netRsaKey(algorithm.modulusLength, numberBytes(e))
                , key          = made !== null ? netKey(made, algorithm.modulusLength) : makePrivateKey(algorithm.modulusLength, e, (count) => hexBytes(randomHex(count).toLowerCase()))
                , keyAlgorithm = { name, modulusLength: algorithm.modulusLength, publicExponent: algorithm.publicExponent.slice(), hash: { name: algorithm.hash.name } }
                , publicKey    = newKey('public', keyAlgorithm, { n: key.n, e: key.e })
                , privateKey   = newKey('private', keyAlgorithm, key)
                , publicSlots  = KEYS.get(publicKey)
                , privateSlots = KEYS.get(privateKey);

            publicSlots.extractable  = true;
            publicSlots.usages       = intersection(usages, kind.publicUsages);
            privateSlots.extractable = extractable;
            privateSlots.usages      = intersection(usages, kind.privateUsages);

            return { privateKey, publicKey };
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            const hash = algorithm.hash.name;

            if(format === 'spki') {
                checkOnly(usages, kind.publicUsages);

                const info = readSpki(data);

                if(info.algorithm !== RSA_ENCRYPTION)
                    throw new DOMException("The key is not an RSA key.", 'DataError');

                const key = numbersOf(readRsaPublicKey(info.key));

                if(!validPublicKey(key))
                    throw new DOMException("The key is not a valid RSA public key.", 'DataError');

                return newKey('public', algorithmOf(key, hash), key);
            }

            if(format === 'pkcs8') {
                checkOnly(usages, kind.privateUsages);

                const info = readPkcs8(data);

                if(info.algorithm !== RSA_ENCRYPTION)
                    throw new DOMException("The key is not an RSA key.", 'DataError');

                const key = numbersOf(readRsaPrivateKey(info.key));

                if(!validPrivateKey(key))
                    throw new DOMException("The key is not a valid RSA private key.", 'DataError');

                return newKey('private', algorithmOf(key, hash), key);
            }

            if(format === 'jwk') {
                const secret = data.d !== void null;

                checkOnly(usages, secret ? kind.privateUsages : kind.publicUsages);

                if(data.kty !== 'RSA')
                    throw new DOMException("The JWK's \"kty\" is not \"RSA\".", 'DataError');

                checkJwk(data, kind.use, extractable, usages);

                if(data.alg !== void null && kind.algs[data.alg] !== hash)
                    throw new DOMException("The JWK's \"alg\" is not the hash's.", 'DataError');

                // JWA §6.3.1: n and e; §6.3.2: and d, p, q, dp, dq and qi, all of them,
                // since a key of more than two primes ("oth") is not taken.
                if(data.oth !== void null || secret && PRIVATE_MEMBERS.some((member) => data[member] === void null))
                    throw new DOMException("The JWK's private key is not two primes with their numbers.", 'DataError');

                const bytes = {};

                members: for(const member of secret ? PRIVATE_MEMBERS : ['n', 'e'])
                    bytes[member] = jwkOctets(data[member], member);

                const key = numbersOf(bytes);

                if(!(secret ? validPrivateKey(key) : validPublicKey(key)))
                    throw new DOMException("The JWK is not a valid RSA key.", 'DataError');

                return newKey(secret ? 'private' : 'public', algorithmOf(key, hash), key);
            }

            throw new DOMException("An " + name + " key cannot be imported as " + format + ".", 'NotSupportedError');
        }

        , exportKey: (format, key) => {
            if(format === 'spki') {
                if(key.type !== 'public')
                    throw new DOMException("A private key cannot be exported as spki.", 'InvalidAccessError');

                return writeSpki(RSA_ENCRYPTION, write(NULL, []), writeRsaPublicKey(bytesOf(key.handle, ['n', 'e'])));
            }

            if(format === 'pkcs8') {
                if(key.type !== 'private')
                    throw new DOMException("A public key cannot be exported as pkcs8.", 'InvalidAccessError');

                return writePkcs8(RSA_ENCRYPTION, write(NULL, []), writeRsaPrivateKey(bytesOf(key.handle, PRIVATE_MEMBERS)));
            }

            if(format !== 'jwk')
                throw new DOMException("An " + name + " key cannot be exported as " + format + ".", 'NotSupportedError');

            const secret = key.type === 'private'
                , bytes  = bytesOf(key.handle, secret ? PRIVATE_MEMBERS : ['n', 'e'])
                , jwk    = { alg: Object.keys(kind.algs).find((alg) => kind.algs[alg] === key.algorithm.hash.name) };

            // A dictionary's members come in Web IDL's order, by name.
            if(secret) {
                jwk.d  = base64url(bytes.d);
                jwk.dp = base64url(bytes.dp);
                jwk.dq = base64url(bytes.dq);
            }

            jwk.e       = base64url(bytes.e);
            jwk.ext     = key.extractable;
            jwk.key_ops = key.usages.slice();
            jwk.kty     = 'RSA';
            jwk.n       = base64url(bytes.n);

            if(secret) {
                jwk.p  = base64url(bytes.p);
                jwk.q  = base64url(bytes.q);
                jwk.qi = base64url(bytes.qi);
            }

            return jwk;
        }
    };
}

// The operations of each algorithm, by name, for subtle.esx.js's ALGORITHMS.
export const OPERATIONS = {
    'RSASSA-PKCS1-v1_5': {
        sign: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("RSASSA-PKCS1-v1_5 signs with a private key.", 'InvalidAccessError');

            if(netAllowed())
                return netRsaSign(bytesOf(key.handle, PRIVATE_MEMBERS), key.algorithm.hash.name, data, null);

            return checked(pkcs1Sign(key.handle, key.algorithm.hash.name, data), "The key is too short for the hash.");
        }

        , verify: (algorithm, key, signature, data) => {
            if(key.type !== 'public')
                throw new DOMException("RSASSA-PKCS1-v1_5 verifies with a public key.", 'InvalidAccessError');

            return pkcs1Verify(key.handle, key.algorithm.hash.name, data, signature);
        }
    }
    , 'RSA-PSS': {
        sign: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("RSA-PSS signs with a private key.", 'InvalidAccessError');

            const signed = netAllowed() ? netRsaSign(bytesOf(key.handle, PRIVATE_MEMBERS), key.algorithm.hash.name, data, algorithm.saltLength) : null;

            if(signed !== null)
                return signed;

            const salt = hexBytes(randomHex(algorithm.saltLength).toLowerCase());

            return checked(pssSign(key.handle, key.algorithm.hash.name, data, salt), "The key is too short for the hash and the salt.");
        }

        , verify: (algorithm, key, signature, data) => {
            if(key.type !== 'public')
                throw new DOMException("RSA-PSS verifies with a public key.", 'InvalidAccessError');

            return pssVerify(key.handle, key.algorithm.hash.name, data, signature, algorithm.saltLength);
        }
    }
    , 'RSA-OAEP': {
        encrypt: (algorithm, key, data) => {
            if(key.type !== 'public')
                throw new DOMException("RSA-OAEP encrypts with a public key.", 'InvalidAccessError');

            const hash = key.algorithm.hash.name
                , seed = hexBytes(randomHex(HASHES[hash].size).toLowerCase());

            return checked(oaepEncrypt(key.handle, hash, data, algorithm.label === void null ? [] : algorithm.label, seed), "The data is too long for the key.");
        }

        , decrypt: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("RSA-OAEP decrypts with a private key.", 'InvalidAccessError');

            const label     = algorithm.label === void null ? [] : algorithm.label
                , decrypted = netAllowed() ? netRsaDecrypt(bytesOf(key.handle, PRIVATE_MEMBERS), key.algorithm.hash.name, data, label) : null;

            if(decrypted !== null)
                return decrypted;

            return checked(oaepDecrypt(key.handle, key.algorithm.hash.name, data, label), "The data does not decrypt.");
        }
    }
};

names: for(const name in OPERATIONS)
    Object.assign(OPERATIONS[name], rsaKeyOperations(name));
