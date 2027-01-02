// powershell.esx.js
// The work "use powershell" hands to .NET (proposals/use-powershell.md), through the
// PowerShell process baseline keeps for the run (baseline.powerShell): RSA key
// generation, RSA's private operations and PBKDF2, where ESX takes seconds or minutes
// and .NET gives the same answer, through its RSACng and Rfc2898DeriveBytes classes.
//
// Each function gives null when no file of the run carries the flag (netAllowed), or
// when the work is outside what .NET does, and its caller then does the work in ESX. When PowerShell
// can't run, or .NET refuses the work, baseline.powerShell throws an OperationError,
// which the operation rejects with: the work is never done in ESX instead. Keys,
// passwords and data pass only through the process's standard input and output, as
// base64.

import { DOMException } from './exceptions.esx.js';

// .NET's names for the hashes (HashAlgorithmName), and their lengths in bytes.
const NET_HASHES = { 'SHA-1': ['SHA1', 20], 'SHA-256': ['SHA256', 32], 'SHA-384': ['SHA384', 48], 'SHA-512': ['SHA512', 64] };

// The key sizes RSACng makes: 512 to 16,384 bits, in steps of 64.
const SMALLEST_NET_KEY = 512
    , LARGEST_NET_KEY  = 16384;

// RSAParameters' members, in RSAPrivateKey's order, with rsa.esx.js's names for them.
const RSA_MEMBERS = [['Modulus', 'n'], ['Exponent', 'e'], ['D', 'd'], ['P', 'p'], ['Q', 'q'], ['DP', 'dp'], ['DQ', 'dq'], ['InverseQ', 'qi']];

// The most iterations Rfc2898DeriveBytes takes: an Int32's largest value.
const MOST_ITERATIONS = 2147483647;

/**
 * Whether a file of the run carries "use powershell", so that work may go to .NET.
 *
 * @returns {boolean}
 */
export const netAllowed = () => globalThis.baseline.powerShellAllowed();

/**
 * Bytes as a PowerShell expression for the byte[] they are.
 *
 * @param {number[]} bytes
 * @returns {string}
 */
const netBytes = (bytes) => "[Convert]::FromBase64String('" + new Uint8Array(bytes).toBase64() + "')";

/**
 * A request's answer: the lines .NET wrote, each a byte[] in base64, as bytes; an
 * OperationError when there are not as many as asked for, since a wrong answer is not
 * to be taken for a key or a result.
 *
 * @param {string} request - one line of PowerShell
 * @param {number} count   - how many lines it writes
 * @returns {number[][]}
 */
function answer(request /*:string*/, count /*:number*/) /*:number[][]*/ {
    const lines = globalThis.baseline.powerShell(request);

    if(lines.length !== count || !lines.every((line) => /^[A-Za-z0-9+\/]*={0,2}$/.test(line)))
        throw new DOMException("PowerShell's answer is not what was asked for.", 'OperationError');

    return lines.map((line) => Array.from(Uint8Array.fromBase64(line)));
}

/**
 * A PowerShell statement that makes $k, an RSACng key of a private key's numbers: D
 * as long as the modulus, and DP, DQ and InverseQ as long as their primes, as
 * RSAParameters asks.
 *
 * @param {object} bytes - { n, e, d, p, q, dp, dq, qi }, as big-endian bytes
 * @returns {string}
 */
function netPrivateKey(bytes /*:object*/) /*:string*/ {
    const lengths = { d: bytes.n.length, dp: bytes.p.length, dq: bytes.q.length, qi: bytes.p.length }
        , fields  = [];

    members: for(const [field, member] of RSA_MEMBERS) {
        const value = bytes[member]
            , pad   = (lengths[member] ?? value.length) - value.length;

        fields.push(field + ' = ' + netBytes(pad > 0 ? new Array(pad).fill(0).concat(value) : value));
    } // :members

    return "$k = [Security.Cryptography.RSACng]::new(); $k.ImportParameters([Security.Cryptography.RSAParameters]@{ " + fields.join('; ') + " })";
}

/**
 * A new RSA private key, made by RSACng, as big-endian bytes of its numbers (RFC 8017
 * §A.1.2), or null where .NET makes none: a public exponent other than 65537, the only
 * one RSACng makes, or a modulus length outside its sizes.
 *
 * @param {number} length     - the modulus's length, in bits
 * @param {number[]} exponent - the public exponent, as big-endian bytes without zeros at their front
 * @returns {?object} { n, e, d, p, q, dp, dq, qi }
 */
