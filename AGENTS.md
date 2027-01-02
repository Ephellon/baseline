# Agents

Notes for coding agents (and people) working with baseline: first how to use it to write and run scripts, then how to change baseline itself. baseline compiles modern JavaScript (ES2025, called **ESX** in these documents, plus a few extras) into the ES3 dialect Windows Script Host's JScript runs, or interprets it directly, on a runtime that supplies the missing built-ins.

Read these before anything larger than a small fix:
- [README.md](README.md): what a user sees, and every command;
- [docs/CONTRACT.md](docs/CONTRACT.md): what baseline promises, what it refuses (§5), and every known difference from the specification (§6, the deviations `D1` …);
- [docs/STYLEGUIDE.md](docs/STYLEGUIDE.md): how `baseline.js` is written.

## Using baseline

### Running and compiling

| Command | Does |
|---|---|
| `xscript FILE [arguments]` | runs FILE as a module: interpreted, or natively when it is a compiled copy |
| `xscript //C FOLDER` or `xscript //C FILE` | compiles into a `dist` folder beside the source, and each local module it imports into the `dist` folder beside that module |
| `xscript //C //R FILE` | compiles one file, then runs the compiled copy |
| `xscript //highlight FILE` | prints FILE in color (`//highlight:lines` numbers it) |
| `xscript //debugger FILE` | runs FILE interpreted under the debugger, the inspector in a second window |
| `cscript //nologo run.js FILE` | the same as `xscript FILE`, without the batch file |
| `cscript //nologo compile.js FOLDER` | the same as `xscript //C FOLDER` |

`xscript //?` lists the switches; README has the table. A run ends with exit code 1 when an error nothing caught reaches the top: one the file throws, one a timer or promise callback throws, or a rejection nothing handled. Under `//B`, as under cscript, nothing prints and the exit code is 0.

- **Compile again after updating `baseline.js`, or a source.** xscript runs a module's copy only while it is newer than the module and than `baseline.js`, and runs the source otherwise. A copy's header holds a hash of the copy's own text, which a changed copy fails, and names the source the copy was made from, where its imports start.
- **Interpreting is slow, compiled code fast:** interpret while writing, compile what runs often. Code heavy with property reads is still two to three times slower than plain JScript.
- `console`, `fetch` (with `Headers`, `Request`, `Response`, `ReadableStream`), `crypto` (with `crypto.subtle`, `atob`, `btoa`, `DOMException`), `TextEncoder` and `TextDecoder`, `DOMParser` and `XMLSerializer`, `JSONL`, and `//highlight` come from the `console`, `fetch`, `crypto`, `encoding`, `domparser`, `jsonl` and `highlight` folders beside `xscript.js`. xscript loads the first six for any file that uses their names without importing them. [docs/CONSOLE.md](docs/CONSOLE.md), [docs/FETCH.md](docs/FETCH.md), [docs/CRYPTO.md](docs/CRYPTO.md), [docs/ENCODING.md](docs/ENCODING.md), [docs/DOMPARSER.md](docs/DOMPARSER.md) and [docs/JSONL.md](docs/JSONL.md) describe them, and [docs/DEBUGGER.md](docs/DEBUGGER.md) the `debugger` folder behind `//debugger`. A script that imports `markdown/markdown.esx.js` gets `markdown.print(text)`, which shows Markdown in the console with the `console` and `highlight` folders' help (`examples/5_Markdown.js` shows a file).

### Writing code for Windows Script Host

