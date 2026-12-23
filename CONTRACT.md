# baseline Contract

This document defines what "correct" means for `baseline`. `PROOF.md` argues that the code meets it; the tests under `tests/` check that the code and the argument agree. `GRAMMAR.md` defines the input and output languages; `STYLEGUIDE.md` defines how the code is written.

---

## 1. Terms

- **ESX semantics** — the meaning ECMA-262 16th edition (ES2025, with Annex B) gives a program, extended by the ESX additions in `GRAMMAR.md` §5–§6 and by the semantics of the file's flags (§4 below).
- **JScript** — the engine `cscript` loads on the target machines. It reports the version string `11.0.16384`, and it behaves as ES3, as measured by `tests/probes/jscript-quirks.js`.
- **Compiled code** — output of `baseline()`, and code run by `baseline.eval`. **Native code** — everything else running in the same JScript process: files loaded without baseline, `"use es3"` files, JScript's built-in functions, and COM objects.
- **Observable behavior** — what a program does that another part of the system can see. That means:
  - values it returns;
  - which error type it throws, and at which step;
  - the order and arguments of every call it makes to host objects (`WScript.Echo`, file writes, …);
  - the order and arguments of every call into user functions, including getters and setters;
  - whether it terminates.

  These are **not** observed: error message text, `Function.prototype.toString` text, timing, memory use, and the stack depth at which recursion runs out.

---

## 2. The guarantee

For every call, exactly one of these happens:

**G1 — An input error.** `baseline(source, options)` and `baseline.eval(source, options)` throw one of the three input errors (§3), and the error names the part of the input responsible: a line and column, a flag, or an argument.

**G2 — Correct output.** `baseline(source, options)` returns code such that:
- the code is in the ES3 target grammar (`GRAMMAR.md` §10), and contains none of the JScript hazards listed there;
- the same input and options always give the same code, byte for byte, apart from the header's timing field;
- running the code under JScript behaves as `source` does under ESX semantics, except for the deviations in §6.

**G3 — Correct evaluation.** `baseline.eval(source, options)` behaves as `source` does under ESX semantics, except for the deviations in §6.

**G4 — Correct pass-through.** When a file passes the `"use es3"` check, running it natively under JScript behaves as it does under ESX semantics, except for the deviations in §6.

`baseline.InternalError` is not one of the outcomes: the proof's claim is that it is unreachable, and the tests try to reach it.

`PROOF.md` proves G2 in two steps, so the two engines check each other:
- **T1:** `baseline.eval` matches ESX semantics, shown rule by rule against spec sections.
- **T2:** compiled output under JScript matches `baseline.eval`, shown one lowering rule at a time.

---

## 3. Errors

| Error | Raised when | Raised by |
|---|---|---|
| `SyntaxError` | the input is not ESX, breaks an early-error rule, or has a misplaced, misspelled, unknown, or contradictory flag | lexer, parser |
| `TypeError` | `source` is not a string; an option is unknown or has the wrong type; a caller option contradicts a file flag; `baseline.eval` is given a file that says `"ban eval"` | orchestration |
| `baseline.UnsupportedError` | the input is valid ESX but asks for something the ES3 target cannot express (§5) | feature check, before lowering |
| `baseline.InternalError` | a compiler invariant failed — always a bug in baseline | any stage |

The first three are **input errors**: each carries `line`, `column`, and `source` (the offending text) where a position applies. No input error is ever raised after lowering starts.

Errors thrown **by the user's program** while it runs are not baseline errors. They are part of the program's observable behavior and must match ESX semantics like any other result.

---

## 4. Flags and options

Flags are directive strings at the top of a file (`GRAMMAR.md` §4). The same names can be passed by the caller as `{ use: [...], ban: [...] }`.

| Flag | Default | Meaning |
|---|---|---|
| `"use strict"` | off (classes and Modules are always strict) | strict mode, as the spec defines it. JScript ignores strict mode, so baseline implements its observable effects itself. |
| `"use module"` | chosen by `GRAMMAR.md` §3 | parse with the `Module` goal |
| `"use es3"` | off | the file claims to contain no ESX features. baseline checks the claim (§4.1); if it holds, `baseline()` returns the source unchanged and `baseline.eval` runs it natively. |
| `"ban eval"` | allowed | `baseline.eval` refuses the file with a `TypeError`; only `baseline()` may process it |
| `"use proposals"` / `"ban proposals"` | allowed | allow or forbid every feature tagged *proposal* in `GRAMMAR.md` §9 |
| `"ban TAG"` | allowed | forbid one feature tag from `GRAMMAR.md` §9 (e.g. `"ban generators"`) |
| `"ban headers"` | headers on | no `@baseline` header and no footer |
| `"use nan-nullish"` | off | `??`, `??=` and `?.` treat `NaN` like `null` and `undefined`. A non-spec dialect, so it is opt-in. |
| `"use global-scope"` | off | top-level declarations are also made properties of the global object. This restores Script semantics for hosts that evaluate code inside a function (as `polyfills.js` `debug()` does). |

