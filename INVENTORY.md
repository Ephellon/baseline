# Inventory of the Nov 26 build

What `baseline.2026-11-26.js` (the last build of the old design) accepts, and what it does with each feature, so the rewrite drops nothing it supported.

**The rewrite, for comparison:**
- **The new `baseline.js`:** all 144 runs pass on the current fixtures, compiled and `baseline.eval` alike (`PROOF.md` §9).
- **The Nov 26 build:** 2 of 46 on the fixtures that existed then.

The Nov 26 results come from running `tests/` against it, with the scripts it needed loaded first (a `Symbol` polyfill, JSON3, and a general polyfill library):

```
node tests/run.js --baseline=baseline.2026-11-26.js --modes=compiled --preload=SYMBOL.js;JSON3.js;POLYFILLS.js
```

The full table is in `tests/results-2026-11-26.md`. **Summary: 2 of 46 fixtures pass** (`18-nullish`, and the compile-only `04-modules`). Of the other 44:
- 18 give wrong results;
- 15 produce output JScript cannot parse;
- 4 never finish (killed after 60 seconds);
- 7 are error fixtures that compile without an error.

A fixture stops at its first failure, so a feature listed next to a failing fixture may itself be fine. The **Handles it** column says whether the old code has a branch for the feature at all.

---

## Syntax features

Tags are from `GRAMMAR.md` §9.

