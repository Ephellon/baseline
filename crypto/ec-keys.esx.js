// ec-keys.esx.js
// crypto.subtle's ECDSA (Web Cryptography §23) and ECDH (§24) on P-256, P-384 and P-521:
// their operations, and their keys in the raw, spki, pkcs8 and jwk formats.
// subtle.esx.js loads this the first time a method makes a key of either; ec.esx.js
// does the arithmetic, and der.esx.js reads and writes the formats.

import { DOMException } from './exceptions.esx.js';
import { randomHex } from './random.esx.js';
import { objectIdentifier, writeObjectIdentifier, readSpki, readPkcs8, readEcPrivateKey, writeSpki, writePkcs8, writeEcPrivateKey } from './der.esx.js';
import { curveOf, privateScalar, publicPoint, encodePoint, decodePoint, importedScalar, encodeScalar, ecdh, ecdsaSign, ecdsaVerify } from './ec.esx.js';
import { KEYS, newKey, checkUsages, checkOnly, intersection, checkJwk, jwkOctets, base64url, firstBits, hexBytes } from './subtle.esx.js';

// ECDSA and ECDH keys (§23.7, §24.4): the usages of each kind of key, and the JWK "use"
// their usages call for; the named curves' object identifiers (RFC 5480 §2.1.1.1),
// and id-ecPublicKey, which both kinds of key are identified by; and an ECDSA JWK's
// "alg", with the curve it names.
const EC_KEYS = {
    'ECDSA':  { privateUsages: ['sign'], publicUsages: ['verify'], use: 'sig' }
    , 'ECDH': { privateUsages: ['deriveKey', 'deriveBits'], publicUsages: [], use: 'enc' }
};

const NAMED_CURVES   = { 'P-256': '1.2.840.10045.3.1.7', 'P-384': '1.3.132.0.34', 'P-521': '1.3.132.0.35' };
const EC_PUBLIC_KEY  = '1.2.840.10045.2.1';
const ECDSA_JWK_ALGS = { 'ES256': 'P-256', 'ES384': 'P-384', 'ES512': 'P-521' };

/**
 * The public point of an ECDSA or ECDH key's slots: its own, or a private key's,
 * worked out once.
 *
 * @param {object} key - the key's slots
 * @returns {object} affine { x, y }
 */
function ecPublicPoint(key /*:object*/) /*:object*/ {
    if(key.type === 'public')
        return key.handle;

    if(key.publicKey === void null)
        key.publicKey = publicPoint(curveOf(key.algorithm.namedCurve), key.handle);

    return key.publicKey;
}

/**
 * The named curve an AlgorithmIdentifier's parameters give (RFC 5480 §2.1.1's
 * ECParameters, of which only namedCurve is allowed), or a DataError for parameters
 * that are absent, are not a named curve, or name one not supported.
 *
 * @param {?object} parameters - their element
 * @returns {string}
 */
function namedCurveOf(parameters /*:?object*/) /*:string*/ {
    if(parameters === null)
        throw new DOMException("An elliptic curve key names its curve.", 'DataError');

    if(parameters.tag !== 0x06 /* OBJECT IDENTIFIER */)
        throw new DOMException("An elliptic curve key's parameters are a named curve.", 'DataError');

    const identifier = objectIdentifier(parameters)
        , name       = Object.keys(NAMED_CURVES).find((curve) => NAMED_CURVES[curve] === identifier);

    if(name === void null)
        throw new DOMException("The key's curve is not supported.", 'DataError');

    return name;
}

/**
 * The key operations of ECDSA and ECDH (§23.7.3 to §23.7.5, §24.4.1, §24.4.3, §24.4.4):
 * key pairs on P-256, P-384 and P-521, in the raw, spki, pkcs8 and jwk formats. A
 * private key's handle is its number, and a public key's its point.
 *
 * @param {string} name - "ECDSA" or "ECDH"
 * @returns {object}
 */