- **Combining:** caller options and file flags combine as a union. If they contradict each other (one says `use`, the other `ban`), that is a `TypeError` naming both.
- **Old option names** (`treat_nan_as_undefined`, `allow_proposals`, `include_headers_and_footers`, `explicitly_assign_top_scope_to_global`, `automatically_dispose_using`) are a `TypeError` whose message gives the new form. `automatically_dispose_using` has no replacement: `using` always disposes at block exit, as specified.
- **Verification:** a flag may restrict what baseline does, or claim something about the file. baseline checks every claim. A flag can never make baseline skip a check that §2 depends on.

### 4.1 The `"use es3"` check
The file must parse under the ES3 target grammar, and must also:
- contain none of the JScript hazards in `GRAMMAR.md` §10 (named function expressions, functions declared in blocks, trailing commas, reserved-word property names, `\v`, comments starting with `@`);
- not reference a `catch` parameter's name anywhere else in the enclosing function;
- not contain `"use strict"` anywhere, because JScript would ignore it.

A full parse is required. A token scan cannot see ESX syntax built from ES3 tokens (`{a}`, `for (x of y)`, `var [a] = b`), and JScript's own parser accepts code it runs differently from the spec.

---

## 5. What raises `baseline.UnsupportedError`

These are valid ESX that the ES3 target cannot express faithfully. Each is found by the feature check before lowering. The list shrinks when a later phase finds a faithful lowering. It never grows silently: adding an entry is a change to this contract.

| Feature | Why |
|---|---|
| `with` statements | identifier lookup through `with` bypasses the property layer (§6 D1) |
| Direct `eval(…)` in compiled code | the evaluated string would need compiling against the caller's renamed bindings. Indirect eval and `new Function` are supported, through the runtime. |
| Regex lookbehind, the `d` flag, `\p{…}` property escapes, `v`-flag set operations, pattern modifiers | ES3 regular expressions have no equivalent. Phase 3 lowers any of these it can (property escapes, once the runtime carries Unicode tables). |
| Regex features without a lowering yet | the `u` flag's case-folding rules, and any pattern the regex lowering cannot translate exactly |

---

## 6. Deviations

The only ways in which compiled code, `baseline.eval`, or `"use es3"` files may behave differently from ESX semantics:

| ID | Deviation | Cause |
|---|---|---|
| D1 | Accessors (getters and setters) and Symbol-keyed properties work only through compiled code. Native code reading such a property sees the accessor marker object, or the Symbol's internal key string. | ES3 has no accessor properties. They are emulated by the property layer, which only compiled code goes through. |
| D2 | Non-enumerable properties (class methods, Symbol-keyed properties, runtime-installed built-ins) are hidden from compiled `for`-`in` and from the runtime's `Object.keys`, `JSON.stringify`, etc., but not from native `for`-`in`. | ES3 cannot mark a property non-enumerable. |
| D3 | `Object.defineProperty` with a getter or setter on a host object — any COM object, or the WSH global object — throws a `TypeError`. | Host objects are not `instanceof Object`, so the property layer must leave them alone (`com-guard.js`). |
| D4 | Getters or setters defined on `String.prototype`, `Number.prototype` or `Boolean.prototype` are not seen when reading through a primitive value. | Reads on primitives take the native path, which keeps the property layer cheap. ES2025 defines no such accessors itself. |
| D5 | Arithmetic and comparison operators applied to BigInt values throw a `TypeError`. BigInt literals, `BigInt()`, and BigInt methods work, and compiled `typeof` reports `'bigint'`. | Supporting the operators would mean rewriting every arithmetic operator in every file. |
| D6 | Native code's `typeof` reports Symbols and BigInts as `'object'`. | They are runtime objects. Compiled `typeof` reports them correctly. |
| D7 | `Function.prototype.toString` shows the generated code. | — |
| D8 | Built-ins the runtime does not yet replace keep JScript's behavior. The runtime's coverage list (Phase 4) names every replaced built-in. | Built-ins are replaced one spec section at a time. |
| D9 | In `"use es3"` files, `s[i]` on a string gives `undefined`. | `string-index` in `jscript-quirks.js`. It is native syntax, so no polyfill can repair it, and it cannot be detected statically. |
| D10 | `for`-`in` key order in native code is JScript's. | Compiled `for`-`in` goes through the runtime, which uses the spec's order. JScript's own order has not been measured yet. |
| D12 | Regular expressions run on JScript's engine: a capture group that did not take part in a match is `""` instead of `undefined`, and a group inside a repeated part keeps its capture from an earlier repetition. | `regex-unmatched-group` and `regex-quantified-group-reset` in `jscript-quirks.js`. To be closed by a spec-correct matcher in the runtime for the patterns where the native engine can differ (any capture group under `?`, `*`, `{0,…}`, an alternative, or a negative lookaround). |
| D13 | In strict code, a `this` that is the global object reads as `undefined`, even when passed explicitly (`f.call(globalThis)`); a primitive `this` arrives boxed. | JScript runs everything sloppy: a plain call passes the global object, and primitives are boxed. Baseline can only recognize the global object. |
| D14 | `Object.getPrototypeOf` answers from the object's `constructor.prototype`, and `Object.setPrototypeOf` is not provided. | ES3 has no access to [[Prototype]]. Objects made by `Object.create` and by classes carry the right `constructor`. |
| D15 | `Object.prototype.toString.call(null)` and `.call(undefined)` give `"[object Object]"`. | JScript passes the global object for both, so the repaired toString cannot tell them apart (`toString-null`). |
| D16 | When assigning one element of an array destructuring pattern throws, the iterator is not closed. | The pattern is lowered to one expression, and ES3 has no try/catch inside an expression. Normal completion and break/return in for-of still close it. |
| D17 | A subclass copies the superclass's static properties when the class is defined, so statics added to the superclass later are not inherited. | ES3 cannot make one function inherit from another. |
| D18 | Reading an imported binding before its module has initialized it gives `undefined` rather than a ReferenceError. | Exports are accessors defined at module start, without a TDZ check. |
| D11 | Converting a number to a string can give a different last digit than the spec's shortest form (`1.8210604786872863` where the spec says `…864`). The value always reads back identically. | JScript's own number-to-string conversion, measured by `tests/probes/numbers.js` (110 of 425 cases differ in text, none in value). Implicit conversions (`"" + n`) are native and cannot be replaced. |

