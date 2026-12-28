# crypto

Windows Script Host has no `crypto`, `atob` or `btoa`. The `crypto/` folder has them, written in ESX and run through baseline:

- `crypto.getRandomValues()` and `crypto.randomUUID()`, from the W3C Web Cryptography API Level 2 (Editor's Draft, 21 December 2026), §10;
- `btoa()` and `atob()`, the Base64 utility methods of the WHATWG HTML Living Standard (Last Updated 21 December 2026), §8.3;
- `DOMException`, and `QuotaExceededError`, which derives from it, from the WHATWG Web IDL Living Standard (Last Updated 21 December 2026), §4.4 and §2.8.3. These are what the other three throw.

`crypto.subtle` is not here yet: see [What could come next](#what-could-come-next).

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that uses `crypto`, `Crypto`, `atob`, `btoa`, `DOMException` or `QuotaExceededError` gets them, as it gets the console.
- **Faster start:** compile the folder once with `xscript //C crypto`, and again after updating `baseline.js`. xscript then uses `crypto\dist`.
- **From your own module:** `import "./crypto/crypto.esx.js";` (the path relative to your file). Importing it installs each of the six names on the global object when there is none.

```js
const id = crypto.randomUUID();                              // "3b241101-e2bb-4255-8caf-4136c566a962"
const dice = crypto.getRandomValues(new Uint8Array(4));
const encoded = btoa("Hello, world!");                       // "SGVsbG8sIHdvcmxkIQ=="
```

> `btoa` and `atob` work on "binary strings": one character for each byte, U+0000 to U+00FF. `btoa("€")` throws an `InvalidCharacterError`. To encode text with other characters, turn it into bytes first, as UTF-8 for example.

## Random values

> The standard asks for "cryptographically secure random bytes". The bytes here come from Windows' own random GUIDs, and Microsoft describes those as unique, not as the output of a cryptographic generator. Use them for IDs, shuffles and games. For keys and other secrets, read [The random source](#the-random-source) first.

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

- **Secure contexts:** `randomUUID` and `subtle` exist only in a secure context. A script on this computer is taken for one, so `randomUUID` is there.
- **Attributes (D27):** baseline does not enforce `writable` or `configurable`, so the constants can be assigned, and `Object.getOwnPropertyDescriptor` reports them writable and configurable.
- **Node, the tests' reference, differs in two places:** it throws a `TypeMismatchError` for a plain array where Web IDL's conversion throws a `TypeError`, and it has no `QuotaExceededError` interface yet: it throws a DOMException of that name.

## What could come next

Each of these is a decision for later, not a promise.

1. **The random source stays the GUIDs** (decided 2026-12-26). If keys or other secrets ever need bytes documented as cryptographic, the way there is a cryptographic generator in ESX (ChaCha20, or NIST's HMAC_DRBG) seeded once from PowerShell's: one slow call, then fast ones.
2. **`crypto.subtle`, in steps,** each step a part of the SubtleCrypto interface, whose methods return promises:
   1. `digest`, for SHA-1, SHA-256, SHA-384 and SHA-512, in ESX, since .NET's hashes cannot be reached through COM here;
   2. `importKey` and `exportKey` for raw keys, with HMAC's `sign` and `verify`;
   3. `deriveBits` and `deriveKey`, for PBKDF2 and HKDF;
   4. AES-GCM, AES-CBC and AES-CTR's `encrypt` and `decrypt`, with `generateKey`;
   5. RSA, ECDSA, Ed25519 and X25519, last: their big-number arithmetic would need its own code, since baseline's BigInts do not do arithmetic (D5).
3. **`TextEncoder` and `TextDecoder`, done (2026-12-28):** the `encoding` folder ([ENCODING.md](ENCODING.md)), so text can be turned into bytes for `btoa` and `digest`. The `fetch` folder keeps its own UTF-8 encoder and decoder until a compiled folder can import another's.
4. **Speed, done (2026-12-28):** the pool keeps hex digits, which `setFromHex` writes into the array in one call, and base64's loops work on numbers alone, under `"ban assists"`. Compiled, random bytes got about 1.6 times faster, UUIDs 2.3 times, `btoa` 1.7 times and `atob` 7 times. MSXML's native `bin.base64` was not needed.
5. **Where `DOMException` lives:** if `fetch` gets an `AbortController`, its `AbortError` would want this `DOMException`, so the exceptions could move into a folder of their own that both import.

## Tests

`node tests\crypto\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/crypto/fixtures/` under Node, whose own `atob`, `btoa`, `crypto` and `DOMException` are the reference, and under `xscript`, and compares the output with `expected/NAME.txt`. `--compiled` compiles the folder first, so xscript uses `crypto\dist`; otherwise a `crypto\dist` is set aside for the run. Where xscript must differ, its run has its own `expected/NAME.wsh.txt`: so far only the constants' attributes (D27). `types.esx.js` checks `QuotaExceededError` and Web IDL's `TypeError`, where Node differs, so it runs under xscript only.
