# Proposal: `"use crypto"`

**Status:** draft: written, with questions still open. **Kind:** a flag, and a secure random generator for the `crypto` folder.

## Summary

A random number generator is cryptographic when no one can guess its next output from the ones before, which is what keys, passwords and tokens need. The `crypto` folder's `crypto.getRandomValues()` and `crypto.randomUUID()` take their bytes from Windows' random GUIDs: fast, but Microsoft describes them as unique, not as the output of a cryptographic generator ([CRYPTO.md](../docs/CRYPTO.md#the-random-source)). A file that starts with `"use crypto"` asks for bytes that are:

```javascript
"use crypto";

const token = crypto.getRandomValues(new Uint8Array(32));
const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
```

The bytes then come from NIST's HMAC_DRBG, a cryptographic generator built on HMAC-SHA-256, seeded once from .NET's cryptographic generator through PowerShell. Seeding costs about 1.2 s, once per run; after that a UUID costs about 5 ms instead of 1 ms, and 65,536 bytes about 2 s instead of 3.

## Motivation

The Web Cryptography API asks for cryptographically strong random values, from a well-established generator seeded from the operating system (Level 2, §10). Windows Script Host offers no such generator to a script: .NET's `RNGCryptoServiceProvider` isn't registered for COM on Windows 11, and PowerShell's `RandomNumberGenerator` runs in a process of its own, which takes a second or more to start (measured 2026-12-26). So the folder uses the GUIDs, and its documentation warns against them for keys and secrets.

A script that needs secrets today has to start PowerShell itself, read its output, and keep a generator of its own, or trust the GUIDs. Making the secure source the default would make every script pay its start-up cost, most of them only for IDs and shuffles. A flag lets the scripts that need it ask.

## Examples

```javascript
"use crypto";

import { makeSession } from "./session.esx.js";    // its keys are secure too

const id = crypto.randomUUID();                     // from the secure generator
const session = await makeSession();
```

Where PowerShell can't run, a value is never quietly made from the GUIDs instead:

```javascript
"use crypto";

try {
    crypto.getRandomValues(new Uint8Array(16));
} catch(error) {
    error.name;        // "OperationError": no secure random source
}
```

## Syntax

```
"use crypto"
```

A flag in the file's directive prologue, as every flag is (GRAMMAR.md §4), and `{ use: ["crypto"] }` as an option of `baseline()` and `baseline.eval` (CONTRACT.md §4). Today `"use crypto"` names no flag, so it is an ordinary directive that sets nothing.

## Meaning

- **For the whole run.** Once any file that carries the flag is loaded, every random byte the `crypto` folder gives from then on comes from the secure generator: `getRandomValues`, `randomUUID`, `generateKey`, and anything else the folder makes from its random source. A file loaded later without the flag gets secure bytes too, since every module shares the one global `crypto`. Nothing turns it off.
- **From when the file is loaded.** baseline records the flag when it loads the file, before any module the file imports runs, so a library it imports gets secure bytes from its first statement. Bytes handed out before that came from the GUIDs and stay as they were, so the flag belongs in the file a run starts with.
- **The generator.** HMAC_DRBG with HMAC-SHA-256 (NIST SP 800-90A Rev. 1, §10.1.2), at a security strength of 256 bits, using the folder's own HMAC. It is seeded when the first random value is asked for, not when the flag is read, with 32 bytes of entropy and a 16-byte nonce from PowerShell's `[System.Security.Cryptography.RandomNumberGenerator]`, which Microsoft documents as cryptographically strong. Each request is at most 65,536 bytes, which is both `getRandomValues`' limit and HMAC_DRBG's (2^19 bits), and a run makes far fewer than the 2^48 requests after which the standard asks for a new seed, so it is never reseeded.
- **No fallback.** If PowerShell can't run, or gives anything but 48 bytes, the call that asked for random bytes throws a `DOMException` named `OperationError`, and so does every later one. The GUIDs are never used once the flag is on.
- **Without the folder.** A file can carry the flag before the `crypto` folder is loaded; the folder honors it when it is.
- **Both engines** use the same folder, so compiled and interpreted code get the same kind of bytes.

## Vanilla equivalent

What a script writes today, about what the folder would do. `hmacKey` and `hmac` are the `crypto` folder's own, from its `hashing.esx.js`:

```javascript
import { hmacKey, hmac } from "./crypto/hashing.esx.js";

const COMMAND = 'powershell.exe -NoProfile -NonInteractive -Command "$b = New-Object byte[] 48; '
    + "[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); "
    + "[BitConverter]::ToString($b).Replace('-', '')\"";

// 48 bytes from .NET's cryptographic generator: 32 of entropy, 16 of nonce.
function secureSeed() {
    const hex = new ActiveXObject("WScript.Shell").Exec(COMMAND).StdOut.ReadAll().replace(/\s+/g, "");

    if(!/^[0-9A-F]{96}$/.test(hex))
        throw new DOMException("No secure random source: PowerShell could not run.", "OperationError");

    return Array.from({ length: 48 }, (_, index) => parseInt(hex.substr(index * 2, 2), 16));
}

// HMAC_DRBG (SP 800-90A Rev. 1, §10.1.2), with no personalization or additional input.
class Drbg {
    constructor(seed) {
        this.key = new Array(32).fill(0);
        this.value = new Array(32).fill(1);
        this.update(seed);
    }

    update(provided) {
        let state = hmacKey("SHA-256", this.key);

        this.key = hmac(state, this.value.concat([0], provided));
        state = hmacKey("SHA-256", this.key);
        this.value = hmac(state, this.value);

        if(provided.length === 0)
            return;

        this.key = hmac(state, this.value.concat([1], provided));
        state = hmacKey("SHA-256", this.key);
        this.value = hmac(state, this.value);
    }

    generate(count) {
        const state = hmacKey("SHA-256", this.key);
        let out = [];

        while(out.length < count) {
            this.value = hmac(state, this.value);
            out = out.concat(this.value);
        }

        this.update([]);

        return out.slice(0, count);
    }
}

const drbg = new Drbg(secureSeed());
const token = drbg.generate(32);
```

The steps were checked against the same steps written with Node's own HMAC: from the same seed, both give the same bytes. Measured compiled (2026-12-29): the seed takes 1.1 to 1.4 s, nearly all of it PowerShell's start; 16 bytes take about 5 ms where the GUIDs take 0.7 to 1.1; 65,536 bytes take 2.1 s where the GUIDs take 3.

## Restrictions

Each is an early `SyntaxError`, as for the other flags:

- **The flag's place:** the file's directive prologue only.
- **`"ban crypto"`**, the wrong word for the flag's name, as `"ban strict"` is (GRAMMAR.md §4).
- **Beside `"use es3"`**, whose file is passed through unchanged, so nothing could record the flag.

## Known issues

- **The first value is slow:** about 1.2 s, once per run. A script that asks for one random byte pays it all.
- **A console window under `wscript`.** `WScript.Shell`'s `Exec` starts PowerShell in a console. Under `cscript` it shares the script's console, but a script run by `wscript.exe` gets a window that opens and closes. Running PowerShell hidden would mean writing the seed to a file, where it shouldn't be.
- **Machines that limit PowerShell.** Where PowerShell is blocked, or runs in its constrained language mode, which allows only some .NET types, the seed can't be had, and every random value throws. That is the point of having no fallback, but such a machine can't run the script at all.
- **The word.** `"use crypto"` could be read as "load the `crypto` folder", which xscript already does for any file that uses `crypto`.
- **Not reviewed.** HMAC_DRBG is NIST's design, but this is a new implementation of it in ESX. NIST publishes test vectors for it (the DRBG validation system's), which its tests should pass before it's built.
- **An existing program** that already wrote `"use crypto"`, which did nothing, would now get slower random values, and an error where PowerShell can't run.

## Decisions

Decided 2026-12-28, when the user put the idea ("forces the slower, actually secure random functionalities"):

- **For the whole run, one way:** once any loaded file asks, every random byte after it is secure.
- **One slow call:** HMAC_DRBG, seeded once from PowerShell's `RandomNumberGenerator`, rather than PowerShell for every value.
- **No silent fallback:** without PowerShell, the call throws rather than giving GUID bytes.

The GUIDs stay the default (decided 2026-12-26).

## Open questions

1. **The error.** A `DOMException` named `OperationError`, the Web Cryptography API's name for an operation that fails (proposed), or a plain `Error`?
2. **When the seed is drawn.** At the first random value (proposed), so a run that never asks for one never starts PowerShell, or when the flag is read, so the cost comes at a known moment?
3. **The name.** `"use crypto"`, as put, or one that can't be read as loading the folder, such as `"use secure-random"`?
4. **In the conformance group.** [`"use spec"`](conformance.md) would turn this flag on with the rest. Is that wanted, given the start-up cost?

## History

- **2026-12-26:** three random sources were measured for the `crypto` folder, and the GUIDs were chosen for their speed. PowerShell's generator was noted as one slow call that a generator in ESX could stretch.
- **2026-12-28:** the user put `"use crypto"`. It became one switch for the whole run, since every module shares one `crypto`; HMAC_DRBG, since `crypto.subtle` had HMAC by then; and no fallback.
- **2026-12-29:** drafted, with the generator measured and checked against Node.
