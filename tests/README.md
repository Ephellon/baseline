# Tests

## Running

```
node tests/all.js                                        # the bible, then every suite
node tests/all.js crypto fetch                           # only the suites named so
node tests/run.js                                        # baseline.js, both modes
node tests/run.js --filter=regressions/ --jobs=6         # some fixtures, six at a time
node tests/run.js --baseline=OTHER.js --modes=compiled --preload=A.js;B.js
```

`all.js` runs [the bible](#the-bible) first, then each suite below in turn, and ends with a line for each suite: its exit code and how long it took. A suite that fails prints its last lines, and the rest still run. Run it before committing; it takes about ten minutes.

`--baseline` tests another build, and `--preload` loads scripts before it (an older build may need polyfills); `--modes` is `compiled`, `eval` or both. `--format=minify` (or `beautify`, `typify`) compiles each Script fixture with that `outputFormat`, through `harness/wsh-host.js`, which reads it from `BL_OUTPUT_FORMAT`: `node tests/run.js --modes=compiled --format=minify`. A `// @module` fixture compiles as `baseline.importModule` does, in the default layout.

## The bible

`bible/bible.esx.js` is one program that uses every part of baseline at once. A part that breaks another shows up there: the console's groups after a fetch, a decoder reading past a typed array's offset, a decorator beside a private name. The suites below each test one part alone, so they say where the trouble is, and the bible runs before them.

It has twelve books. Each one mixes several parts: the language, its built-ins, baseline's additions, and the console, fetch, crypto, encoding, domparser and jsonl folders. Each check prints `ok` or `FAIL` with its label, and the last line counts the checks. A run with a failure ends with an error.

`node tests\bible\run.js` answers the bible's web requests from a small server on `127.0.0.1:47917`, and runs it three ways:

1. **Under Node**, the reference for the checks. Node runs none of baseline's additions, so a line that uses one ends with a ref comment: two slashes, `ref:`, and the same line in standard JavaScript, which Node's copy runs instead. Node's `ok` and `FAIL` lines must be those of `bible/expected/bible.txt`, every one `ok`. The rest of what Node prints is its own console's, which writes values its own way.
2. **Interpreted**, under `xscript.bat`.
3. **Compiled**, with `xscript //C //R`.

The last two must each print `bible/expected/bible.txt` exactly, the console's own lines included. A character outside ASCII in what cscript prints (a table's borders) counts as `?`, since the code page it is written in is the machine's.

`--record` writes the interpreted run as the expected output; Node's checks must still all pass, and the difference is worth reading before committing it. `--serve` only answers the requests, so the bible can be run by hand: `xscript tests\bible\bible.esx.js`.

Each fixture runs three ways:
1. **Reference:** the fixture, or its `.ref.js` translation when it uses the additions, under Node (`harness/node-host.js`).
2. **Compiled:** `baseline(source).output` under `cscript` (`harness/wsh-host.js compiled`).
3. **Evaluated:** `baseline.eval(source)` under `cscript` (`harness/wsh-host.js eval`).

Runs 2 and 3 must print exactly what run 1 prints. Results:

| Result | Meaning |
|---|---|
| `PASS` | output matches the reference |
| `FAIL` | output differs; the detail shows the first differing line |
| `INVALID-ES3` | JScript cannot parse the compiled output |
| `COMPILE-ERROR` | baseline threw while compiling a valid program |
| `TIMEOUT` | the process did not finish within `--timeout` seconds |
| `REF-ERROR` | the reference itself failed — the fixture is wrong |
| `SKIP` | the build has no `baseline.eval` |

## Writing a fixture

