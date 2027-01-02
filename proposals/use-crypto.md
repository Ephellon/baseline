# Proposal: `"use crypto"`

**Status:** built (2027-01-01). `docs/CONTRACT.md` §4 describes the flag and §8 the runtime's part, `docs/PROOF.md` R-FLAGS-1 how compiled code records it, and `docs/CRYPTO.md` the generator; the tests are the crypto tests' `drbg`, with NIST's vectors, `use-crypto` and `use-crypto-fails`, and the `crypto-es3` error. **Kind:** a flag, and a secure random generator for the `crypto` folder.

## Summary

A random number generator is cryptographic when no one can guess its next output from the ones before, which is what keys, passwords and tokens need. The `crypto` folder's `crypto.getRandomValues()` and `crypto.randomUUID()` take their bytes from Windows' random GUIDs: fast, but Microsoft describes them as unique, not as the output of a cryptographic generator ([CRYPTO.md](../docs/CRYPTO.md#the-random-source)). A file that starts with `"use crypto"` asks for bytes that are:

```javascript
"use crypto";

const token = crypto.getRandomValues(new Uint8Array(32));
const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
```

The bytes then come from NIST's HMAC_DRBG, a cryptographic generator built on HMAC-SHA-256, seeded once from .NET's cryptographic generator through PowerShell. Seeding costs about 1.2 s, once per run, when the flag is read; after that a UUID costs about 5 ms instead of 1 ms, and 65,536 bytes about 2 s instead of 3.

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

Where PowerShell can't run, the file that asks doesn't run either, rather than quietly getting GUID bytes:

```javascript
"use crypto";      // OperationError when the file loads: no secure random source

console.log("never");
```

## Syntax

```
"use crypto"
```

A flag in the file's directive prologue, as every flag is (GRAMMAR.md §4), and `{ use: ["crypto"] }` as an option of `baseline()` and `baseline.eval` (CONTRACT.md §4). Today `"use crypto"` names no flag, so it is an ordinary directive that sets nothing.

## Meaning

- **For the whole run.** Once any file that carries the flag is loaded, every random byte the `crypto` folder gives from then on comes from the secure generator: `getRandomValues`, `randomUUID`, `generateKey`, and anything else the folder makes from its random source. A file loaded later without the flag gets secure bytes too, since every module shares the one global `crypto`. Nothing turns it off. [`"use spec"`](conformance.md) turns it on with the rest of its members.
- **From when the file is loaded.** baseline reads the flag when it loads the file, before any module the file imports runs, so a library it imports gets secure bytes from its first statement. Bytes handed out before that came from the GUIDs and stay as they were, so the flag belongs in the file a run starts with.
- **Seeded when the flag is read.** The first time baseline reads the flag in a run, it asks PowerShell's `[System.Security.Cryptography.RandomNumberGenerator]`, which Microsoft documents as cryptographically strong, for 48 bytes: 32 of entropy and a 16-byte nonce. That is the run's one call to PowerShell, at a known moment, whether or not the run goes on to ask for a random value. With [`"use powershell"`](use-powershell.md) on too, the seed comes from the PowerShell process the two flags share, which then starts when this flag is read (decided there, 2027-01-01).
- **The generator.** HMAC_DRBG with HMAC-SHA-256 (NIST SP 800-90A Rev. 1, §10.1.2), at a security strength of 256 bits, using the folder's own HMAC. Each request is at most 65,536 bytes, which is both `getRandomValues`' limit and HMAC_DRBG's (2^19 bits), and a run makes far fewer than the 2^48 requests after which the standard asks for a new seed, so it is never reseeded.
- **No fallback.** If PowerShell can't run, or gives anything but 48 bytes, loading the file that carries the flag throws a `DOMException` named `OperationError`, so nothing of it runs and no random value is ever made from the GUIDs.
- **Without the folder.** A file can carry the flag before the `crypto` folder is loaded: the generator is seeded then, and the folder uses it when it is loaded.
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

- **The flag costs a second at load:** about 1.2 s, once per run, even for a run that never asks for a random value.
- **A console window under `wscript`.** `WScript.Shell`'s `Exec` starts PowerShell in a console. Under `cscript` it shares the script's console, but a script run by `wscript.exe` gets a window that opens and closes. Running PowerShell hidden would mean writing the seed to a file, where it shouldn't be.
- **Machines that limit PowerShell.** Where PowerShell is blocked, or runs in its constrained language mode, which allows only some .NET types, the seed can't be had, and a file with the flag can't run. That is the point of having no fallback, but such a machine can't run the script at all.
- **The word.** `"use crypto"` could be read as "load the `crypto` folder", which xscript already does for any file that uses `crypto`. The name stays (decided 2026-12-29); the documentation says what it does.
- **Not reviewed.** HMAC_DRBG is NIST's design, but this is a new implementation of it in ESX. NIST publishes test vectors for it (the DRBG validation system's), which its tests should pass before it's built.
- **An existing program** that already wrote `"use crypto"`, which did nothing, would now take a second longer to start, and fail to start where PowerShell can't run.

## Decisions

Decided 2026-12-28, when the user put the idea ("forces the slower, actually secure random functionalities"):

- **For the whole run, one way:** once any loaded file asks, every random byte after it is secure.
- **One slow call:** HMAC_DRBG, seeded once from PowerShell's `RandomNumberGenerator`, rather than PowerShell for every value.
- **No silent fallback:** without PowerShell, an error rather than GUID bytes.

The GUIDs stay the default (decided 2026-12-26).

Decided 2026-12-29:

- **The seed is drawn when the flag is read,** so its cost comes at a known moment, and a machine without PowerShell fails before the script does anything.
- **The name** stays `"use crypto"`.
- **`"use spec"` turns it on,** since that group drops every workaround it can.
- **It travels the entire tree:** in the user's words, the whole "bloodline" of modules, parents, aunts, nieces, grand-nieces and so on. That is every module of the run, where `"use spec"`'s other members reach only the file that asks and the modules it spawns, down to the leaf nodes.
- **The error** is a `DOMException` named `OperationError`. The user named two, `OperationError` or `EnvironmentError`, and the first was taken (2026-12-31): it is the Web Cryptography API's name for an operation that fails, in Web IDL's table of error names, so code written for a browser recognizes it (its `code` is 0, since it has no legacy code). `EnvironmentError` says better what went wrong, the computer rather than the call, but it is in no standard's table, so it would have been baseline's own name.

## Open questions

None.

## History

- **2026-12-26:** three random sources were measured for the `crypto` folder, and the GUIDs were chosen for their speed. PowerShell's generator was noted as one slow call that a generator in ESX could stretch.
- **2026-12-28:** the user put `"use crypto"`. It became one switch for the whole run, since every module shares one `crypto`; HMAC_DRBG, since `crypto.subtle` had HMAC by then; and no fallback.
- **2026-12-29:** drafted, with the generator measured and checked against Node. The seed was first drawn at the first random value, so a run that never asked never started PowerShell; the user moved it to when the flag is read. The error was first an `OperationError` at each call; with the seed drawn at load, it comes when the file is loaded.
- **2026-12-31:** the error's name, which the user had answered with the two names, was taken off the open questions: `OperationError`. The last question asked whether the flag should pass to the programs a run starts, another `cscript` through `WScript.Shell`, reading the user's "child processes" as processes. The user's own words settled it: a child process is a module a file spawns, a leaf node, and the tree is the bloodline of modules. A program the run starts is a run of its own, outside the tree, and gets the flag only if it carries it.
- **Later on 2027-01-01:** built as planned. The generator passes the 15 test vectors of NIST's validation program for HMAC_DRBG with SHA-256, without reseeding, personalization or additional input, and was checked the same way under Node with the folder's own HMAC. Building settled three details the plan left open. The seed is handed to the crypto folder once, by `baseline.secureSeed()`, so no two generators could share it. Until the folder is loaded, the error is an `Error` named `OperationError`, since `DOMException` is the folder's. And a host may name the command that starts PowerShell (`baseline.powerShellCommand`), which the tests use to check the failure. Measured compiled: the seed about 1.25 s, a UUID 5.5 ms, and 65,536 bytes 2.3 s.
