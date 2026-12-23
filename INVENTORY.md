# Inventory of the Nov 26 build

What `baseline.2026-11-26.js` (the build hard-linked into Ghetto95 and CCR) accepts, and what it does with each feature, so the rewrite drops nothing it supported.

**The rewrite, for comparison:**
- **The new `baseline.js`:** 113 of 113 runs pass on the current 63 fixtures, compiled and `baseline.eval` alike.
- **The Nov 26 build:** 2 of 46 on the fixtures that existed then.

`PROOF.md` §9 lists what each new fixture covers.

The Nov 26 results come from running `tests/` against it:

```
node tests/run.js --baseline=baseline.2026-11-26.js --modes=compiled --preload=<Ghetto95>/symbol.js;<Ghetto95>/json3.js;<Ghetto95>/polyfills.js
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
| `regex-*` | partly (flag rewriting) | none yet | — |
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
| `radix-36` | yes | `corpus/25` | `0_baseline` is 727936938 instead of 885491199914 (32-bit overflow in `parseNumber`) |
| `radix-fractions` | yes | `corpus/25` | not reached |
| typeof of newer types | yes (`TYPEOF`) | `corpus/15` | invalid ES3 |
| strict mode | no | `regressions/strict-mode` | `this` in a plain call is the global object |
| string indexing | no | `regressions/string-index` | `s[i]` is `undefined` (JScript's own behavior) |

**Tokenized with no meaning:** `.=`, `~=` and `@` (decorators). The rewrite defines `.=` and `~=` (`GRAMMAR.md` §6.3, §6.4) and rejects `@` (§6.5).

**Early errors:** none of the 7 error fixtures is rejected. `a ?? b || c`, `-x ** 2`, `1__0`, a pipe without a topic, an unknown flag, a flag after code, and top-level `using` all compile.

---

## Public API

The shape of the Nov 26 API, and what the new build does with each part. Outside the old builds themselves, only two callers exist in Ghetto95:
- `core.js:129`, `global.baseline(module)`, which uses the returned String;
- `polyfills.js:9923`, in `debug()`.

| Name | Used by | New build |
|---|---|---|
| `baseline(source, options)` → String with `.output`, `.abstractSyntaxTree`, `.transformedSyntaxTree`, `.startedTransform`, `.stoppedTransform`, `.transformingTook` | `core.js`, `polyfills.js` `debug()` | kept, plus `.input`, `.precompiled`, `.features` and `.flags` |
| `.tokens` on that String, `baseline.metadata`, `baseline.options` | nothing outside the old build | dropped (the parser reads tokens on demand) |
| `baseline.eval(source, options)` | — | **new:** runs ESX directly (`CONTRACT.md` G3); returns the completion value |
| options `include_headers_and_footers`, `explicitly_assign_top_scope_to_global` | `polyfills.js` `debug()` | a `TypeError` naming the new form: `ban: ['headers']`, `use: ['global-scope']`. `global-scope` is not implemented yet (`CONTRACT.md` §4). `debug()` evaluates REPL input, which `baseline.eval` already does with Script semantics (vars on the global object, `let`/`const` kept across inputs), so `debug()` can switch to it at swap-in. |
| options `treat_nan_as_undefined`, `allow_proposals`, `automatically_dispose_using` | — | a `TypeError` naming `use: ['nan-nullish']`, `use`/`ban: ['proposals']`; the last is removed |
| option `path` | — | **new:** where the source came from, for `baseline.eval`'s module resolution |
| `/* @baseline <hash> \| Nms \| Nst */` header, and the precompiled-input check | `core.js` startup | kept; the header is on line 1 with the code, and counts statements |
| `baseline.coalesce`, `nullish`, `defined`, `toAny`, `stopAny`, `_Map` | generated code only, plus CCR `xline.js` (`baseline.defined`, `baseline._Map`) | removed: inline code and spec'd globals replace them; CCR `xline.js` is a separate build and keeps its own |

## Runtime globals

| Global | New build |
|---|---|
| `yield`, `yield.to`, `yield.all`, `GeneratorFunction` | removed (non-spec). Generators compile to state machines behind `baseline.generator`. `polyfills.js` defines its own copies, which retire with the rest of its overlap. |
| `Iterator` | not installed yet: the ES2025 `Iterator` global and its helpers are planned (`CONTRACT.md` D8) |
| `imports` | not installed; `core.js` defines its own |
| `atob`, `btoa` | not installed; only the old build used them |
| `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval`, `queueMicrotask` | installed, re-specified against the HTML standard, run by `baseline.drain()` |
| `Symbol`, `Promise`, `Map`, `Set`, `WeakMap`, `WeakSet`, `BigInt`, `AggregateError`, `SuppressedError`, `globalThis`, `Function.prototype.bind`, `Object.assign`, … | installed as spec'd versions (`CONTRACT.md` §8) |
| `__TEMP_…__`, `__TIMERS_…__`, `__TIMER_ID_…__`, `__EMPTY_TIMER_QUEUE_…__` | removed. Temporaries become local `var`s; timers live in the runtime's event loop. |

## Other builds

Four other builds exist and are out of scope; each keeps working as it is:
- `~/Development/xscript/baseline.js`, the regex-based transpiler;
- `~/Development/xscript/xline.js`, close to the April snapshot `baseline.2026-04-18.js`;
- `Work/CCR/xline.js`, a third variant;
- `Ghetto95/files/etc/baseline.js` and `Ghetto95/plugins/extras/baseline.js`, a stale 1,723-line version.