| Tag | Handles it | Fixtures | Result |
|---|---|---|---|
| `accessors` | classes only | `regressions/getter-literal`, `regressions/class-private-getter` | object-literal getters copied unchanged (invalid ES3); class accessors never finish compiling |
| `keyword-properties` | yes (`RESERVED_PROP`) | `corpus/23` | invalid ES3 |
| `trailing-commas` | — | none yet | — |
| `let-const` | yes | `corpus/05`, `regressions/block-scope-shadow`, `const-assignment`, `temporal-dead-zone` | block bindings leak out of their block; inner `let` overwrites the outer; no TypeError on `const` assignment; no TDZ |
| `arrows` | yes | `corpus/11` | `arguments` inside an arrow is `undefined` |
| `classes` | yes | `corpus/06` | never finishes compiling |
| `templates` | yes | `corpus/01` | invalid ES3 |
| `destructuring` | yes | `corpus/07`, `corpus/08` | invalid ES3 (objects); TypeError in parameter patterns (arrays) |
| `defaults` | yes | `corpus/12` | default applied for `null` as well as `undefined` |
| `rest` | yes | `corpus/13` | tagged-template `strings.raw` missing (TypeError) |
| `spread` | yes | `corpus/21` | invalid ES3 |
| `object-shorthand` | yes | `corpus/09`, `regressions/object-shorthand-spread` | computed method key lost; `{a}` leaks into output (invalid ES3) |
| `for-of` | yes (`FOR_OF`) | `corpus/20`, `regressions/for-of-closure` | invalid ES3 (`\u{…}` escape); closures share one undeclared global |
| `generators` | yes (eager runtime) | `corpus/14`, `regressions/generator-lazy` | invalid ES3; the body runs at creation, so an infinite generator hangs |
| `modules` | yes (`IMPORT`, `EXPORT`, `import()`) | `corpus/04` | compiles to parseable ES3 (not run: the imported files do not exist) |
| `binary-octal` | yes | `corpus/02` | invalid ES3 somewhere in the file |
| `unicode-escapes` | no | `corpus/20` | `\u{1F600}` passed through (invalid ES3) |
| `regex-*` | partly (flag rewriting) | none then | — |
| `exponent` | yes | `corpus/17` | invalid ES3 |
| `async` | yes (`ASYNC_FN`, `AWAIT`) | `corpus/19` | invalid ES3 |
| `object-spread` | yes | `corpus/22` | invalid ES3 |
| `optional-catch` | yes (`CATCH_EMPTY`) | none yet | — |
| `optional-chaining` | yes | `corpus/10`, `regressions/optional-chain-short-circuit` | `deep?.a?.b?.c` gives `undefined` instead of 42; no short-circuit |
| `nullish` | yes | `corpus/18`, `regressions/nullish-precedence`, `regressions/nullish-unary` | basic cases pass; wrong grouping next to `+`; invalid ES3 next to `!` / `typeof` |
| `bigint` | yes (`BIGINT`) | `corpus/03` | TypeError at run time |
| `logical-assignment` | yes | `corpus/16` | invalid ES3 |
| `numeric-separators` | yes | `corpus/02` | invalid ES3 somewhere in the file |
| `class-fields` | yes | `corpus/06` | never finishes compiling |
| `pipeline` | yes (`PIPELINE`) | `corpus/24` | basic chains pass; `f(1) \|> [%, f(2), %]` loses the topic |
| `using` | yes (disposes at program end) | `errors/using-script-top-level` | accepted at Script top level |
| `base36` | yes | `corpus/25` | `0_baseline` is 727936938 instead of 885491199914 (32-bit overflow in `parseNumber`) |
| `radix-fractions` | yes | `corpus/25` | not reached |
| typeof of newer types | yes (`TYPEOF`) | `corpus/15` | invalid ES3 |
| strict mode | no | `regressions/strict-mode` | `this` in a plain call is the global object |
| string indexing | no | `regressions/string-index` | `s[i]` is `undefined` (JScript's own behavior) |

**Tokenized with no meaning:** `.=`, `~=` and `@` (decorators). The rewrite defines all three (`GRAMMAR.md` §6.3, §6.4, §6.6), and adds throw expressions (§6.5).

**Early errors:** none of the 7 error fixtures is rejected. `a ?? b || c`, `-x ** 2`, `1__0`, a pipe without a topic, an unknown flag, a flag after code, and top-level `using` all compile.

---

## Public API

The shape of the Nov 26 API, and what the new build does with each part. Hosts used two parts of it: a script loader that compiles each module (`baseline(module)`, using the returned String), and a REPL helper that compiles its input with the old options.

| Name | Used by | New build |
|---|---|---|
| `baseline(source, options)` → String with `.output`, `.abstractSyntaxTree`, `.transformedSyntaxTree`, `.startedTransform`, `.stoppedTransform`, `.transformingTook` | loaders, REPL helpers | kept, plus `.input`, `.precompiled`, `.features` and `.flags` |
| `.tokens` on that String, `baseline.metadata`, `baseline.options` | nothing outside the old build | dropped (the parser reads tokens on demand) |
| `baseline.eval(source, options)` | — | **new:** runs ESX directly (`CONTRACT.md` G3); returns the completion value |
| options `include_headers_and_footers`, `explicitly_assign_top_scope_to_global` | REPL helpers | a `TypeError` naming the new form: `ban: ['headers']`, `use: ['globals']` (`CONTRACT.md` §4). A REPL can also use `baseline.eval`, which already gives Script semantics (vars on the global object, `let`/`const` kept across inputs). |
| options `treat_nan_as_undefined`, `allow_proposals`, `automatically_dispose_using` | — | a `TypeError` naming `use: ['nanish']`, `use`/`ban: ['proposals']`; the last is removed |
| option `path` | — | **new:** where the source came from, for `baseline.eval`'s module resolution |
| `/* @baseline <hash> \| Nms \| Nst */` header, and the precompiled-input check | loaders | kept; the header is on line 1 with the code, and counts statements. `baseline.importModule` runs a precompiled module natively, and its footer leaves the event loop to the importing program (`CONTRACT.md` §8). The hash (`hashText`) is 16 hex digits of two polynomial hashes modulo primes, two code units a step: every import checks it, and in JScript it costs about a fifth of the 53-bit cyrb53 it replaced (about 0.35 µs a character, most of it reading the codes). Headers with the older hash no longer match, so those files compile again |
| `baseline.coalesce`, `nullish`, `defined`, `toAny`, `stopAny`, `_Map` | generated code only, and builds derived from the old one | removed: inline code and spec'd globals replace them; a derived build keeps its own |
| `baseline.packedBytes` | — | **new:** true (the default) packs four bytes into each slot of a buffer's store; false gives buffers made afterwards a slot per byte, faster and four times larger |
| `baseline.wait(promise)` | — | **new:** a synchronous await for hosts that cannot await, running jobs and timers until the promise settles |

## Runtime globals

| Global | New build |
|---|---|
| `yield`, `yield.to`, `yield.all`, `GeneratorFunction` | removed (non-spec). Generators compile to state machines behind `baseline.generator`. |
| `Iterator` | **installed:** the ES2025 global with its helpers; every built-in iterator inherits `Iterator.prototype` |
| `DisposableStack`, `AsyncDisposableStack`, `WeakRef`, `FinalizationRegistry` | **installed** (`CONTRACT.md` §8) |
| `Function`, `RegExp`, `String`, `Number`, `Date` | **replaced:** `Function` compiles ESX text; `RegExp` runs what JScript cannot on the runtime's matcher; `new String` gives each character an index property (`CONTRACT.md` D29); `String`, `Number` and `Date` convert their arguments through Symbol.toPrimitive (D33) |
| `JSON`, `Date.prototype.toISOString` / `toJSON` | **installed** (§25.5, §21.4.4.36–37); JScript has none |
| `ArrayBuffer`, `SharedArrayBuffer`, `DataView`, `Atomics`, `Int8Array` … `Float64Array`, `BigInt64Array`, `BigUint64Array` | **installed** (§25.1–25.4, §23.2); JScript has none. Elements are reached through the property layer (`CONTRACT.md` D30) |
| `imports` | not installed (a host's own) |
| `atob`, `btoa` | not installed; only the old build used them |
| `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval`, `queueMicrotask` | installed, re-specified against the HTML standard, run by `baseline.drain()` |
| `Symbol`, `Promise`, `Map`, `Set`, `WeakMap`, `WeakSet`, `BigInt`, `AggregateError`, `SuppressedError`, `globalThis`, `Function.prototype.bind`, `Object.assign`, … | installed as spec'd versions (`CONTRACT.md` §8) |
| `__TEMP_…__`, `__TIMERS_…__`, `__TIMER_ID_…__`, `__EMPTY_TIMER_QUEUE_…__` | removed. Temporaries become local `var`s; timers live in the runtime's event loop. |

## Other builds

Outside this repository, the xline and xscript wrappers are command-line hosts in the manner of `cscript`: they run a script through baseline (`baseline.eval`) with much the same arguments. Each carries an older build of baseline today (xline's is close to the April snapshot `baseline.2026-04-18.js`), and stale copies of the old build are deployed with host projects. Moving each wrapper onto this build is separate work.