- **A file is a module:** strict mode, `import` paths relative to the importing file, and `import.meta.url` a Windows path (`C:\Scripts\tool.js`), not a `file:` URL.
- **What only the interpreter runs** ([CONTRACT §5](docs/CONTRACT.md#5-what-raises-baselineunsupportederror)): top-level `await`, direct `eval` that sees local variables, and `with`. Compiling refuses them. A program that must compile starts its async work with a call, `main();`, not `await main();`.
- **There is no `window`, `document` or `process`.** Use `globalThis`, and `WScript` for the host: `WScript.Arguments`, `WScript.StdOut`, `WScript.Quit(code)`. A library's browser fallback (`else window.X = X`) needs `globalThis` instead.
- **Deviations that matter most** (CONTRACT §6 has them all, with reasons):
  - getters, setters and Symbol-keyed properties work only in baseline's code. Native JScript and COM objects see markers instead (D1), so pass plain data to `ActiveXObject` methods;
  - BigInt arithmetic and comparison throw a `TypeError`, and `0n` is true in a condition (D5);
  - read-only and frozen properties can still be written (D27);
  - a class that extends `Array` throws when it calls `super()` (D35);
  - a number printed as text may end in another last digit than Node's, though it reads back as the same number (D11). JScript's own Math functions may differ from V8's by an ulp.
- **COM objects:**
  - JScript's assignment through a parameterized property works: `dictionary.Item(key) = value`;
  - a COM collection (a folder's `Files`, a WMI query, a `Scripting.Dictionary`, `WScript.Arguments`) is iterable: `for…of`, spread, destructuring and `Array.from` walk it with one `Enumerator`, but it has no `Symbol.iterator` to read (D42). An `Enumerator` itself is not iterable;
  - `typeof` can be `'unknown'` or `'date'`. Two COM dates subtract to milliseconds, but compared with `<` or `>=` they give `-1` or `0`, not booleans;
  - plain JScript reads a module's export with `baseline.get(exports, "name")`, since an export may be an accessor.
- **Text files:** `baseline.loader(path)` reads UTF-8 and drops a byte order mark; FileSystemObject reads the ANSI code page. Write UTF-8 with `ADODB.Stream` (README, "Text files"), which adds a byte order mark.
- **Speed:** in compiled code, a write by computed index (`bytes[i] = x`, typed arrays included) and every regular expression go through the runtime. A million index writes take tens of seconds. Do bulk work on bytes and long strings through COM (`ADODB.Stream` for UTF-8, MSXML's `bin.hex` for bytes) or with string methods that take no regular expression. `"ban assists"` removes a few checks (CONTRACT §4).

### Embedding baseline in your own host

Evaluate `baseline.js` with `eval` at the **top level** of a plain JScript file: JScript runs `eval` in its caller's scope, so inside a function baseline would not become a global. Then:

| Call | Does |
|---|---|
| `baseline(source, { use, ban, path, output, outputFormat })` | compiles to ES3; the result is a String, with `.output` |
| `baseline.eval(source, options)` | interprets, and returns the last statement's value (a promise for a module that awaits); `drain: true` runs its jobs and timers before it returns |
| `baseline.importModule(path)` | loads a module with its imports, runs it once, and returns its exports |
| `baseline.drain()` | runs waiting promise callbacks and timers until none are left; a host calls it when its own code ends |
| `baseline.wait(promise)` | runs them until the promise settles, then returns its value or throws its reason |
| `baseline.uncaughtErrors()` | how many errors `drain` reported and carried on past |

README ("Using baseline from your own script") has the rest. A syntax error carries `line`, `column`, `source` and, where baseline knows the file, `path` (CONTRACT §3).

### Checking your work

- Run the script under xscript. For standard code, run it under Node too and compare: baseline's reference is the specification, and Node is the usual stand-in for it.
- Print with plain strings when output is compared. The console colors values, and escapes characters outside ASCII when its output is redirected (`\u{e9}`).
- **Check files your tools write.** Shells and editing tools may collapse doubled backslashes, decode `\uXXXX` escapes into raw characters (a raw U+2028 in a regular expression is a syntax error), or slip in control characters. `node tests/tools/escape-audit.js FOLDER` finds decoded escapes. Batch files need CRLF line ends (`.gitattributes` keeps them).

## Modifying baseline

### Where things are

- **`baseline.js`:** one hand-written ES3 file, which JScript runs as it is, in sections in this order (STYLEGUIDE §VIII): environment, diagnostics, lexer (`Lexer`), parser (`parse`), scope analysis (`analyze`), the lowering passes (`Lowerer`, with `choosePrefix` and `fresh` for generated names), the printer (`printProgram`, with the output formats), the interpreter (`baseline.eval`), the runtime (the event loop, the property layer, the built-ins), and orchestration (`baseline()`, `compileSource`, options and flags, the header). `baseline.internals` exposes `Lexer`, `parse`, `analyze`, `printProgram` and `parsePattern` to tools.
- **The hosts:** `xscript.js` (ES3, like `baseline.js`), `xscript.bat`, and `run.js` and `compile.js`, which only call `xscript.js`.
- **The ESX folders:** `console`, `fetch`, `crypto`, `encoding`, `domparser`, `jsonl`, `highlight`, `markdown` and `debugger`, run through baseline; `xscript //C NAME` writes a compiled copy into `NAME\dist`, which git ignores. `xscript //C markdown\markdown.esx.js` compiles `markdown` with its `syntax` subfolder and the `console` and `highlight` modules it imports, each into its own folder's `dist`. The debugger's inspector window (`debugger/inspector.js`) compiles itself and the modules it imports into `%LOCALAPPDATA%\baseline\debugger\<fingerprint>` on first use, and again once `baseline.js` or one of them changes; each start deletes the copies no window has used for a week.
- **The documents:**
  - [docs/CONTRACT.md](docs/CONTRACT.md): the guarantee, the flags, what is refused, and the deviations;
  - [docs/GRAMMAR.md](docs/GRAMMAR.md): the language, pinned to ES2025, and the extras;
  - [docs/PROOF.md](docs/PROOF.md): why each lowering is right; every rule has an ID such as `R-GEN-3`;
  - [docs/COVERAGE.md](docs/COVERAGE.md): which fixtures run each built-in; generated, never edited by hand.
- **`proposals/`:** forms baseline might add. They are planning documents: build one only when the maintainer decides to.

### Rules

- **Style:** [docs/STYLEGUIDE.md](docs/STYLEGUIDE.md). In short:
  - ES3 only in `baseline.js` and `xscript.js`;
  - every `var` at the top of its function, comma-first;
  - `for` loops and standalone blocks labeled, and `continue` and `break` naming their label;
  - single quotes for symbols the program reasons about, double quotes for messages;
  - JSDoc blocks with ` - ` before each parameter's description;
  - a comment naming each character code (`47 /* '/' */`);
  - comments that say why, not what.

  Code in the ESX folders follows the same rules in ESX: `const` and `let` instead of `var`.
- **Stages** (STYLEGUIDE §VIII):
  - every stage after the lexer works on trees, never on text;
  - each pass declares the node types it takes and removes;
  - every operand is evaluated once, in source order;
  - output is deterministic;
  - generated names come from the lowerer's name service, never built by hand.
- **Errors:** baseline raises only `SyntaxError`, `TypeError`, `baseline.UnsupportedError` and `baseline.InternalError`. Input errors are found before lowering starts, and name the line, the column and the text.
- **Spec citations** use the ES2025 numbering (GRAMMAR §1), on the line above the code that implements the algorithm. Check a section number in the specification before you cite it; when unsure, cite the algorithm by its name.
- **A change in behavior changes the documents in the same commit:**
  - a deviation added, narrowed or removed changes CONTRACT §6, and PROOF §5.11 for one that applies to `baseline.eval`;
  - a new lowering rule gets an ID in PROOF;
  - a refused feature changes CONTRACT §5;
  - a built-in added to the runtime means running `coverage.js --write`;
  - and README says what a user would notice.
- **The documents say only what the repository holds** (`docs-check.js` checks links, paths, sections and IDs), and nothing about the projects that use baseline: no other project's names, no personal paths.
- **Speed matters.** Time a change to a hot path before committing it (`stress-bench.js`, and how long `baseline.js` takes to load). Interleave the runs before and after: the machine's load can double a time from one run to the next.

### Tests

The tests need Node, as the reference, and Windows, for cscript. [tests/README.md](tests/README.md) explains each tool and how to write a fixture: choose values that tell the right answer from the likely wrong ones, never let output depend on the order of two pending timers, and add a `.ref.js` translation for the extras.

| Run | After changing |
|---|---|
| `node tests/all.js` | anything, before committing: the bible, then every suite below (about ten minutes) |
| `node tests\bible\run.js` | anything: one program that mixes every part, run under Node, interpreted and compiled |
| `node tests/run.js` | anything in `baseline.js`: every fixture, compiled and interpreted, against Node |
| `node tests/run.js --modes=compiled --format=minify` (and `beautify`, `typify`) | the printer or the lowerer |
| `node tests/tools/internal-check.js` | the compiler: no `InternalError`, every output valid ES3 and recognized as compiled |
| `node tests/tools/parse-check.js` | the lexer or parser, against Node's verdicts |
| `node tests/tools/roundtrip-check.js baseline.js xscript.js run.js compile.js` | the printer (it takes ES3 files only) |
| `cscript //nologo tests\tools\host-check.js` | anything COM objects or the event loop touch |
| `node tests/tools/debug-check.js` | the interpreter's debug core (`baseline.debug`), or how the interpreter runs statements and calls |
| `node tests\debugger\run.js` | the debugger (`debugger/`): its program side, channel, inspector screens and window |
| `node tests/tools/xscript-check.js` | `xscript.js`, `xscript.bat`, `run.js` or `compile.js` |
| `node tests\console\run.js` | the console, or anything it prints with |
| `node tests\fetch\run.js` (and `--compiled`) | `fetch`, or the event loop |
| `node tests\crypto\run.js` (and `--compiled`) | `crypto` (`crypto.subtle` too), `atob`, `btoa` or `DOMException` |
| `node tests\encoding\run.js` (and `--compiled`) | `TextEncoder` or `TextDecoder` |
| `node tests\domparser\run.js` (and `--compiled`) | `DOMParser`, `XMLSerializer`, or the DOM they build |
| `node tests\jsonl\run.js` (and `--compiled`) | `JSONL` |
| `node tests\markdown\run.js` | the markdown folder, or the console's escapes and the highlight folder's colors it uses |
| `node tests/tools/coverage.js --write` | the runtime's built-ins (about five minutes) |
| `node tests/tools/math-check.js`, `binary-check.js`, `normalize-check.js` | Math, binary data, or `normalize` |
| `node tests/tools/case-check.js` | the `i` flag's case-insensitive matching, or the case tables `unicode-tables.js` writes |
| `node tests/tools/bignum-check.js` | crypto's arithmetic for its public keys (`crypto/bignum.esx.js`) |
| `node tests/tools/curve-check.js` | crypto's elliptic curves (`crypto/ec.esx.js`, `crypto/curve25519.esx.js`) |
| `node tests/tools/rsa-check.js` | crypto's RSA (`crypto/rsa.esx.js`) |
| `node tests/tools/docs-check.js` | any document, and any error message that links to one |

- **Never edit `baseline.js` while a test run is going:** each process rereads it, so the run would test two versions.
- A defect gets a fixture of its own in `tests/fixtures/regressions`.

### Committing

- Run the checks the change touches, and the documents check, first.
- Stage only the paths you changed: a working tree may also hold line-ending changes git reports as modified.
- Say in the commit's title what changed, and in its body why, with what the tests showed.