export function netRsaKey(length /*:number*/, exponent /*:number[]*/) /*:?object*/ {
    if(false
        || !netAllowed()
        || exponent.join() !== '1,0,1'
        || length < SMALLEST_NET_KEY
        || length > LARGEST_NET_KEY
        || length % 64 !== 0
    )
        return null;

    const request = "$k = [Security.Cryptography.RSACng]::new(" + length + "); $p = $k.ExportParameters($true); $k.Dispose(); "
            + RSA_MEMBERS.map(([field]) => "[Console]::Out.WriteLine([Convert]::ToBase64String($p." + field + "))").join('; ')
        , lines   = answer(request, RSA_MEMBERS.length)
        , key     = {};

    members: for(const [index, [, member]] of RSA_MEMBERS.entries())
        key[member] = lines[index];

    return key;
}

/**
 * An RSA signature made by RSACng: RSASSA-PKCS1-v1_5, or RSA-PSS with a salt as long
 * as the hash, the only length RSACng signs with; null without the flag, or for
 * another salt length.
 *
 * @param {object} key         - the private key's numbers, as big-endian bytes
 * @param {string} hash        - "SHA-1", "SHA-256", "SHA-384" or "SHA-512"
 * @param {number[]} data
 * @param {?number} saltLength - RSA-PSS's, in bytes; null for RSASSA-PKCS1-v1_5
 * @returns {?number[]}
 */
export function netRsaSign(key /*:object*/, hash /*:string*/, data /*:number[]*/, saltLength /*:?number*/) /*:?number[]*/ {
    const [netHash, size] = NET_HASHES[hash];

    if(!netAllowed() || saltLength !== null && saltLength !== size)
        return null;

    const padding = saltLength === null ? 'Pkcs1' : 'Pss';

    return answer(netPrivateKey(key) + "; [Console]::Out.WriteLine([Convert]::ToBase64String($k.SignData(" + netBytes(data) + ", [Security.Cryptography.HashAlgorithmName]::" + netHash + ", [Security.Cryptography.RSASignaturePadding]::" + padding + "))); $k.Dispose()", 1)[0];
}

/**
 * An RSA-OAEP message decrypted by RSACng; null without the flag, or with a label,
 * which RSACng has no place for (an empty one is the same as none).
 *
 * @param {object} key      - the private key's numbers, as big-endian bytes
 * @param {string} hash     - "SHA-1", "SHA-256", "SHA-384" or "SHA-512"
 * @param {number[]} data
 * @param {number[]} label
 * @returns {?number[]}
 */
export function netRsaDecrypt(key /*:object*/, hash /*:string*/, data /*:number[]*/, label /*:number[]*/) /*:?number[]*/ {
    if(!netAllowed() || label.length > 0)
        return null;

    return answer(netPrivateKey(key) + "; [Console]::Out.WriteLine([Convert]::ToBase64String($k.Decrypt(" + netBytes(data) + ", [Security.Cryptography.RSAEncryptionPadding]::Oaep" + NET_HASHES[hash][0] + "))); $k.Dispose()", 1)[0];
}

/**
 * PBKDF2 (RFC 8018 §5.2) by Rfc2898DeriveBytes, or null where .NET does none: a salt
 * shorter than 8 bytes, which .NET Framework refuses, or more iterations than an Int32
 * holds.
 *
 * @param {string} hash       - "SHA-1", "SHA-256", "SHA-384" or "SHA-512"
 * @param {number[]} password
 * @param {number[]} salt
 * @param {number} iterations
 * @param {number} length     - in bytes
 * @returns {?number[]}
 */
export function netPbkdf2(hash /*:string*/, password /*:number[]*/, salt /*:number[]*/, iterations /*:number*/, length /*:number*/) /*:?number[]*/ {
    if(false
        || !netAllowed()
        || salt.length < 8
        || iterations > MOST_ITERATIONS
    )
        return null;

    return answer("$d = [Security.Cryptography.Rfc2898DeriveBytes]::new(" + netBytes(password) + ", " + netBytes(salt) + ", " + iterations + ", [Security.Cryptography.HashAlgorithmName]::" + NET_HASHES[hash][0] + "); [Console]::Out.WriteLine([Convert]::ToBase64String($d.GetBytes(" + length + "))); $d.Dispose()", 1)[0];
}