function ecKeyOperations(name /*:string*/) /*:object*/ {
    const kind = EC_KEYS[name];

    return {
        generateKey: (algorithm, extractable, usages) => {
            checkUsages(usages, name);

            if(!(algorithm.namedCurve in NAMED_CURVES))
                throw new DOMException("The curve " + algorithm.namedCurve + " is not supported.", 'NotSupportedError');

            const c = curveOf(algorithm.namedCurve);

            // A number from 1 to n - 1, drawn again when the bytes make none.
            let d = null;

            drawing: while(d === null)
                d = privateScalar(c, hexBytes(randomHex(c.size).toLowerCase()));

            const keyAlgorithm = { name, namedCurve: algorithm.namedCurve }
                , publicKey    = newKey('public', keyAlgorithm, publicPoint(c, d))
                , privateKey   = newKey('private', keyAlgorithm, d)
                , publicSlots  = KEYS.get(publicKey)
                , privateSlots = KEYS.get(privateKey);

            publicSlots.extractable  = true;
            publicSlots.usages       = intersection(usages, kind.publicUsages);
            privateSlots.extractable = extractable;
            privateSlots.usages      = intersection(usages, kind.privateUsages);
            privateSlots.publicKey   = publicSlots.handle;

            return { privateKey, publicKey };
        }

        , importKey: (algorithm, format, data, extractable, usages) => {
            const namedCurve = algorithm.namedCurve;

            if(!(namedCurve in NAMED_CURVES))
                throw new DOMException("The curve " + namedCurve + " is not supported.", 'NotSupportedError');

            const c            = curveOf(namedCurve)
                , keyAlgorithm = { name, namedCurve };

            if(format === 'spki') {
                checkOnly(usages, kind.publicUsages);

                const info = readSpki(data);

                if(info.algorithm !== EC_PUBLIC_KEY)
                    throw new DOMException("The key is not an elliptic curve key.", 'DataError');

                const curve = namedCurveOf(info.parameters)
                    , point = decodePoint(curveOf(curve), info.key);

                if(point === null)
                    throw new DOMException("The key is not a point of its curve.", 'DataError');

                if(curve !== namedCurve)
                    throw new DOMException("The key is on " + curve + ", not " + namedCurve + ".", 'DataError');

                return newKey('public', keyAlgorithm, point);
            }

            if(format === 'pkcs8') {
                checkOnly(usages, kind.privateUsages);

                const info = readPkcs8(data);

                if(info.algorithm !== EC_PUBLIC_KEY)
                    throw new DOMException("The key is not an elliptic curve key.", 'DataError');

                const curve = namedCurveOf(info.parameters)
                    , inner = readEcPrivateKey(info.key);

                if(inner.parameters !== null && (inner.parameters.tag !== info.parameters.tag || inner.parameters.content.join() !== info.parameters.content.join()))
                    throw new DOMException("The key names two curves.", 'DataError');

                if(curve !== namedCurve)
                    throw new DOMException("The key is on " + curve + ", not " + namedCurve + ".", 'DataError');

                const d = importedScalar(c, inner.key);

                if(d === null)
                    throw new DOMException("The private key is not a number from 1 to n - 1.", 'DataError');

                return newKey('private', keyAlgorithm, d);
            }

            if(format === 'jwk') {
                const secret = data.d !== void null;

                checkOnly(usages, secret ? kind.privateUsages : kind.publicUsages);

                if(data.kty !== 'EC')
                    throw new DOMException("The JWK's \"kty\" is not \"EC\".", 'DataError');

                checkJwk(data, kind.use, extractable, usages);

                if(data.crv !== namedCurve)
                    throw new DOMException("The JWK's \"crv\" is not \"" + namedCurve + "\".", 'DataError');

                if(true
                    && name === 'ECDSA'
                    && data.alg !== void null
                    && ECDSA_JWK_ALGS[data.alg] !== namedCurve
                )
                    throw new DOMException("The JWK's \"alg\" is not the curve's.", 'DataError');

                // JWA §6.2.1: x and y, each as long as a coordinate; §6.2.2: and d.
                const x = jwkOctets(data.x, 'x')
                    , y = jwkOctets(data.y, 'y');

                if(x.length !== c.bytes || y.length !== c.bytes)
                    throw new DOMException("The JWK's \"x\" and \"y\" are " + c.bytes + " bytes each.", 'DataError');

                const point = decodePoint(c, [4, ...x, ...y]);

                if(point === null)
                    throw new DOMException("The JWK's \"x\" and \"y\" are not a point of the curve.", 'DataError');

                if(!secret)
                    return newKey('public', keyAlgorithm, point);

                const bytes = jwkOctets(data.d, 'd');

                if(bytes.length !== c.size)
                    throw new DOMException("The JWK's \"d\" is " + c.size + " bytes.", 'DataError');

                const d = importedScalar(c, bytes);

                if(d === null)
                    throw new DOMException("The JWK's \"d\" is not a number from 1 to n - 1.", 'DataError');

                const key = newKey('private', keyAlgorithm, d)
                    , own = ecPublicPoint(KEYS.get(key));

                if(own.x.join() !== point.x.join() || own.y.join() !== point.y.join())
                    throw new DOMException("The JWK's \"x\" and \"y\" are not the public key of its \"d\".", 'DataError');

                return key;
            }

            if(format === 'raw') {
                checkOnly(usages, kind.publicUsages);

                const point = decodePoint(c, data);

                if(point === null)
                    throw new DOMException("The key is not a point of the curve.", 'DataError');

                return newKey('public', keyAlgorithm, point);
            }

            throw new DOMException("An " + name + " key cannot be imported as " + format + ".", 'NotSupportedError');
        }

        , exportKey: (format, key) => {
            const c          = curveOf(key.algorithm.namedCurve)
                , parameters = writeObjectIdentifier(NAMED_CURVES[key.algorithm.namedCurve]);

            if(format === 'jwk') {
                const encoded = encodePoint(c, ecPublicPoint(key))
                    , jwk     = { crv: key.algorithm.namedCurve };

                if(key.type === 'private')
                    jwk.d = base64url(encodeScalar(c, key.handle));

                // A dictionary's members come in Web IDL's order, by name.
                jwk.ext     = key.extractable;
                jwk.key_ops = key.usages.slice();
                jwk.kty     = 'EC';
                jwk.x       = base64url(encoded.slice(1, 1 + c.bytes));
                jwk.y       = base64url(encoded.slice(1 + c.bytes));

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
                return writeSpki(EC_PUBLIC_KEY, parameters, encodePoint(c, key.handle));

            if(format === 'raw')
                return encodePoint(c, key.handle);

            return writePkcs8(EC_PUBLIC_KEY, parameters, writeEcPrivateKey(encodeScalar(c, key.handle), parameters, encodePoint(c, ecPublicPoint(key))));
        }
    };
}

// The operations of each algorithm, by name, for subtle.esx.js's ALGORITHMS.
export const OPERATIONS = {
    'ECDSA': {
        sign: (algorithm, key, data) => {
            if(key.type !== 'private')
                throw new DOMException("ECDSA signs with a private key.", 'InvalidAccessError');

            return ecdsaSign(curveOf(key.algorithm.namedCurve), algorithm.hash.name, key.handle, data);
        }

        , verify: (algorithm, key, signature, data) => {
            if(key.type !== 'public')
                throw new DOMException("ECDSA verifies with a public key.", 'InvalidAccessError');

            return ecdsaVerify(curveOf(key.algorithm.namedCurve), algorithm.hash.name, key.handle, signature, data);
        }
    }
    , 'ECDH': {
        // Web Cryptography API §24.4.2 Derive Bits, whose checks come in this order.
        deriveBits: (algorithm, key, length) => {
            const publicKey = KEYS.get(algorithm.public);

            if(publicKey.type !== 'public')
                throw new DOMException("The public member is not a public key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== algorithm.name)
                throw new DOMException("The public key is not an ECDH key.", 'InvalidAccessError');

            const c = curveOf(publicKey.algorithm.namedCurve);

            if(length !== null && length > c.bytes * 8)
                throw new DOMException("ECDH on " + c.name + " gives " + c.bytes * 8 + " bits.", 'OperationError');

            if(key.type !== 'private')
                throw new DOMException("ECDH derives with a private key.", 'InvalidAccessError');

            if(publicKey.algorithm.name !== key.algorithm.name)
                throw new DOMException("The keys are not of one algorithm.", 'InvalidAccessError');

            if(publicKey.algorithm.namedCurve !== key.algorithm.namedCurve)
                throw new DOMException("The keys are not on one curve.", 'InvalidAccessError');

            const secret = ecdh(c, key.handle, publicKey.handle);

            if(secret === null)
                throw new DOMException("The shared point is the point at infinity.", 'OperationError');

            return length === null ? secret : firstBits(secret, length);
        }
    }
};

OPERATIONS.ECDSA = Object.assign(OPERATIONS.ECDSA, ecKeyOperations('ECDSA'));
OPERATIONS.ECDH  = Object.assign(OPERATIONS.ECDH, ecKeyOperations('ECDH'));