- Put it in `fixtures/<group>/NAME.esx.js`. Groups so far:
  - `corpus` — the language, one feature (or one of baseline's additions) per file;
  - `builtins` — the runtime's spec'd globals (Iterator, the Set methods, disposable stacks, weak references, `Function`, `RegExp`, `JSON`, `Reflect`, `normalize`, `BigInt()` conversion and `asIntN` / `asUintN`, radix `toString`, `toFixed` / `toExponential` / `toPrecision`, one fixture each for the Array, String, Number and Math, Object and Reflect, keyed-collection, and Promise and timer members, String objects (`string-objects`), the deprecated features that stay (`deprecated`), Symbol.toPrimitive at every conversion (`to-primitive`), Proxy (`proxy`), a Symbol's `toString` (`symbol-to-string`), Error's options and cause (`error-cause`), Date's parsing and strings (`date-strings`), the everyday operations a hobbyist's script uses (`everyday-values`, `everyday-code`), and the binary data: `array-buffer`, `typed-arrays`, `data-view`, `atomics`, `base64-hex`); `COVERAGE.md` shows which fixtures run each built-in;
  - `regressions` — every defect found, one file each;
  - `errors` — inputs baseline must reject;
  - `stress` — programs that look like real work (an invoice report, a tokenizer, an inventory of classes, a job scheduler, a ledger, a configuration reader, a sales pipeline), each written with code that is valid but unlikely: `switch (true)`, `continue` out of `do … while (false)`, a regular expression right after `if (…)`, HTML-like comments, `if (x) function f() {}`, a static private field read through a mixin's class, `Math.round(0.49999999999999994)`. A defect one finds gets its own fixture in `regressions` too. `tools/stress-bench.js` times them.
- Report results with `log(a, b, …)`. Each argument is printed by `harness/describe.js` as one line of ASCII.
- **Log values, not objects with accessors or Symbol keys.** `describe` runs as native JScript, so it would see the property layer's markers (`CONTRACT.md` D1). Log `String(big)` for BigInts and `typeof s` for Symbols.
- Use only the language and the globals `log`, `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval` and `queueMicrotask` — nothing from Node or WSH.
- Choose values that **distinguish** the right answer from the likely wrong ones. For example, `a + b ?? c` needs `b = null`, or both groupings print the same thing.
- **Never let output order depend on two pending timers**, or on a timer beside a notified `Atomics.waitAsync`. When its loop stalls past both, Node may settle them in either order, so the reference changes with the machine's load. Start the later one from the earlier one's callback, or log each result after the one before it.
- For the additions, which no engine runs (the pipe, radix-36 literals), add `NAME.ref.js`: the same program in standard JS, with each step written out by hand.
- Directives on the first lines:
  - `// @expect-error SyntaxError` — compiling must throw that error (the program is never run);
  - `// @compile-only` — only check that compiling succeeds and JScript can parse the output;
  - `// @module` — run as a Module from its own path, so relative imports resolve beside it. Node runs it with `vm.SourceTextModule`; the compiled run loads it through `baseline.importModule`, and the evaluated run through `baseline.eval(source, { use: ['module'], path })`. Put the files it imports in a subfolder with the extension `.mod.js`, so they are not taken for fixtures. A fixture that loads a statement library (`"use ./modules/statements.bsl"`) is a module too, so both runs pass its path; an `@expect-error` one needs no directive, since its compile check passes the path, and since any SyntaxError passes it, check once by hand that it fails for the reason its comment gives;
  - `// @eval-only` — run under `baseline.eval` only, for what compiled code refuses (`CONTRACT.md` §5: `with`, direct eval);
  - `// @compiled-only` — run compiled only, for what `baseline.eval` refuses;
  - `// @wrapped` — the compiled run evaluates the output inside a function, as a REPL helper or script loader might (`"use globals"`).
- A directive is a plain comment with a space after `//`, so it is never a magic comment: those (`//#`, `//@`) put their marker right after the `//` (ECMA-426 §11.1.2.1.1).

## Probes

`probes/` measures JScript itself rather than baseline:
- `jscript-quirks.js` — where JScript differs from the spec (71 checks, among them `host-call-assignment` and `typeof-unknown`, `eval-scope`: eval runs in its caller's scope even when called indirectly; `eval-function-expression`: eval completes `(function() {})` with undefined; Node confirms the expected column);
- `accessor-cost.js`, `com-guard.js` — how COM objects react to the property layer's check, and what the check costs.

`tools/unicode-tables.js` regenerates the Unicode tables inside `baseline.js` (identifier characters, the property-escape tables with their names, and the normalization tables) from Node's Unicode data; run it when the Unicode version changes.

`tools/normalize-check.js` compares `String.prototype.normalize` with Node's on every code point in all four forms, then on random sequences: `node tests/tools/normalize-check.js` (about four minutes).

`tools/host-check.js` runs what only a WSH host can show (assignment through a COM parameterized property, `typeof` of COM members, a COM object called as a function, optional calls of COM methods, String objects as native code and JScript's boxing of `this` see them, `"ban assists"`, how a compiled program's footer leaves the event loop to the code that runs it: natively, under `baseline.globalEval`, and as a precompiled module imported through a host's `baseline.loader`, the header's hash (the value Node computes, and a one-character change that stops a file counting as precompiled), `baseline.promiseState`, the rejection tracker's count, with the runtime's own handlers, which programs turn on the copy of the legacy RegExp statics, and `script:` modules: a component as the default export, by `#id`, one instance however its path is written, a named import refused, a missing component, and paths rebased by the `output` option) through both engines against stated results: `cscript //nologo tests\tools\host-check.js`. `tools/internal-check.js` also checks that every fixture's output is recognized as precompiled, and stops being so when one character changes, that no output holds a lone surrogate, and that no function in `baseline.js` is declared twice in one scope.

`tools/coverage.js` writes `docs/COVERAGE.md`, which lists every function and accessor the runtime installs on a built-in with the fixtures that run it: `node tests/tools/coverage.js --write`. It runs the suite through an instrumented copy of `baseline.js`: `harness/coverage-probe.js` comes first, and each such function starts with a call to it. `run.js --coverage=DIR` collects what each run called. A call counts only in a passing run, and only when the program made it: not while the compiler runs, nor while `log()` writes a line, nor when a one-line control program makes it too. Each data property's value is compared with Node's. Run it again after changing the runtime or the fixtures (about five minutes).

`tools/debug-check.js` drives the interpreter's debug core (`baseline.debug`) with scripted controllers, and checks where a program stops and why: stepping in, over and out, breakpoints (once per line, conditions, paths in any case), `debugger;`, throws (once for a value rethrown out of a call; every one, or only those nothing catches, through try, the catch operator, promises and awaits), a pause asked for while running, the call stack across files (generator and async frames by name), scopes, evaluation in a frame, eval code, a controller that throws, and that a program started without a debugger never stops: `node tests/tools/debug-check.js`.

`tools/binary-check.js` compares the runtime's binary data with Node's: every binary16 bit pattern, random binary32 and binary64 patterns and values, 64-bit BigInt patterns and the integer types at their edges, in both byte orders and with both store layouts (`baseline.packedBytes`): `node tests/tools/binary-check.js` (about a minute and a half).

`tools/regex-check.js` runs regular expressions against Node's: random patterns over the forms JScript's own engine reads its own way (the dot, under `s` too, `\s`, `\w`, classes and ranges, Annex B escapes, numbered and named groups and backreferences, lookaheads, quantifiers, letters under `i`), with random flags, each on random strings holding the characters where the engines part (the Unicode spaces, the line terminators, U+0130 and the other letters that fold to or from ASCII). Node gives the expected results; cscript runs the same cases through baseline's `RegExp`, natively where it can (R-REGEX-1) and on the matcher otherwise, and every match, capture, named group, `lastIndex`, `source` and `flags` must agree, and so must a replace with `$<name>` or `$1` in its template. It reports how many cases ran natively: `node tests/tools/regex-check.js` (3,000 cases, about a minute; `node tests/tools/regex-check.js 20000 7` for more cases, from seed 7).

`tools/case-check.js` checks the `i` flag on every code point with a case, with and without `u` (without it, code units only). Each one is tried against the members of its class, its own upper and lower case, and its neighbors, four ways: as a literal, as a class, in a wide range that holds it but not the other (tried through the other's class), and in a backreference on the two. Node gives the expected answers; cscript runs the same through baseline's `RegExp`, whose matcher reads the case tables `tools/unicode-tables.js` writes into `baseline.js`: `node tests/tools/case-check.js` (about 51,000 tests, under ten seconds; `tests/all.js` runs it).

`tools/bigint-check.js` compares the operators that take BigInts on the right of `~=` and `~:` (`baseline.math*`, `baseline.truthy`; `GRAMMAR.md` §6.8) with Node's BigInt arithmetic: random values of every size and sign, the edges of the runtime's 10^7 limbs and powers of two, through every binary, relational, shift, unary and update operator, BigInts against Numbers and strings both ways round, the spec's errors, and Numbers alone: `node tests/tools/bigint-check.js` (about half a minute; `node tests/tools/bigint-check.js 10000` for more rounds).

`tools/bignum-check.js` compares crypto's own arithmetic, `crypto/bignum.esx.js`, which its public keys use, with Node's BigInt: random numbers of every length up to 4,200 bits, the edges of its 26-bit limbs and powers of two, through bytes both ways, the four operations, shifts, bits, the inverse modulo a number, and Montgomery's multiplication, sums, differences and powers modulo an odd number. The module runs under Node there; the crypto suite's `bignum` fixture checks that cscript agrees: `node tests/tools/bignum-check.js` (7,000 checks, about two seconds; `node tests/tools/bignum-check.js 4000` for more rounds).

`tools/curve-check.js` checks crypto's elliptic curves (`crypto/ec.esx.js`, `crypto/curve25519.esx.js`) against Node's own `crypto`: each curve's base point on its curve and of the order its `n` says, RFC 6979's ECDSA signature and RFC 8032's and RFC 7748's vectors, and random keys of Node's for P-256, P-384, P-521, Ed25519 and X25519: public keys, shared secrets, compressed points, and signatures both ways, Ed25519's byte for byte: `node tests/tools/curve-check.js` (about 200 checks, a few seconds; `node tests/tools/curve-check.js 40` for more keys).

`tools/rsa-check.js` checks crypto's RSA (`crypto/rsa.esx.js`) against Node's own `crypto`, with keys of Node's of 1024 and 2048 bits: RSASSA-PKCS1-v1_5's signatures byte for byte with each hash, RSA-PSS and RSA-OAEP both ways round, a wrong label or salt length refused, and keys of 512, 1024 and 1536 bits the module makes, which Node must take and sign with: `node tests/tools/rsa-check.js` (135 checks, a few seconds; `node tests/tools/rsa-check.js 10` for more keys).

The fixtures' output is what they log: `harness/wsh-host.js` drops the compiler's warnings (`CONTRACT.md` §3), which the BigInt fixtures give.

`tools/math-check.js` compares the Math functions the runtime installs with Node's: the exact cases bit for bit, exact powers and cubes, and random inputs of every magnitude within 3 ulps, with `round`, `max` and `min`, which the runtime repairs, held to Node's exactly: `node tests/tools/math-check.js`.

`tools/stress-bench.js` times the `stress` fixtures under cscript: compiling each one, running what was compiled, and running it under `baseline.eval`, as the best of several rounds, and how long `baseline.js` takes to load: `cscript //nologo tests\tools\stress-bench.js` (about a minute; `--repeat=N`, `--filter=TEXT`, `--group=NAME` for another group, `--baseline=PATH` to time another build). Each round runs in a process of its own, since `baseline.eval` keeps one global environment, where a second run of a top-level `const` would be a redeclaration. It counts each run's `log()` calls rather than checking them: `run.js` does that.

`tools/xscript-check.js` runs `xscript.bat` from another folder, as a person would, and checks its output and exit code (105 cases):
- a script with arguments, `//C` compiling a folder, the compiled copy run, and `//C //R` compiling one file and running the copy (refused for a folder);
- `//C` following imports: a module of another folder, imported by two spellings, compiled into its own `dist` with the modules it imports and `import()`s, a note for an `import()` of an expression, and the copies run, one module for both spellings, `import.meta.url` naming the source, a late `import()` found beside its module; a source newer than its copy, or a changed copy, running from the source; and a source entry running its imports' up-to-date copies;
- `//Cache`, with `XSCRIPT_CACHE` naming a scratch folder: no copy without it; a copy kept for the file and for what it imports, `import.meta.url` still naming the source; those copies run again without compiling, the switch in any case; a changed file compiled again, its old copy replaced and the other kept; a file with top-level `await` run from its source, with no copy; `//Cache` refused with `//C` and with `//debugger`; and `//S //Cache` keeping it for later runs;
- the switches: cscript's `//T`, before or after the file; `//B` (no error shown, exit code 0); `//H:WScript` and `//H:CScript` (the host that ran, written to a file, so that wscript shows no message box); `//Logo`, with the logograph plain under `NO_COLOR` and painted a character at a time under `FORCE_COLOR`; `//S` saving switches in a scratch `APPDATA`, a later run taking them first, the command line changing them, and `//S` alone clearing them; `//?`; the refused `//E`; an unknown switch;
- the exit code 1 for a thrown error, a timer's error, a failed `async main()`, a rejection nothing handled or handled too late, and a top-level `await` that threw (exit code 0 for a handled one);
- the error pointer, compared space for space: a syntax error on a tab-indented line (running and compiling), one in an imported module showing that module's lines, a regex literal the matcher cannot run yet refused at the literal (running and compiling), and nothing under `//B`;
- `//highlight`: a file without line numbers, and with them under `//highlight:lines`, plain under `NO_COLOR` and each kind of word in its color under `FORCE_COLOR`, the other switches ignored (nothing compiled), and the file printed as it is, unnumbered, by a copy of xscript without the `highlight` folder;
- `//O`: a minified copy compiled and run, written on one line with its header, `//O` taken for a run in any case, and an unknown format refused;
- `//Stats` after `//C`, and refused without it; `//repl` fed its entries on the standard input (a declaration kept for the next entry, an unfinished entry going on, `.es3`, `.break`, an unknown command, an error), and refusing a file;
- a `script:` import of a component beside the importing file, interpreted and compiled into `dist`, and a named import refused;
- `//C:wsc`: a module with a namespace and exports of its own compiled into two components, each kind of member (a function, an `async` one, one waiting on a timer, a value, a class, a name imported from a third file) used from plain JScript and from ESX, `BASELINE_JS` followed (and a component failing when it names no file), and a `default` export and a folder refused;
- `.wsf` files: a job with an `<object>` (by `progid` and by `classid`), a `<resource>`, a `src=` script and scripts written in the file sharing their globals; the default job (the first with `accent="esx"` scripts); `//Job` in any case, and a job the file lacks; only the marked scripts of a job that has some; a file without an XML declaration whose script holds `<` and `&`; a syntax error's line in the file; the refused VBScript, `<reference>`, `<object events="true">` and `//C`; and `run.js` running one;
- that a program the script starts does not see `XSCRIPT_OPTIONS`, and that `run.js` and `compile.js`, which call `xscript.js`, still work.

Run it with `node tests/tools/xscript-check.js`.

Run each with `cscript //nologo tests\probes\NAME.js`. `CONTRACT.md` and `GRAMMAR.md` cite them by check name.

## The console and the documents

The console (`console/`) has fixtures of its own in `tests/console/fixtures/`: `node tests\console\run.js` runs each one under Node and compiled under cscript, and compares the output with `tests/console/expected/` ([docs/CONSOLE.md](../docs/CONSOLE.md#tests)).

So does crypto (`crypto/`), in `tests/crypto/fixtures/`: `node tests\crypto\run.js` runs each one under Node, whose own `crypto`, `atob`, `btoa` and `DOMException` are the reference, and under `xscript.bat`, and compares the output with `tests/crypto/expected/`; `--compiled` runs the compiled copy ([docs/CRYPTO.md](../docs/CRYPTO.md#tests)). A fixture marked `// @compiled-only` runs only with `--compiled`, since the interpreter would take minutes over its public keys' arithmetic, and `tests/all.js` runs the suite both ways.

So does encoding (`encoding/`), in `tests/encoding/fixtures/`: `node tests\encoding\run.js` runs each one under Node, whose own `TextEncoder` and `TextDecoder` are the reference, and under `xscript.bat`, and compares the output with `tests/encoding/expected/`; `--compiled` runs the compiled copy ([docs/ENCODING.md](../docs/ENCODING.md#tests)).

So does domparser (`domparser/`), in `tests/domparser/fixtures/`: `node tests\domparser\run.js` runs each one under Node, which has no `DOMParser` and so loads the folder's own module first and runs it natively, and under `xscript.bat`, and compares the output with `tests/domparser/expected/`; `--compiled` runs the compiled copy. A browser's own `DOMParser` checked the expected output ([docs/DOMPARSER.md](../docs/DOMPARSER.md#tests)).

So does jsonl (`jsonl/`), in `tests/jsonl/fixtures/`: `node tests\jsonl\run.js` runs each one under Node, which has no `JSONL` and so loads the folder's own module first and runs it natively, and under `xscript.bat`, and compares the output with `tests/jsonl/expected/`; `--compiled` runs the compiled copy. Its files fixture runs under xscript only ([docs/JSONL.md](../docs/JSONL.md#tests)). The crypto, encoding, domparser and jsonl runners are all `tests/tools/helper-run.js`, given the folder.

So does fetch (`fetch/`), in `tests/fetch/fixtures/`: `node tests\fetch\run.js` runs each one under Node, whose own `fetch` is the reference, and under `xscript.bat`, with a small HTTP server on `127.0.0.1:47913` answering both, and compares the output with `tests/fetch/expected/`; `--compiled` runs them on the compiled `fetch\dist` ([docs/FETCH.md](../docs/FETCH.md#tests)). The fixtures print with `console.log`, which xscript loads for them, and escape every character outside ASCII themselves.

The debugger's program side (`debugger/program.esx.js`) runs the programs in `tests/debugger/fixtures/` under cscript, through `tests/debugger/program.js`, while `node tests\debugger\run.js` plays the inspector window through the session's folder: it checks what the program side says at each step (stops and why, scopes, evaluation, expanding an object and reading a getter, breakpoints, stepping, a stop at a throw, a pause while running, sources, detaching, and an inspector that goes quiet). Then it plays each scenario of `tests/debugger/screens/` (messages from the program side, keys, a new size) through the inspector window (`debugger/inspector.esx.js`, through `tests/debugger/screens.js`, at 100 by 28 without colors, but `colors.json` in color, each escape printed as ␛), and compares what it sent and the screens with `tests/debugger/expected/`; `--record` writes them instead, and `--screens` runs only these. Last, it runs both sides as `xscript //debugger` would, the inspector window's own script (`debugger/inspector.js`, compiled into its cache) included, with the keys and ticks `debugger/keys.ps1` would send written to its input instead, and checks that the session stops before the first statement and at a breakpoint, evaluates in the Console and ends, that both exit 0, and that the session's folder is cleared. The window gets a scratch `%LOCALAPPDATA%`, holding the real cache's copies and stale and recent ones made for the test, to check which its start deletes; a copy it had to make is kept in the real cache, for the next run ([docs/DEBUGGER.md](../docs/DEBUGGER.md#tests)).

The markdown folder (`markdown/`) renders the documents in `tests/markdown/fixtures/`: `node tests\markdown\run.js` renders each one under cscript, through `tests/markdown/render.js`, plain and then in color at 60 columns, and compares the result with `tests/markdown/expected/`; `--record` writes the results as the expected output instead.

`tools/docs-check.js` checks that the documents say only what the repository holds: every relative link and anchor resolves, every repository path in backquotes exists, every `FILE.md §N` names a heading of that file, every deviation (`D12`) and rule (`R-GEN-3`) cited in the documents, `baseline.js` or the tests is defined, every name in PROOF's evidence table is a fixture or a script, and PROOF §5.11 lists exactly the deviations CONTRACT marks for `baseline.eval`: `node tests/tools/docs-check.js`.

`tools/style-check.js` checks baseline's own scripts against `docs/STYLEGUIDE.md` (`docs/LINT.md`): `node tests/tools/style-check.js` runs the rules of the phases the files are clean of, and `--phase=4` every rule, `--list` lists them, and `--fix` makes the edits that cannot change meaning (a few seconds).
