# Proposal: `"use powershell"`

**Status:** built (2027-01-01). `docs/CONTRACT.md` §4 describes the flag and §8 the runtime's process, and `docs/CRYPTO.md` what goes to .NET; `crypto/powershell.esx.js` asks .NET, and the tests are the crypto tests' `use-powershell`, whose answers must be Node's, and `use-powershell-fails`. **Kind:** a flag, and a way for the `crypto` folder to hand its slowest work to .NET.

## Summary

The `crypto` folder does its arithmetic in ESX, since .NET's cryptography can't be reached through COM here ([CRYPTO.md](../docs/CRYPTO.md#cryptosubtle)). For most of it that is fast enough, but not for all: compiled, a new 2048-bit RSA key took 12.5 minutes in the one run measured. .NET makes one in half a second at most. A file that starts with `"use powershell"` lets the folder ask .NET for such work, through a PowerShell process it starts once and keeps for the run:

```javascript
"use powershell";

const pair = await crypto.subtle.generateKey(
    { name: "RSA-PSS", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true, ["sign", "verify"]);      // about 2 s: 1.5 to start PowerShell, 0.5 for the key
```

PowerShell is the command shell that comes with every Windows 10 and 11, and it can use .NET's classes, which a script can't. Starting it takes about 1.5 s; after that, each request takes about 24 ms more than the work itself.

## Motivation

What the folder does in ESX, and what .NET does in a PowerShell process that is already running, compiled (measured 2027-01-01):

| Work | In ESX | In .NET |
|---|---|---|
| a new RSA key, 2048 bits | 12.5 minutes (one run: its primes are found at random) | 0.5 s for a process's first, 60 ms each after |
| a new RSA key, 1024 bits | 25 s | 15 ms |
| an RSA-2048 signature, or a decryption | about 10 s | 33 ms |
| PBKDF2 with SHA-256, 600,000 iterations | about 10 minutes | 2.4 s |
| an ECDSA key pair on P-256 | about 2 s | 76 ms |
| 65,536 random bytes | 2 s, from Windows' GUIDs | 33 ms, from a cryptographic generator |

600,000 iterations is what OWASP's guide to storing passwords asks of PBKDF2 with SHA-256. A script that needs an RSA key or a hashed password today can't wait for ESX, so it starts PowerShell itself and parses what it prints, or it does without. Making PowerShell the default would cost every run that uses `crypto` the 1.5 s start, and fail on machines where PowerShell can't run. A flag lets the scripts that want it ask.

## Examples

```javascript
"use powershell";

const encoder  = new TextEncoder();
const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
const hashed   = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 }, material, 256);    // about 2.4 s, not 10 minutes
```

The answers are the same as without the flag, only sooner: the same signature for RSASSA-PKCS1-v1_5, the same bits for PBKDF2, and a key that the folder checks as it checks any other. Work .NET can't do stays in ESX:

```javascript
"use powershell";

// .NET makes RSA keys with the public exponent 65537 alone, so this one is made in ESX.
const odd = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([3]) },
    true, ["encrypt", "decrypt"]);
```

## Syntax

```
"use powershell"
```

A flag in the file's directive prologue, as every flag is (GRAMMAR.md §4), and `{ use: ["powershell"] }` as an option of `baseline()` and `baseline.eval` (CONTRACT.md §4). Today `"use powershell"` names no flag, so it is an ordinary directive that sets nothing.

## Meaning

- **For the whole run.** Once any file that carries the flag is loaded, the `crypto` folder may hand the work it routes to PowerShell, for every module of the run: the tree, as for [`"use crypto"`](use-crypto.md), since every module shares the one global `crypto`. Nothing turns it off. [`"use spec"`](conformance.md) doesn't turn it on: it is about where work is done, not about what the standards say.
- **One process.** The folder starts `powershell.exe -NoProfile -NonInteractive -Command -` through `WScript.Shell`'s `Exec` the first time it has work to hand over, so a run that never needs it never pays the start, and keeps it until the run ends. With [`"use crypto"`](use-crypto.md) on too, the two flags share it: `"use crypto"`'s seed is drawn from it when that flag is read, and the run starts PowerShell once. Each request is a line on its standard input, and each answer lines on its standard output; the folder waits for the answer, in the operation's own task, so nothing of the script runs at the same time. When the run ends, its end of the pipe closes, and PowerShell, reading the end of its input, exits.
- **What it routes:** the work where ESX takes seconds or minutes and .NET gives the same answer, through .NET's `RSACng` and `Rfc2898DeriveBytes`:
  - `generateKey` for the three RSA algorithms, with the public exponent 65537, the only one .NET makes;
  - RSA's private operations: RSASSA-PKCS1-v1_5's `sign`; RSA-PSS's `sign` with a salt as long as the hash, the only length `RSACng` signs with; and RSA-OAEP's `decrypt` and `unwrapKey` without a label, which `RSACng` has no place for;
  - PBKDF2's `deriveBits` and `deriveKey`, with a salt of 8 bytes or more, the shortest .NET Framework takes.

  Everything else stays in ESX: those operations outside .NET's limits; RSA's public operations (`verify`, `encrypt`, `wrapKey`), which take about 0.3 s in ESX, too little to start PowerShell for; and the curves. .NET Framework has no Ed25519, X25519 or raw ECDH secret, and its ECDSA draws each signature's k at random, where the folder's is RFC 6979's (decided 2027-01-01).
- **Secrets stay in the pipe.** Keys and passwords pass only through the process's standard input and output: never on its command line, which other programs can read, and never in a file.
- **Checked as any key is.** A key .NET makes goes through the same checks as one imported (RFC 8017 §3's numbers fit together), so a wrong answer is an error, not a bad key.
- **Its random bytes are .NET's.** A key .NET makes comes from .NET's cryptographic generator, not from Windows' GUIDs. The flag doesn't change where the folder's other random values come from: that is [`"use crypto"`](use-crypto.md)'s to do.
- **Without PowerShell,** when it can't start or its answer isn't what the request asked for, the operation that needed it rejects with a `DOMException` named `OperationError`, as `"use crypto"` does, rather than doing the work in ESX after all: an RSA key made there would draw on Windows' GUIDs, weaker than the flag promises. The failure is kept, so every later operation that needs PowerShell rejects at once, without another 1.5 s try.
- **Both engines** use the same folder, so compiled and interpreted code hand over the same work.

## Vanilla equivalent

What a script writes today, about what the folder would do: one PowerShell process, asked one line at a time, and an RSA key of .NET's, given to `crypto.subtle` as a JsonWebKey. It was run under `xscript` (2027-01-01): the key took 1.6 s, PowerShell's start included, and `importKey` took it.

```javascript
// One PowerShell process for the run, asked one line at a time.
class PowerShell {
    #process = new ActiveXObject("WScript.Shell").Exec("powershell.exe -NoProfile -NonInteractive -Command -");

    // A line of PowerShell, and the lines it writes, up to the one that marks its end.
    ask(line) {
        this.#process.StdIn.WriteLine(line + '; [Console]::Out.WriteLine("@@end")');

        const lines = [];

        for(let got = this.#process.StdOut.ReadLine(); got !== "@@end"; got = this.#process.StdOut.ReadLine())
            lines.push(got);

        return lines;
    }
}

// An RSA key of .NET's, as a JsonWebKey: its members in base64, as base64url.
function netRsaKey(powershell, bits) {
    const members = ["Modulus", "Exponent", "D", "P", "Q", "DP", "DQ", "InverseQ"]
        , names   = ["n", "e", "d", "p", "q", "dp", "dq", "qi"]
        , lines   = powershell.ask("$k = [Security.Cryptography.RSACng]::new(" + bits + "); $p = $k.ExportParameters($true); "
            + members.map((member) => "[Convert]::ToBase64String($p." + member + ")").join("; "));

    const jwk = { kty: "RSA" };

    names.forEach((name, index) => { jwk[name] = lines[index].replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); });

    return jwk;
}

const powershell = new PowerShell()
    , jwk        = netRsaKey(powershell, 2048)
    , key        = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["sign"]);
```

The folder would do the same inside `generateKey`, with the key's numbers read straight into its own form, and the answers' end marked so that no line the work prints can be taken for it.

## Restrictions

Each is an early `SyntaxError`, as for the other flags:

- **The flag's place:** the file's directive prologue only.
- **`"ban powershell"`**, the wrong word for the flag's name, as `"ban strict"` is (GRAMMAR.md §4).
- **Beside `"use es3"`**, whose file is passed through unchanged, so nothing could record the flag.

## Known issues

- **A window under `wscript`.** `Exec` starts PowerShell in a console. Under `cscript` it shares the script's, but a script run by `wscript.exe` gets a console window of its own, which stays open for the rest of the run, where `"use crypto"`'s one call only flashes one.
- **Machines that limit PowerShell.** Where PowerShell is blocked, or runs in its constrained language mode, which allows only some .NET types, the work can't be handed over, and the operations that need it reject with an `OperationError`. Antivirus software may also read each request before PowerShell runs it (Windows' AMSI), which adds time.
- **A PowerShell that hangs** hangs the script, since the folder waits for each answer with nothing else to do.
- **Secrets in a second process.** A private key or a password handed over is in PowerShell's memory as well as the script's, for as long as .NET keeps it.
- **.NET's limits.** `RSACng` makes keys with the exponent 65537 alone, signs RSA-PSS only with a salt as long as the hash, and decrypts RSA-OAEP only without a label; .NET Framework's PBKDF2 (`Rfc2898DeriveBytes`) refuses a salt shorter than 8 bytes, which the Web Cryptography API allows. Those cases stay in ESX, at its speed. (`RSACryptoServiceProvider`, the older class, does neither RSA-PSS nor RSA-OAEP with the SHA-2 hashes.)
- **The word.** `"use powershell"` names the means, not the end, and could be read as "let this script run PowerShell", which any script can already do. The flag only lets the helper folders use it; the documentation says so.
- **Windows PowerShell only.** The folder would start `powershell.exe`, Windows PowerShell 5.1 on .NET Framework 4.8, which every Windows 10 and 11 has. PowerShell 7 (`pwsh.exe`) is installed separately, and isn't looked for.
- **An existing program** that already wrote `"use powershell"`, which did nothing, would start PowerShell where it didn't before.

## Decisions

Decided 2027-01-01, when R7's decisions were put to the user, who asked for RSA keys to be made "ESX, with "use powershell" for the PS1 route":

- **RSA keys are made in ESX without the flag**, and by .NET with it.
- **The name** is `"use powershell"`.

Decided later the same day, taking the four recommendations ("Yes, recommended"):

- **What it routes:** RSA key generation, RSA's private operations and PBKDF2; the curves stay in ESX. Recording it, .NET's `RSACng` was found to take only an RSA-PSS salt as long as the hash and no RSA-OAEP label, so those cases stay in ESX too.
- **The process starts at the first work** that needs it.
- **Without PowerShell, an `OperationError`,** not the work in ESX with the GUIDs' randomness.
- **With `"use crypto"`, one process** for both, started when that flag is read.

## Open questions

None.

## History

- **2026-12-26:** PowerShell's `RandomNumberGenerator` was measured for the folder's random source, at 2 to 3 s a call, nearly all of it PowerShell's start, and set aside for the GUIDs.
- **2026-12-29:** [`"use crypto"`](use-crypto.md) was drafted with one PowerShell call per run, for its seed.
- **2027-01-01:** before RSA was built, .NET's key generation was measured at about 1.9 s through a new PowerShell process, against an estimate of minutes in ESX. The user chose ESX, with this flag for .NET's route. RSA was built, its key generation measured (12.5 minutes for 2048 bits), and this draft written, with a PowerShell process kept for the run, which answers in about 24 ms once started.
- **Later the same day:** the draft's four questions, what it routes, when the process starts, what happens without PowerShell and how it sits with `"use crypto"`, were answered as recommended. Checking the first showed that `RSACryptoServiceProvider`, which the draft had named, does neither RSA-PSS nor RSA-OAEP with the SHA-2 hashes, so the folder would use `RSACng`, whose limits keep a PSS salt of another length and an OAEP label in ESX. It was planning then.
- **Later on 2027-01-01:** built as planned, with each answer checked against Node's. Building found three things. `RSACng` makes keys of 512 to 16,384 bits in steps of 64, so other lengths stay in ESX too. An empty RSA-OAEP label is the same as none, so it goes to .NET. And an error .NET itself raises, such as for data that does not decrypt, is that operation's `OperationError` alone; only a process that can't start, or has ended, is the failure kept for the run. A private key is handed over with `D` as long as the modulus and the CRT numbers as long as their primes, as `RSAParameters` documents, though `RSACng` took a shorter `D`. Measured compiled, with PowerShell running: a 2048-bit key 0.7 s for the first and 0.1 s after, a signature 55 ms, a decryption 84 ms, and PBKDF2 with 600,000 iterations 2 s.
