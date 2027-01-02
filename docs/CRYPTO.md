# crypto

Windows Script Host has no `crypto`, `atob` or `btoa`. The `crypto/` folder has them, written in ESX and run through baseline:

- `crypto.getRandomValues()` and `crypto.randomUUID()`, from the W3C Web Cryptography API Level 2 (Editor's Draft, 21 December 2026), §10;
- `crypto.subtle`, the same standard's SubtleCrypto (§14), with keys (`CryptoKey`, §13): AES encryption (AES-CTR, AES-CBC, AES-GCM) and key wrapping (AES-KW), hashes (SHA-1, SHA-256, SHA-384, SHA-512), HMAC, PBKDF2 and HKDF, and the public-key algorithms: RSA's three (RSASSA-PKCS1-v1_5 and RSA-PSS for signatures, RSA-OAEP for encryption), ECDSA and Ed25519 (signatures), and ECDH and X25519 (shared secrets), ECDSA and ECDH on NIST's curves P-256, P-384 and P-521 ([crypto.subtle](#cryptosubtle));
- `btoa()` and `atob()`, the Base64 utility methods of the WHATWG HTML Living Standard (Last Updated 21 December 2026), §8.3;
- `DOMException`, and `QuotaExceededError`, which derives from it, from the WHATWG Web IDL Living Standard (Last Updated 21 December 2026), §4.4 and §2.8.3. These are what the others throw.

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that uses `crypto`, `Crypto`, `SubtleCrypto`, `CryptoKey`, `atob`, `btoa`, `DOMException` or `QuotaExceededError` gets them, as it gets the console.
- **Faster start:** compile the folder once with `xscript //C crypto`, and again after updating `baseline.js`. xscript then uses `crypto\dist`.
- **From your own module:** `import "./crypto/crypto.esx.js";` (the path relative to your file). Importing it installs each of the eight names on the global object when there is none.

```js
const id = crypto.randomUUID();                              // "3b241101-e2bb-4255-8caf-4136c566a962"
const dice = crypto.getRandomValues(new Uint8Array(4));
const encoded = btoa("Hello, world!");                       // "SGVsbG8sIHdvcmxkIQ=="
const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("abc"));   // an ArrayBuffer of 32 bytes
```

> `btoa` and `atob` work on "binary strings": one character for each byte, U+0000 to U+00FF. `btoa("€")` throws an `InvalidCharacterError`. To encode text with other characters, turn it into bytes first, as UTF-8 for example.

## Random values

> The standard asks for "cryptographically secure random bytes". The bytes here come from Windows' own random GUIDs, and Microsoft describes those as unique, not as the output of a cryptographic generator. Use them for IDs, shuffles and games. For keys and other secrets, `crypto.subtle.generateKey` among them, read [The random source](#the-random-source) first.

- **`crypto.getRandomValues(array)`** fills an integer typed array (`Int8Array`, `Uint8Array`, `Uint8ClampedArray`, `Int16Array`, `Uint16Array`, `Int32Array`, `Uint32Array`, `BigInt64Array` or `BigUint64Array`) and returns it. Any other typed array, or a `DataView`, is a `TypeMismatchError`. More than 65536 bytes is a `QuotaExceededError`, whose `quota` is 65536 and whose `requested` is the array's byte length. Something that is not a view at all is a `TypeError`, as Web IDL's argument conversion says.
- **`crypto.randomUUID()`** gives a version 4 UUID, in RFC 4122's form: lower-case hex digits, `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`, where `y` is 8, 9, a or b.

### The random source

Each `Scriptlet.TypeLib` object Windows makes holds a new version 4 GUID: 122 random bits, besides the version and variant. Each GUID gives 15 whole bytes (30 of its hex digits), and digits not handed out yet wait for the next call. Compiled, a UUID takes about 0.6 ms, and the full 65536 random bytes about 2 s, most of it Windows making the GUIDs.

Three sources were measured (2026-12-26), and the GUIDs were chosen for their speed:

| Source | Documented as cryptographic | Cost |
|---|---|---|
| Windows' GUIDs (`Scriptlet.TypeLib`), the one used | no | about 0.9 ms for each 15 bytes then; 0.5 ms since the pool keeps hex digits (2026-12-28) |
| .NET's `RNGCryptoServiceProvider`, through COM | yes | not registered for COM on Windows 11, so it cannot be made |
| PowerShell's `RandomNumberGenerator`, as a separate process | yes | about 2 to 3 s a call, nearly all of it PowerShell's start; 65536 bytes cost no more than 16 |

## crypto.subtle

`crypto.subtle` encrypts and decrypts data with a secret key, hashes it, signs and checks it, turns a password or other secret into keys, and wraps one key with another. Every method returns a promise, which settles in a task of its own after the call. A mistake in the arguments rejects the promise, as the standard says, rather than throwing.

| Algorithm | What it does | Methods |
|---|---|---|
| `AES-GCM` | encryption that also detects any change to the data (NIST SP 800-38D); the usual choice | `encrypt`, `decrypt` |
| `AES-CBC`, `AES-CTR` | encryption alone, in blocks or as a stream (NIST SP 800-38A) | `encrypt`, `decrypt` |
| `AES-KW` | one key wrapped with another (RFC 3394) | `wrapKey`, `unwrapKey` |
| `SHA-1`, `SHA-256`, `SHA-384`, `SHA-512` | a fingerprint of some bytes (FIPS 180-4) | `digest` |
| `HMAC` | a signature made and checked with one secret key (RFC 2104) | `sign`, `verify` |
| `PBKDF2` | a key from a password, slow on purpose (RFC 8018) | `deriveBits`, `deriveKey` |
| `HKDF` | keys from a secret that is already random (RFC 5869) | `deriveBits`, `deriveKey` |
| `RSASSA-PKCS1-v1_5`, `RSA-PSS` | a signature made with an RSA private key and checked with its public key (RFC 8017) | `sign`, `verify` |
| `RSA-OAEP` | encryption with an RSA public key, which only its private key undoes, for a short message or a key (RFC 8017) | `encrypt`, `decrypt`, `wrapKey`, `unwrapKey` |
| `ECDSA` | a signature made with a private key and checked with its public key, on P-256, P-384 or P-521 (FIPS 186-5, RFC 6090) | `sign`, `verify` |
| `ECDH` | a secret two sides share, each from its own private key and the other's public key, on the same curves (RFC 6090) | `deriveBits`, `deriveKey` |
| `Ed25519` | a signature made with a private key and checked with its public key (RFC 8032) | `sign`, `verify` |
| `X25519` | a secret two sides share, each from its own private key and the other's public key (RFC 7748) | `deriveBits`, `deriveKey` |

AES and HMAC keys are made with `generateKey`, and taken in and given out with `importKey` and `exportKey`, as raw bytes or a JSON Web Key (`"jwk"`); an AES key is 128, 192 or 256 bits. PBKDF2 and HKDF keys come only from `importKey`, as raw bytes. AES-GCM, AES-CBC and AES-CTR wrap and unwrap keys too, by encrypting what `exportKey` gives. The public-key algorithms' keys come in pairs: `generateKey` gives a `CryptoKeyPair`, an object with a `privateKey` and its `publicKey`. They are taken in and given out as `spki` (a public key in its ASN.1 structure, RFC 5280), `pkcs8` (a private key in its own, RFC 5208), `jwk`, and, for all but RSA's, `raw`, a public key's bytes: an ECDSA or ECDH key's point as SEC 1's uncompressed form (04, then x and y), which `importKey` also takes compressed (02 or 03, then x), and an Ed25519 or X25519 key's 32 bytes. An ECDSA or ECDH key names its curve: `{ name: "ECDSA", namedCurve: "P-256" }`. An RSA key names its hash, and a new one its modulus's length and public exponent: `{ name: "RSA-PSS", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }`; `generateKey` makes a modulus of 512 bits or more, as Node does, and takes a private key's `jwk` only with its two primes and their numbers (`p`, `q`, `dp`, `dq`, `qi`).

```js
const encoder = new TextEncoder();
const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const iv = crypto.getRandomValues(new Uint8Array(12));                 // new for each message
const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode("a message"));
const opened = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, sealed);   // an OperationError if sealed was changed

const secret = await crypto.subtle.importKey("raw", encoder.encode("a secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const signature = await crypto.subtle.sign("HMAC", secret, encoder.encode("a message"));
const genuine = await crypto.subtle.verify("HMAC", secret, signature, encoder.encode("a message"));   // true

const pair = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]);
const signed = await crypto.subtle.sign("Ed25519", pair.privateKey, encoder.encode("a message"));
const valid = await crypto.subtle.verify("Ed25519", pair.publicKey, signed, encoder.encode("a message"));   // true
```

- **Keys** are `CryptoKey` objects, with `type` (`"secret"`, or `"public"` and `"private"` for a pair's keys), `extractable`, `algorithm` and `usages`. A key does only what its usages allow (`"encrypt"`, `"sign"`, `"deriveBits"` and so on), and `exportKey` and `wrapKey` give only an extractable key's bytes. PBKDF2 and HKDF keys are never extractable, and a pair's public key always is. `generateKey` makes its keys from the [random source](#the-random-source).
- **Errors** are the standard's: `NotSupportedError` for an algorithm or format not here, `SyntaxError` for usages the key cannot have, `InvalidAccessError` for a key used for something its usages or algorithm do not allow, `DataError` for key data that does not fit, `OperationError` for parameters the algorithm cannot take (an IV of the wrong length, say) and for data that does not decrypt (a changed AES-GCM message, AES-CBC padding that is wrong, an AES-KW key that does not unwrap), and `TypeError` for arguments of the wrong type.
- **ECDSA's k**, the number each signature needs once and only once, is RFC 6979's: derived from the private key and the message's hash, not drawn from the [random source](#the-random-source). So a message signed twice with one key gives one signature, where Node's differ each time; both verify the same.
- **RSA keys are made in ESX,** two probable primes found by sieving random odd numbers and then by Miller and Rabin's test, from the [random source](#the-random-source). It is slow: see Speed. A flag, `"use powershell"`, could let `generateKey` ask .NET instead, through one PowerShell process: [`proposals/use-powershell.md`](../proposals/use-powershell.md) drafts it.

**Speed.** The algorithms are written in ESX, since .NET's cannot be reached through COM here. Compiled, encrypting 100 KB takes about 3 s with AES-CBC or AES-CTR and 4 s with AES-GCM, SHA-256 of 100 KB about 2 s, an HMAC of a short message about 4 ms, wrapping a key with AES-KW about 5 ms, and PBKDF2 about 1 s for each 1000 iterations. A password hashed with the hundreds of thousands of iterations guides recommend today takes minutes. An Ed25519 signature takes about 1 s, checking one about 1.3 s, a shared secret by X25519 about 0.8 s, and a key pair about 1.7 s. With a 2048-bit RSA key, a signature or a decryption takes about 10 s, and checking a signature or encrypting about 0.3 s. Making an RSA key takes far longer, since its primes are found by trying random numbers: 25 s for 1024 bits and 12.5 minutes for 2048, in one run each, and 4096 bits would likely take hours. On P-256, an ECDSA signature takes about 1.4 s, checking one about 1.7 s and an ECDH secret about 1.1 s; on P-384, about 3.8, 4.5 and 3.4 s; on P-521, about 8.5, 11 and 8 s. Interpreted, each of these takes minutes, so compile the folder before using them.

**Time and secrets.** None of the public-key arithmetic runs in constant time: how long a private key's operation takes depends on its bits. JScript offers no way to be sure that code doesn't, so a program that can time many of a key's operations, on the same computer, could learn something about the key.

## Base64

`btoa` encodes by RFC 4648's base64, padded with `=`. `atob` decodes by the Infra Standard's forgiving-base64 decode (§7):
- ASCII whitespace (tab, line feed, form feed, carriage return, space) is skipped anywhere;
- the padding is optional: `atob("YQ")` is `"a"`, as `atob("YQ==")` is;
- bits after the last whole byte are dropped, so `"YR"` is `"a"` too;
- a length that leaves 1 over after the whitespace, an `=` that is not padding, or any character outside `A`–`Z`, `a`–`z`, `0`–`9`, `+` and `/` is an `InvalidCharacterError`.

Both take any value and make a string of it first: `btoa(null)` encodes `"null"`. A 20000-character string takes about 0.05 s to encode and 0.1 s to decode, compiled.

The runtime's `Uint8Array.prototype.toBase64` and `Uint8Array.fromBase64` (ES2026) work on bytes rather than binary strings, and take the `base64url` alphabet too.

## DOMException

- **`new DOMException(message, name)`:** both arguments become strings; the defaults are `""` and `"Error"`. Its `name`, `message` and `code` are read-only attributes of its prototype, so an exception has no own `name` or `message`. Its `code` is the legacy code the error names table gives its name (5 for `InvalidCharacterError`, 17 for `TypeMismatchError`, 22 for `QuotaExceededError`), or 0. The legacy constants (`DOMException.INDEX_SIZE_ERR` … `DATA_CLONE_ERR`) are on both the interface and its prototype.
- **An Error:** its prototype's prototype is `Error.prototype`, so `instanceof Error` is true and `String(error)` is `"Name: message"`.
- **`new QuotaExceededError(message, { quota, requested })`:** a DOMException named `"QuotaExceededError"`, with `quota` and `requested` as numbers or `null`. A negative one, or `requested` below `quota`, is a `RangeError`, as Web IDL says.

## Following the standards

- **Secure contexts:** `randomUUID` and `subtle` exist only in a secure context. A script on this computer is taken for one, so both are there.
- **Attributes (D27):** baseline does not enforce `writable` or `configurable`, so the constants can be assigned, and `Object.getOwnPropertyDescriptor` reports them writable and configurable.
- **"In parallel":** `crypto.subtle`'s methods convert their arguments and check the algorithm when called, then do the work in a task of their own (a `setTimeout` of 0), as the standard's parallel steps would, and settle the promise there. Nothing runs at the same time as your code: a long PBKDF2 holds everything else up until it ends.
- **Node, the tests' reference, differs in these places:**
  - it throws a `TypeMismatchError` for a plain array where Web IDL's conversion throws a `TypeError`;
  - it has no `QuotaExceededError` interface yet: it throws a DOMException of that name;
  - it lists a key's `algorithm` and an exported JWK's members in an order of its own, where Web IDL lists the base dictionary's members first and each dictionary's by name: `name`, `hash`, `length`, and `alg`, `ext`, `k`, `key_ops`, `kty`;
  - it refuses an HMAC key `length` that is not a whole number of bytes, which Level 2 allows: 255 bits of a 32-byte key keep the first 255 bits;
  - it rejects `jwk` key data given as bytes with a `DataError`, where the standard says `TypeError`;
  - so a key wrapped as a `jwk` holds JSON whose members come in Node's order there, and in Web IDL's here: both unwrap the same;
  - it accepts an `spki` or `pkcs8` key that DER does not allow, which the standard's "parse an ASN.1 structure" refuses with a `DataError` (§9): bytes after the structure, a length in a longer form than it needs, a bit string whose last bits are unused, a PrivateKeyInfo of version 1, an ECPrivateKey whose version is not 1;
  - its `pkcs8` of an ECDSA or ECDH key leaves the curve out of the ECPrivateKey inside, which the standard says to put there (§23.7.5), and gives back a key imported without its public key the same way;
  - it refuses a format a key's type cannot take (`pkcs8` for a public key) with a `NotSupportedError`, where the standard says `InvalidAccessError`, and a `jwk` with a `d` and a public key's usage (`"verify"`) with a `DataError`, where it says `SyntaxError`;
  - it verifies an Ed25519 signature under a public key of small order, such as the neutral point, where the standard's verify returns false (§25.3.2; the standard's issue 423 notes that not all implementations check);
  - like Node, a private key's `jwk` must have its public key's `x` (RFC 8037 §2), and its `y` for ECDSA and ECDH (JWA §6.2.2), or it is a `DataError`;
  - it takes an RSA key whose numbers do not fit together (a `qi` that is not q's inverse modulo p) or whose `e` is even, which RFC 8017 §3 says is no RSA key: here it is a `DataError`.
- **AES-KW** wraps at least two 64-bit blocks, as RFC 3394 defines it; a key of 8 bytes or less is an `OperationError`, where the standard's own check asks only for whole 64-bit blocks.

## What could come next

Each of these is a decision for later, not a promise.

1. **The random source stays the GUIDs** (decided 2026-12-26). If keys or other secrets ever need bytes documented as cryptographic, the way there is a cryptographic generator in ESX (ChaCha20, or NIST's HMAC_DRBG) seeded once from PowerShell's: one slow call, then fast ones. [`proposals/use-crypto.md`](../proposals/use-crypto.md) plans it as a flag, `"use crypto"`.
2. **`crypto.subtle`, in steps,** each step a part of the SubtleCrypto interface, whose methods return promises:
   1. `digest`, for SHA-1, SHA-256, SHA-384 and SHA-512, in ESX, since .NET's hashes cannot be reached through COM here: **done (2026-12-28)**;
   2. `importKey` and `exportKey` for raw keys, with HMAC's `sign` and `verify`: **done (2026-12-28)**, with `jwk` keys and `generateKey` too;
   3. `deriveBits` and `deriveKey`, for PBKDF2 and HKDF: **done (2026-12-28)**;
   4. AES-GCM, AES-CBC and AES-CTR's `encrypt` and `decrypt`, with `generateKey`, and AES-KW's `wrapKey` and `unwrapKey` with them: **done (2026-12-28)**;
   5. public keys, started 2027-01-01, in four steps of their own: the arithmetic and Ed25519 and X25519, then ECDSA and ECDH, then RSA, all **done (2027-01-01)**. These are every public-key algorithm the draft registers (§20 to §26): RSASSA-PKCS1-v1_5, RSA-PSS, RSA-OAEP, ECDSA and ECDH on P-256, P-384 and P-521, Ed25519 and X25519, with the `spki`, `pkcs8` and `jwk` formats, and `raw` where the draft allows it. Ed448 and X448 are not in the draft. Decided before building:
      - **The arithmetic is the folder's own,** in `bignum.esx.js`: 26-bit limbs in plain arrays, and Montgomery multiplication, under `"ban assists"`. The runtime's BigInts keep decimal digits. Compiled, a 2048-bit product and remainder took 11.8 ms with them, where a Montgomery multiplication of that size takes about 8 ms; at 256 bits, 0.40 ms against 0.15. No BigInt reaches the interface, whose numbers are all bytes.
      - **RSA keys are made in ESX,** which was estimated at about two minutes for 2048 bits before building, and took 12.5 minutes in the one run measured since. A flag, `"use powershell"`, would let `generateKey` ask .NET instead, in half a second or less once PowerShell runs: [`proposals/use-powershell.md`](../proposals/use-powershell.md) drafts it (2027-01-01).
      - **ECDSA's k is RFC 6979's,** derived from the key and the message's hash, so no signature rests on the random source.
      - **Ed25519's verify follows the draft:** an invalid or small-order public key, or R, gives false, where Node accepts them.
3. **`TextEncoder` and `TextDecoder`, done (2026-12-28):** the `encoding` folder ([ENCODING.md](ENCODING.md)), so text can be turned into bytes for `btoa` and `digest`. The `fetch` folder keeps its own UTF-8 encoder and decoder until a compiled folder can import another's.
4. **Speed, done (2026-12-28):** the pool keeps hex digits, which `setFromHex` writes into the array in one call, and base64's loops work on numbers alone, under `"ban assists"`. Compiled, random bytes got about 1.6 times faster, UUIDs 2.3 times, `btoa` 1.7 times and `atob` 7 times. MSXML's native `bin.base64` was not needed.
5. **Where `DOMException` lives:** if `fetch` gets an `AbortController`, its `AbortError` would want this `DOMException`, so the exceptions could move into a folder of their own that both import.

## Tests

`node tests\crypto\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/crypto/fixtures/` under Node, whose own `atob`, `btoa`, `crypto` and `DOMException` are the reference, and under `xscript`, and compares the output with `expected/NAME.txt`. `--compiled` compiles the folder first, so xscript uses `crypto\dist`; otherwise a `crypto\dist` is set aside for the run. Where xscript must differ, its run has its own `expected/NAME.wsh.txt`: so far only the constants' attributes (D27). `types.esx.js` checks `QuotaExceededError` and Web IDL's `TypeError`, where Node differs, so it runs under xscript only. `subtle.esx.js` checks `crypto.subtle` against FIPS 180-4's examples and the test vectors of RFC 4231 (HMAC), RFC 6070 and RFC 7914 (PBKDF2) and RFC 5869 (HKDF), printing objects with their keys sorted; `aes.esx.js` checks the AES algorithms against FIPS 197's examples, NIST SP 800-38A's and the GCM specification's test vectors and RFC 3394's, with their keys, wrapping and errors; `subtle-standard.esx.js`, under xscript only, checks where Node differs from the standard. `curve25519.esx.js`, with `--compiled` only, checks Ed25519 and X25519 against RFC 8032 §7.1's signatures and RFC 7748 §6.1's shared secret, with their formats both ways, key pairs and errors, and has an `expected/curve25519.wsh.txt` for where Node differs; both were also checked against Node's own `crypto` with 40 key pairs of each, signature for signature. `ec.esx.js`, with `--compiled` only, checks ECDSA and ECDH against RFC 6979 §A.2.5's key and signature and RFC 5903 §8.1's shared secret, with every format both ways, compressed points, pairs on P-384 and P-521, and errors, and has an `expected/ec.wsh.txt` too. `rsa.esx.js`, with `--compiled` only, checks the three RSA algorithms with a 1024-bit key Node made: RSASSA-PKCS1-v1_5's signatures with each hash, byte for byte, RSA-PSS and RSA-OAEP both ways round, every format, a generated pair and errors. `bignum.esx.js` runs the public keys' arithmetic, `crypto/bignum.esx.js`, in both engines, and `tests/tools/bignum-check.js` checks it against Node's BigInt; `tests/tools/curve-check.js` checks `crypto/ec.esx.js` and `crypto/curve25519.esx.js` against Node's own `crypto`: the curves' parameters, RFC 6979's, RFC 8032's and RFC 7748's vectors, and random keys of each kind, signatures both ways and shared secrets. The hashes, HMAC, PBKDF2 and HKDF were also checked against Node's own `crypto` at every message length around the block sizes (640 comparisons), and the AES modes with each key size, at lengths around the block size, GCM with IVs of 1, 12, 16 and 60 bytes and three tag lengths (1090 comparisons).