These are **not** deviations, because the spec allows them: weak collections (`WeakMap`, `WeakSet`, `WeakRef`, `FinalizationRegistry`) never release their targets, since the spec never requires garbage collection.

---

## 7. Assumptions

`PROOF.md` relies on these. Breaking one voids the guarantee for the program that breaks it.

1. **Load order:** `baseline.js` loads before every other script in the process. Today `core.js` and `auto.js` load it last; their import lists change when the new baseline replaces the old one.
2. **Engine:** the JScript engine is the one measured here (version string `11.0.16384`). Re-run `tests/probes/` on any other engine before trusting the guarantee there.
3. **Untouched internals:** user code does not modify the `baseline` global, the property layer's markers, or the internal keys the runtime stores on objects. It also does not replace the ES3 built-ins baseline captures when it loads.
4. **Unedited output:** compiled output runs as baseline produced it.
5. **Resources:** the program does not run out of stack or memory. Both engines can do so at different depths.

---

## 8. Runtime and property layer

- **Spec'd globals** are installed unconditionally when `baseline.js` loads, replacing any earlier versions from `polyfills.js` or `symbol.js`:
  - `Symbol` and the well-known symbols
  - `Promise` and its job queue
  - the iterator protocol for arrays, strings, `arguments`, `Map` and `Set`
  - `Map`, `Set` and the weak collections
  - property-descriptor functions backed by the property layer
  - `Error` subclasses, including `AggregateError` and `SuppressedError`
  - `DisposableStack`, `globalThis`, and a `Function` constructor that compiles its body
  - repairs for the JScript built-in bugs measured by `jscript-quirks.js`
  - BigInt values, and timers (HTML spec)

  Everything else stays in `polyfills.js` until its own rewrite.
- **`baseline.*` helpers** cover what has no spec'd name: `getter`, `setter`, `generator`, `async`, and helpers for iteration, classes, private names and disposal.
- **The property layer** is always on. Compiled code reads and writes properties through an inline check that skips host objects and primitives. Computed reads on strings (`s[i]`) are the one exception: they go through `charAt`, because JScript's own `s[i]` gives `undefined` (`string-index`). Measured on a tight loop with `tests/probes/com-guard.js`, it costs about 2.4–3.4× per property read and 2.0–2.2× per method call. Real programs spend only part of their time on property access, so the cost to a whole program is lower; Phase 5 measures that on real modules.
- **JScript's global object is a host object:** it is not `instanceof Object` (`com-guard.js`). That is the reason for D3.

---

## 9. Evidence

- `PROOF.md` — the written argument for T1 and T2: one case per lowering rule, keyed by rule ID (`R-FEATURE-N`), each citing its spec section.
- `tests/probes/` — measurements of JScript itself, re-run whenever the engine or a claim here changes.
- `tests/fixtures/` — programs run three ways and compared:
  1. ESX under Node or QuickJS-ng, the independent reference;
  2. `baseline()` output under `cscript`;
  3. `baseline.eval` under `cscript`.
- Negative fixtures — one per early error and per `UnsupportedError` entry, each checking the error type and its position.
