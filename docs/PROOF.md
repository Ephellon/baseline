# baseline Proof

This is the argument that `baseline.js` meets `CONTRACT.md` §2. It is a structured proof by cases, written to be checked side by side with ECMA-262 (16th edition, ES2025, with Annex B) and the code. It is not machine-checked. Every case gives four things:
- **Spec:** the algorithm it implements, by section number.
- **Code:** the function that implements it.
- **Why they agree:** the invariant that makes them match.
- **Evidence:** the fixtures that exercise it.

Where the code knowingly differs from the spec, the case names the deviation (`CONTRACT.md` §6, D1–D42) instead of claiming agreement.

Two words have fixed meanings here:
- An argument marked **proved** follows from the code and the cited lemmas alone.
- One marked **tested** rests on the evidence in §9. That is the honest status of the front end and part of the runtime, which the two engines share.

---

## 1. What is proved, and how

### 1.1 The claim

`CONTRACT.md` §2: for every call, exactly one of these happens.
- **G1** An input error.
- **G2** Correct compiled output.
- **G3** Correct evaluation.
- **G4** Correct native pass-through of a `"use es3"` file.

`baseline.InternalError` is unreachable.

### 1.2 Notation

For a program `P` with flags `F`, write:

| Notation | Meaning |
|---|---|
| `⟦P⟧S` | `P`'s observable behavior under source semantics |
| `⟦P⟧E` | its behavior under `baseline.eval` |
| `⟦P⟧C` | the behavior of `baseline(P)` run under JScript |
| `≈Δ` | two behaviors are equal except where a deviation in the set `Δ` applies |

Observable behavior is the trace of events `CONTRACT.md` §1 lists:
- returned values;
- thrown error types and where they are thrown;
- calls to host objects and to user functions, with their arguments, in order;
- termination.

Let `ΔC`, `ΔE`, `ΔN` be the deviations marked C, E and N in `CONTRACT.md` §6.

### 1.3 The two theorems

- **T1.** `⟦P⟧E ≈ΔE ⟦P⟧S`: the interpreter implements source semantics. Proved in §5, construct by construct, against spec sections.
- **T2.** `⟦P⟧C ≈(ΔC ∪ ΔE) ⟦P⟧E`: compiled code behaves as the interpreter does. Proved in §6, one lowering rule at a time.

**G2 from T1 and T2.** By T2 then T1, `⟦P⟧C ≈(ΔC ∪ ΔE) ⟦P⟧S`. The E-only deviations are D21 and the interpreter half of D13. Neither can occur in a compiled run:
- D21 is about `baseline.eval`'s own native path.
- D13's compiled half is the wider one.

So the tolerance reduces to `ΔC`, which is G2's third clause.

G2's first two clauses (ES3 grammar, determinism) are proved about the printer in §6.4.

**G3 is T1.**

**G4** is §7.2.

### 1.4 Why two steps

The interpreter and the compiler are independent implementations of the same semantics.
- **Shared:** the front end (§3) and the runtime (§4).
- **Not shared:** how statements and expressions are evaluated, how scopes become storage, and how generators suspend. The interpreter uses an explicit frame stack; compiled code uses ES3 control flow and a regenerator-style state machine.

A defect in one shows up as a difference from the other. T2 is checked on every fixture, and most of the compiler's defects in §9.3 were found that way.

A defect in a **shared** part cannot show up that way. That is why §3 and §4 are argued on their own and tested against Node, the independent reference.

---

## 2. The shared object model

Both engines run in one JScript process and operate on the same heap.
- **Values** are ES3 values, plus two kinds of runtime object:
  - `SymbolValue`, whose `key` is a unique internal string;
  - `BigIntValue`, interned by its digit string so that `===` compares values (D5).
- **Internal keys** start with the character U+0001. The runtime's own keys (`\x01bl\x01…`), private names (`\x01priv\x01…`) and Symbol keys (`\x01sym\x01…`) cannot collide with a key a program writes as text. A program can only name such a key through a Symbol, or by spelling the control character, which `CONTRACT.md` §7 assumption 3 excludes.

**Invariant PL (the property layer).** For every object `o` made or changed through baseline, and every property key `k` (`toKey` turns a Symbol into its `key`):

| ESX property `o.[[GetOwnProperty]](k)` | Representation |
|---|---|
| absent | `!own(o, k)` |
| data property with value `v` | `own(o, k)`, `o[k] === v`, and `v` is not an `Accessor` |
| accessor `{ get, set }` | `o[k]` is an `Accessor` with those `get` / `set` |
| `[[Enumerable]]` false | `own(o, HIDDEN + k)`, the hidden-flag property |

PL is established by every operation that defines properties, and preserved by every operation that changes them:
- `defineData`, `defineAccessor`, `defineMethod`, `defineField`, `defineNamed`, `hide` and `install`;
- `putValue`, compiled writes (R-PROP-2), and `deleteProperty`. The interpreter's delete clears the hidden flag. Compiled code's native `delete` leaves it, which only matters for a property re-added after its deletion: D2.

Native code can break PL, which is D1 and D2.

`[[Writable]]`, `[[Configurable]]` and extensibility are not represented. No baseline operation makes them false, and built-ins that have them keep JScript's behavior (D8).

---

## 3. The front end (shared by both engines)

**F1 — Parsing.** `parse(source, options)` accepts exactly the `Script` or `Module` of `GRAMMAR.md`, ESX and the additions, that the flags allow, and builds the tree `GRAMMAR.md` §8 describes.
- **Code:** sections 3 (Lexer) and 4 (Parser).
- **Argument:** the parser is a transcription of the grammar. Each production is a method named after it.
  - The cover grammars are reparsed (`toAssignable`).
  - `[no LineTerminator here]` and ASI follow §12.10.
  - Goal detection restarts as a Module on a top-level `import` / `export` (`GRAMMAR.md` §3).
- **Status: tested.**
  - `parse-check`: its snippets agree with Node on accept and reject; those only baseline can judge carry the verdict they expect.
  - `pattern-check`: the regular expressions in `baseline.js`, the fixtures and its edge cases agree with Node.
  - `lex-check`: over `baseline.js` and the corpus, each token's text, the gaps between tokens and the positions are exact.
  - Every fixture parses, except those in `errors/`, which fail as they expect.
  - §9.1 gives the counts.

**F2 — Early errors.** Every *Static Semantics: Early Errors* rule of the edition, and those of the additions in `GRAMMAR.md` §5–§6, raises a `SyntaxError` through `inputError` with the offending token's line and column.
- **Code:** `Parser.prototype.fail` and `Analyzer.prototype.fail`.
- **Status:** tested, by `parse-check`'s rejecting snippets and the `errors/` fixtures.

**F3 — Scope analysis.** `analyze(program)` builds a scope tree in which:
1. Each declaration sits in the scope the spec's instantiation puts it in (`Analyzer.prototype.hoist`, `hoistStatement`):
   - `var` goes to the nearest function, static-block or program scope;
   - `let`, `const`, `class` and `using` go to the enclosing block;
   - a function declaration is var-like at the top of a function or Script (§10.2.11, §16.1.7), and lexical in a block or at the top of a Module (§14.2.3, §16.2.1.7.3.1);
   - a sloppy block function is also bound in its function's scope, unless a lexical name between them would clash (`resolvePending`, §B.3.2.1).
2. `Identifier.binding` is the binding §9.4.2 ResolveBinding would find, given environments shaped like the scope tree, or null for a global. For `arguments` the search ends at the nearest non-arrow function, whose own arguments object it is when that function declares no binding of the name (§10.2.11 step 22): null there too.
3. `scope.usesThis`, `usesArguments`, `usesNewTarget`, `usesSuper` and `hasDirectEval` are set on the nearest non-arrow function scope (`markThis`), as the spec resolves `this`, `arguments` and `new.target` from arrows (§10.2.1.2, §9.4.3).
4. A lexical binding that a closure captures inside a loop is marked `loopCaptured`.
5. Redeclarations are refused where §14.2.1, §15.2.1 and §16.2.1.1 refuse them.

**Status: tested**, by `parse-check` (which runs analysis) and every fixture.

**F4 — The feature check.** `checkSupported(body, source, compiling, nested)` raises `UnsupportedError` at the position of each construct `CONTRACT.md` §5 lists:
- for both engines: an unsupported regular expression;
- when compiling only: `with`, a direct eval, and top-level await.

It runs before lowering, and before evaluation. It visits every child field that `CHILDREN` names, which is every child the parser builds. So no listed construct survives it. **Proved** by inspection of the walk.

---

## 4. The runtime (shared by both engines)

Each lemma states what a runtime helper computes, in spec terms. Both engines call these helpers, so T2 assumes them and T1 relies on them. They are argued here once.

**R1 — [[Get]].** Under PL, `layerGet(o, k)` is `o.[[Get]](k, o)` (§10.1.8.1 OrdinaryGet).
- JScript's native `o[k]` walks the prototype chain to the nearest own property. A marker found there is the nearest property, so shadowing is the spec's.
- If the value found is an `Accessor`, `read(o)` calls the getter with the original receiver, as OrdinaryGet step 7 does.
- If it is the function native code converts a Symbol with (its internal key, D1), the value read is Symbol.prototype.toString (§20.4.3.3) instead, which is the property the spec's Symbol prototype holds (R-PROP-7).
- A primitive reads its prototype's properties natively, with `stringIndex` for string indices. A getter found there is called with the primitive as `this`, though JScript boxes it (D13).
- A host object is read natively and nothing else (D3).
- **Proved** for objects that satisfy PL.

**R2 — [[Set]].** `putValue(o, k, v, strict)` is PutValue (§6.2.5.6) and OrdinarySet (§10.1.9.1), given that no object baseline made has a non-writable property.
- The nearest property found natively is either an `Accessor`, whose `write` calls the setter (strict code without a setter throws, step 3.e), or a data property or nothing. In the second case the write creates or updates an own data property on the receiver, as OrdinarySetWithOwnDescriptor does when the receiver is the base.
- A primitive base has no own properties to create, so only an inherited setter can take the write; otherwise strict code throws (step 2.b).
- The interpreter's `putValue` does exactly this. Compiled writes (R-PROP-2) do it for objects, and write primitives natively. JScript ignores that write, which equals the spec's sloppy result; the strict TypeError is lost.
- **Proved**, under the writability premise (D8 covers the built-ins that break it).

**R3 — Calls.**
- `Interpreter.prototype.call(f, this, args)` is Call (§7.3.13).
  - An interpreted function is invoked directly. So is one reached through `Function.prototype.call` or `apply`, JScript's or the runtime's (whose arguments come from CreateListFromArrayLike), so `this` arrives unconverted.
  - A host object called as a function, as a COM object's default method is, is called natively (`hostCall`), as JScript and compiled code call it.
  - Any other function is applied natively.
- `hostInvoke(o, k, args)` is `o[k](...args)`. A COM method can only be called that way (`com-guard.js`).
- The runtime's `Function.prototype.apply` is §20.2.3.1: CreateListFromArrayLike, then JScript's own `apply` with an Array.
- `nativeConstruct(F, args)` is `new F(...args)`. A caller made once per argument count keeps `new` native, which a native constructor such as `Date` needs.

**R4 — Function objects.**
- `makeArity(n, impl)` makes a function whose `length` is `n` (§10.2.10 SetFunctionLength) and that forwards to `impl`.
- `runtime.named` is SetFunctionName (§10.2.9): `name` becomes `"#x"`, `"[description]"`, or `"get x"` / `"set x"`, non-enumerable. Where the compiler knows the name as a string (an identifier, a literal key, `"default"`), it calls `runtime.nameFunction`, which writes `name` the same way without the Symbol and private cases; for an arrow or a method, `runtime.nameArrow` or `nameMethod` also does `runtime.arrow`'s marking, so making a named function is one call. An anonymous function gets `""` where it is made (§15.2.5, §15.3.4): `runtime.arrow`, `generator`, `async` and `asyncGenerator` set it, and a plain function expression is wrapped in `nameFunction(…, "")`. `install` names each built-in by the key it is first installed under (§10.3.4).
- `NOT_CONSTRUCTOR` marks functions without [[Construct]]: arrows, methods, accessors and coroutines (§10.2.1, §15.5). `runtime.constructor` raises the TypeError that EvaluateNew step 7 requires.

**R5 — Enumeration.**
- `ownKeys(o)` is OrdinaryOwnPropertyKeys (§10.1.11.1) restricted to enumerable string keys: integer indices ascending, then the other strings in insertion order.
  - JScript's for-in yields keys in insertion order: `CONTRACT.md` D10 measures native order, and the runtime sorts indices itself.
  - Hidden and internal keys are excluded under PL.
- `forInKeys(o)` is EnumerateObjectProperties (§14.7.5.9) in the order it permits: the object's own keys, then inherited ones that are not shadowed, each name once. `hasKey` skips keys deleted during the loop, which §14.7.5.9 allows.

**R6 — Iteration.**
- `runtime.iterator(v)` is GetIterator(v, sync) (§7.4.4).
- `IteratorRecord.step` is IteratorStep plus IteratorValue (§7.4.9, §7.4.8). It sets `done` on exhaustion and on a throw, which is where §7.4.8 sets [[Done]].
- `close` is IteratorClose with a normal completion (§7.4.11): `return()`'s errors propagate and its result must be an object.
- `abort` is IteratorClose with a throw completion: `return()`'s outcome is discarded (step 5).
- Neither acts on a record that is done. That is the spec's "if iteratorRecord.[[Done]] is false" guard at each call site.
- `runtime.asyncIterator` is GetIterator(v, async), wrapping a sync iterator as CreateAsyncFromSyncIterator does (§27.1.6.1).

**R7 — Promises and jobs.**
- The `Promise` implementation follows §27.2 step by step: `createResolvingFunctions`, `performThen`, `newCapability`, `promiseResolve`, `combinator`.
- `enqueueJob` is HostEnqueuePromiseJob. `drain` runs jobs to exhaustion, then the earliest due timer, then repeats (HTML's event loop for `setTimeout`).
- A compiled program's footer calls `endProgram`, which drains only when no import and no `globalEval` is running the program. Only then is the execution context stack empty, as a job needs (§9.5); the code that started the import or the `globalEval` drains when it ends. **Tested:** `host-check.js` runs a footer natively, under `globalEval`, and in an import.
- **Tested:** `19-async` and `32-async-iteration` compare the job order with Node.

**R8 — Coroutine drivers.** A coroutine is any object with `resume(kind, value)` that reports `{ kind, value, raw }` or throws. Compiled bodies are `CompiledCoroutine`; interpreted ones are `MachineCoroutine`. The drivers depend only on that interface.
- **`generatorResume`** is GeneratorResume and GeneratorResumeAbrupt (§27.5.3.3–4):
  - a generator that is already running is a TypeError;
  - a completed one returns `{ value, done: true }`, or rethrows;
  - an unstarted one completes on `throw` / `return`;
  - otherwise it resumes the coroutine with the request.
  - A compiled `'delegate'` outcome runs §15.5.5 step 8 in the driver. A `raw` yield returns the inner result object as it is (§27.5.3.6 GeneratorYield with an iterator result).
- **`asyncRun`** is AsyncFunctionStart (§27.7.5.1) plus Await (§27.7.5.3). An `'await'` outcome is PromiseResolve then PerformPromiseThen, resuming with `next` or `throw`, so the job count is the spec's. A `'return'` resolves the capability, and a throw rejects it.
- **`asyncGeneratorRequest` / `asyncGeneratorDrain`** are AsyncGeneratorEnqueue and the queue loop (§27.6.3.4, §27.6.3.10):
  - one request runs at a time;
  - a yielded value is awaited before its request settles (Yield step 2 in an async generator);
  - a `raw` outcome is already awaited, or is a yield* value that §15.5.5 passes on unawaited;
  - a compiled `'delegate'` outcome is forwarded to the inner async iterator (`forward`).

**R9 — Classes.**
- `classSetup` is §15.7.14 steps 7–9 and 16:
  - the prototype inherits from the heritage's prototype, or from null, or from Object.prototype;
  - `constructor` is hidden;
  - `name` is set.
  - The static side copies the heritage's own statics instead of linking to them, which is D17.
- `initFields` is InitializeInstanceElements (§7.3.33): private-method brands first, then fields in order.
- `defineField` is DefineField (§7.3.32). A private field defined twice is a TypeError.
- `privGet`, `privSet` and `privHas` are PrivateGet, PrivateSet and PrivateElementFind (§7.3.30–31, §7.3.26, §13.10.1). The brand is an own hidden key, so `own` is PrivateElementFind.
- `superConstruct` constructs through the parent: a native parent initializes the instance; Error parents set `message` and `cause` directly; `Object`'s instance is `this` (§20.1.1.1 step 1); `Array` is refused (D35). While the parent runs, `runtime.newTarget` gives it the new.target the call passes on (SuperCall step 6), which a further `super()` passes on again.
- `derivedReturn` is [[Construct]] steps 10–12 for a derived class.

**R10 — Disposal.** One `DisposeCapability` serves compiled `using` (`disposalStack`), the interpreter (`addDisposable`, `disposeStep`) and `DisposableStack` / `AsyncDisposableStack`:
- `add` is AddDisposableResource and CreateDisposableResource (ES2027 draft §7.5.2), with GetDisposeMethod (ES2027 draft §7.5.3): under `async`, a sync `[Symbol.dispose]` is wrapped so its result is not awaited and its throw becomes a rejection; a `null` or `undefined` value is skipped under `sync` and kept under `async`.
- `next()` runs DisposeResources (ES2027 draft §7.5.4) up to its next Await and reports what to await; `fail` records a throw, each later error wrapping the earlier as `SuppressedError(error, earlier)`; `end()` throws the result. So the caller awaits exactly where the spec does: an `async` resource's result, and one `Await(undefined)` for a run of `null` resources unless an awaited result already gave the boundary (`needsAwait` / `hasAwaited`).
- Compiled `await using` drives it from the `finally` block (R-USING-2), the interpreter through its machine's `await`, `AsyncDisposableStack.prototype.disposeAsync` through `performThen`. All three start disposing synchronously at block exit.
- **Tested:** `await-using-order` compares the job interleaving of six cases with Node.

**R11 — Modules.** `runtime.importModule` evaluates each resolved path once and returns its namespace.
- A cycle sees the namespace as it is so far.
- Exports are accessors (`exportLive`, `reexport`, `exportAll`), so reads are live (§16.2.1.6.2).
- Compiled modules run through `runtime.globalEval`, in a function scope of their own, as a module's declarations should (§16.2.1.7.3.1).
- Each module is read and run under its own flags, in both engines: compiled, it is compiled with them alone, and interpreted, `Interpreter.prototype.importModule` parses it with the Module goal alone and merges the flags it carries, where it once passed on the importer's (`module-own-flags`). A module that bans eval, or claims ES3, goes the compiled way there too.
- The source comes from `baseline.loader`, which a host may replace. A file `baseline()` already compiled (`isPrecompiled`) runs natively under either engine, and its footer does nothing while it is imported (R7). **Tested:** `host-check.js` imports a precompiled module through a host loader, in both modes.

**R12 — Iterators.** `IteratorPrototype` is %Iterator.prototype% (§27.1.4); each built-in iterator kind has one prototype inheriting it, with a shared `next` over the instance's hidden step function.
- The lazy helpers (`map`, `filter`, `take`, `drop`, `flatMap`) return an `IteratorHelper` whose step function is the spec's closure (§27.1.4.2, .4, .6, .8, .11): states start / suspended / running / done as GeneratorState; `return()` closes the underlying iterator directly before the first `next()`, and at a yield closes flatMap's inner iterator before the outer one (IfAbruptCloseIterator); a callback's throw closes the iterator.
- Argument validation closes the receiver before throwing (the ES2025 steps 3–4 of each helper). `Iterator.from` is GetIteratorFlattenable plus OrdinaryHasInstance (§27.1.3.2.1).
- **Tested:** `iterator-helpers` against Node, including the closing order.

**R13 — Regular expressions.** `regexProgram(source, flags)` parses with the front end's PatternParser (F4) and decides `native`: flags within `gims`, no ES2018+ syntax but named groups, no capture group under an alternative, a quantifier with minimum 0, or a negative lookaround, no part that can match empty under a quantifier with passes beyond its minimum, or repeated a fixed two or more times while it holds `^`, `$`, `\b` or `\B` (`regex-anchored-repeat`) or a positive lookahead (`regex-lookahead-repeat`), and no backreference before its group closes. For such a pattern every capture group takes part in every successful match, so JScript's two capture quirks (`regex-unmatched-group`, `regex-quantified-group-reset`) cannot show, nor its taking of an empty pass (`regex-empty-pass`) or its failing of a forward backreference (`regex-forward-backref`). `regexForJScript` then gives JScript the pattern as written, unless it has a part JScript reads otherwise: the dot (`regex-dot`), `\s` or `\S` (`regex-space-class`), `[]` or `[^]` (`regex-empty-class`), a class range with a class escape at an end (`regex-class-escape-range`), an Annex B `\c` form (`regex-annex-c`) or a decimal escape that is not a backreference (`regex-decimal-escape`), the `i` flag (`regex-icase-dotted-i`), or a named group, which JScript lacks; it has no `s` flag either, which is left off. Then `printPattern` writes it out from the tree: those parts, `\w`, `\W` and every class as explicit ranges, the dot under `s` as any character, a named group as the numbered group it also is and `\k<name>` as that number, each character as itself or a `\u` escape, and under `i`, for an ASCII pattern, both cases of each letter in place of the flag (a non-ASCII one, or one with a backreference, stays on the matcher). `runtime.regexShown` keeps the source and flags it was made with, which `regexField`, `layerGet`, `flags`, `dotAll`, `toString`, `compile` and the RegExp constructor read, and, for a pattern with named groups, its program, from which `exec` builds each match's `groups`; `match` and `replace` then skip JScript's own, which give no groups and read no `$<name>`. JScript's `\w`, `\W`, `\b` and `\B` count U+0130 as a word character (`regex-word-dotted-i`), which no ES3 pattern can avoid for `\b`, so `misreadsDottedI` sends such a pattern to the matcher for a string holding U+0130. Any other pattern gets a matcher from `RegexCompiler`, which is §22.2.2 written as continuation-passing closures: Disjunction, Alternative (reversed for a backward match), RepeatMatcher (captures cleared per iteration, the empty check past the minimum; a single-character atom without groups repeats in a loop, the same search), CharacterSetMatcher with Canonicalize (toUppercase, or simple case folding under `u` or `v`, both read from tables generated from Node's Unicode data, not from JScript's case mapping, which lacks many letters and pairs a few otherwise (`regex-icase-final-sigma`); a wide range or a class escape is tried through each member of the character's class, `caseMembers`), property escapes (UnicodeMatchProperty / UnicodeMatchPropertyValue over tables generated from Node's Unicode data, every name checked against Node), BackreferenceMatcher (one of a name's groups at most has taken part; under `u` or `v` it canonicalizes whole code points), lookarounds, modifiers (UpdateModifiers) and v-flag class set operations. `engineExec` is RegExpBuiltinExec (§22.2.7.2) with `groups` and `indices`.
- RegExp.prototype's Symbol methods (§22.2.6.8–14) go through RegExpExec, and the String methods dispatch to them. A native RegExp with the built-in `exec` takes JScript's matcher, whose results are the spec's for native patterns, with `GetSubstitution` still expanding templates. `exec` keeps `lastIndex` itself: read with ToLength, used only under `g`, left at the match's end, and untouched without `g` (`regex-lastIndex-negative`, `regex-lastIndex-nonglobal`, `regex-empty-lastIndex`).
- **Tested:** `regex-engine`, `regex-native` and `set-methods`-style fixtures against Node in both engines, and `regex-check`, which runs random patterns over the forms above on random strings through baseline's RegExp and compares every match, capture, `lastIndex`, `source` and `flags` with Node's, and `case-check`, which tries every code point with a case against its class, its upper and lower case and its neighbors, as a literal, a class, a wide range and a backreference, with and without `u`; D12 lists what remains.

**R14 — Function.** `dynamicSource` is CreateDynamicFunction steps 6–24 (§20.2.1.1.1): ToString of each argument in order, the parameters joined by commas, the body between line feeds, one parse as a Script function expression. Steps 17–21 (each part valid alone) hold because the body's `{` must be the one placed after the parameters and the function must end at the `}` placed after the body: a comment, string or template that crossed the boundary, or a part that closed the function early, moves one of them. The compiled function closes over the global scope (step 26); the interpreter runs the same text as indirect eval code, whose function expression closes over the global environment.

**R15 — Weak references and stacks.** `WeakRef` and `FinalizationRegistry` never see a target collected, which §9.9.3 allows: `deref()` returns the target, cleanup never runs, `unregister` removes the cells whose token matches (§26.1, §26.2). CanBeHeldWeakly (§9.13) rejects symbols Symbol.for registered. `DisposableStack` / `AsyncDisposableStack` keep a DisposeCapability (R10) and follow ES2027 draft §27.3–4: once disposed, every method but dispose throws a ReferenceError; `move` hands the capability over.

**R16 — Decorations (proposal).** `Decoration` holds one decorated class's evaluation (`GRAMMAR.md` §6.6): `element` records each decorated element; `apply` decorates them in the groups and order §6.6 gives, each element's decorators last to first with a fresh context, checking every result, then applies the class decorators and sets `Symbol.metadata`; `initializer` / `after` wrap a field's initializer and run its added initializers after `defineField`; `start` runs non-static method initializers in `initFields`; `finish` runs the class initializers and gives the final class. The interpreter's `classStep` uses the same Decoration, evaluating the class decorators before the heritage and each element's before its key. Its source is the proposal's README (`GRAMMAR.md` §6.6), since the tc39.es draft is out of date; the lemma is stated against it and checked against a hand-written desugaring.

**R17 — Normalization.** `normalize` follows UAX #15 (Unicode §3.11): each code point's full canonical or compatibility decomposition (Hangul syllables arithmetically, §3.12), the Canonical Ordering Algorithm (a stable insertion sort of each run of non-starters by class), and, for NFC and NFKC, the Canonical Composition Algorithm, where a character joins the last starter when nothing between blocks it and the two form a primary composite. The tables come from Node's own normalization at the pinned Unicode version: a class is stored as its rank, the order NFD's swaps of adjacent marks show, which orders and compares as the class does; a canonical entry says whether its code point is a primary composite and, if so, the pair it composes from (`unicode-tables.js` checks that the pair composes back). The evidence is exhaustive for single code points: `normalize-check.js` compares every code point in all four forms with Node, then 200 000 random sequences of the code points that decompose, compose or combine.

**R19 — Proxies.** A proxy is a shell holding a record of its target and handler. Its internal methods (`proxyGet` … `proxyConstruct`) follow §10.5.1-13 step by step: the trap is read with GetMethod (a revoked proxy throws), called with the target, and its result checked against the target's descriptor and extensibility as each invariant requires (`targetDescriptor`, `isCompatibleDescriptor`); with no trap, the same operation is done on the target. `Reflect`, Object's functions, `hasProperty`, `ownKeys`, `forInKeys`, `copyData`, `layerGet`, `putValue`, `deleteProperty`, `isArrayValue` and `instanceof` dispatch to them, so the interpreter, the runtime's built-ins and R-PROP-6's compiled checks share one implementation. A write with no set trap reaches the receiver proxy's getOwnPropertyDescriptor and defineProperty traps (OrdinarySetWithOwnDescriptor, §10.1.9.2). Freezing or testing a proxy whose handler has none of the traps SetIntegrityLevel or TestIntegrityLevel calls acts on the target, where the runtime records the level (D27). Evidence: `proxy`, which logs each trap call and compares the order with Node's.

**R18 — Binary data.** A buffer's bytes are a hidden record; each typed array has a record of its buffer, element type, byte offset and length (or none, tracking the buffer).
- **Invariant.** A typed array's own index properties are exactly 0 … *n* − 1, where *n* is TypedArrayLength (§10.4.5.13, 0 when out of bounds), each holding the shared marker for its index. Making the array sets them, and every change to the buffer's length (`resize`, `grow`, `transfer`, detaching) resets them on every typed array over it.
- **Elements.** Given the invariant, the property layer's check turns a read of a valid index into the marker's `read`, which is TypedArrayGetElement (§10.4.5.17), and a write into TypedArraySetElement (§10.4.5.18): the value converts first, and is stored only if the index is still valid. A key with no marker is an ordinary property (D30).
- **Bytes.** NumericToRawBytes and RawBytesToNumeric (§25.1.3.17, .14) are computed exactly: integers modulo 2^*bits*, ToUint8Clamp's ties to even, IEEE 754 binary16 / 32 / 64 through exact scaling by powers of two, BigInts modulo 2^64. The methods follow §23.2.3, §25.1–25.4 and the base64 proposal, step by step, re-checking bounds where user code may have run.
- **Evidence.** `binary-check.js` compares the conversions with Node's in both byte orders and both store layouts: every binary16 pattern, 100 000 random binary32 and binary64 patterns and values, 64-bit BigInt patterns, and the integer types at their edges (1 862 824 checks). The fixtures `array-buffer`, `typed-arrays`, `data-view`, `atomics` and `base64-hex` cover the methods in both engines.

**R20 — Errors.** `errorFunction` makes Error and the six NativeErrors (§20.5.1.1, §20.5.6.1.1). Each makes JScript's own error object, removes the empty message JScript gives it, and runs `initError`: the message when it is not undefined (step 3), and the cause when the options have one (InstallErrorCause, §20.5.8.1), both non-enumerable. JScript's own `number` and `description` are hidden too, so no spec'd enumeration sees them (D2). Its `prototype` is JScript's, so an error the engine throws and one a program makes share the prototype, and `instanceof` agrees for both; `constructor` is the new function, and the recorded prototypes give §20.5.6.2–3's chain to `Object.getPrototypeOf`. A subclass's `super(message, options)` runs `initError` on the instance (`runtime.superConstruct`). Evidence: `error-cause`.

---

## 5. T1 — `baseline.eval` implements source semantics

Section 8 of `baseline.js`. The interpreter evaluates the analyzed tree directly. It shares the front end and runtime, and nothing of the lowering.

### 5.1 The machine

A `Machine` runs one activation: a Script, Module, function body, field initializer or static block. A frame is `{ node, env, state, step, handler }`, and its step function is `frame.step` or `INTERPRETER_STEPS[node.type]`.

**M1 — Frames are evaluations in progress.** Each frame is one invocation of the spec's Evaluation (or BindingInitialization, ForBodyEvaluation, …) of its node.
- `state` records the step reached.
- A sub-evaluation is a pushed child frame. Its result comes back in `machine.value` for an expression, or in `machine.completion` for a statement, when the child pops.
- Every step function either pushes children and returns, finishes its frame (`yieldValue` / `complete`), throws, or suspends.
- **Proved** by inspection: each step's states are listed in its comment, and every branch ends in one of the four.

**M2 — Inline evaluation.** `evaluate(machine, node, env)` computes names, literals, `this` and the topic at once, returning true instead of pushing.
- Those nodes' steps compute the same value from the same environment, and cannot suspend.
- An exception thrown inline propagates from the parent step, which is the frame the spec would be evaluating.
- **Proved.**

**M3 — Abrupt completions.** In the spec, break, continue and return travel up through `?` / ReturnIfAbrupt. Only the algorithms that inspect completion records intercept them:
- LabelledEvaluation, LoopContinues, CaseBlockEvaluation and the TryStatement.

In the machine:
- **Statement completions.** Every statement step passes a non-normal child completion on unchanged (`runList`, `if`, `with`, `labeled`), except the steps for exactly those algorithms. Throws never travel as completions.
- **Throws.** A throw, whether a host exception or a coroutine resumed with `throw()`, and a coroutine's `return()`, become `machine.pending`. `Machine.prototype.run` then pops frames until one has a `handler`.
- **Handlers exist exactly where the spec inspects an abrupt completion:**
  - try (`tryAbrupt`), §14.15.3;
  - for-of and for-await (`forOfAbrupt`, `forAwaitAbrupt`): IteratorClose and AsyncIteratorClose in ForIn/OfBodyEvaluation, §14.7.5.7;
  - array patterns (`arrayPatternAbrupt`): IteratorBindingInitialization's close, §8.6.2;
  - scopes with `using` resources (`disposalHandler`): DisposeResources;
  - yield* and async-generator yields (`delegateResumed`, `asyncYieldResumed`): §15.5.5, §27.6.3.8.
- **No other frame has one.** So the code that runs during unwinding is exactly what the spec runs, innermost first.
- **Proved.**

**M4 — Suspension.** A step that returns a suspension makes `run` return with the stack intact. `resume(kind, value)` continues the same frame:
- `next` delivers the value;
- `throw` and `return` become pending at the suspension point.

The stack and the environments are the suspended execution context, so this is GeneratorYield / Await resumption (§27.5.3.7, §27.7.5.3). **Proved.**

**M5 — No re-entry.** A machine is never resumed while it runs.
- Generators: `generatorResume` refuses it.
- Async functions and generators: they resume only from promise jobs, which run after the current job ends.
- Calls between functions run on separate machines on the host stack.

**M6 — Unwinding a coroutine.** `MachineCoroutine.resume` turns `run`'s result into the driver's outcome:
- a throw completion rethrows;
- any other completion is `return`, with `raw` meaning the value was already awaited (§14.10.1 step 3);
- a suspension is reported as it is.

### 5.2 Environments

**E1 — Shape.** When a node runs, every analyzer scope that has bindings gets an `Env`, whose parent is the environment of the enclosing scope:
- the function environment (`functionEnv`);
- block, switch, catch and class environments;
- loop-head and per-iteration environments;
- a named function expression's own-name environment.

A scope without bindings gets none. That is safe: ResolveBinding skips environments that do not have the name, and so does `Env.prototype.find`.

**E2 — Resolution.** `Env.prototype.find` is ResolveBinding (§9.4.2) and `lookup` / `assign` / `initialize` are GetBindingValue / SetMutableBinding / InitializeBinding (§9.1.1.1) over that chain:
- `UNINIT` is the uninitialized state: reading or writing it throws ReferenceError (§9.1.1.1.6, §9.1.1.1.5).
- `consts` holds immutable bindings: TypeError on write, or only in strict code for a named function expression's own name (§15.2.5).
- An object environment (`env.object`) is `with` (§9.1.1.2).
- An unresolved name falls through to the global object (§9.1.1.4, §6.2.5.5–6): an unresolvable read throws ReferenceError; a sloppy write creates a global; a strict write throws ReferenceError.
- `ImportBinding` is an indirect import binding (§9.1.1.5.5).

**Proved.**

**E3 — Global declarations.** A Script's environment sits under the realm's declarative environment (`realmEnv`, §9.1.1.4), which every Script `baseline.eval` runs shares.

`instantiateProgram` is GlobalDeclarationInstantiation (§16.1.7):
- **Refusals:** a SyntaxError when a lexical name is already var-declared or lexically declared in the realm, or is a restricted global, or when a var name is already lexically declared.
- **Lexical names** enter the realm's declarative part, in their TDZ.
- **Vars** become global object properties, recorded in `varNames`.
- **Function declarations** become global properties too.

A Module has its own environment, with `this` undefined (§16.2.1.7.3.1, §9.1.1.5.4).

**E4 — Function environments.** `functionEnv` is PrepareForOrdinaryCall plus OrdinaryCallBindThis (§10.2.1.1–2):
- Arrows bind no `this`.
- A derived constructor's `this` starts uninitialized.
- Strict code gets `this` as passed.
- Sloppy code gets the global object for null or undefined, and a wrapper object for a primitive.

`thisEnvOf` is GetThisEnvironment (§9.4.3).

**E5 — FunctionDeclarationInstantiation (§10.2.11).** `declareParameters`, `functionBody` states 1–2, and `instantiateScope`.
- **Parameters.**
  - With a simple list, parameters are bound at once.
  - Otherwise they are declared uninitialized and bound left to right, so a default reading a later parameter throws (step 26).
- **Arguments object.** One is made unless a parameter is named `arguments`, or (with a simple list) a function or lexical declaration is (steps 15–18).
  - It is mapped in sloppy code with a simple list (§10.4.4.7): writes keep it and the parameter in step through `env.mapped` and `putValue`.
  - Otherwise it is unmapped, with a throwing `callee` (§10.4.4.6).
- **Declarations.**
  - Vars start undefined, keeping a parameter's value of the same name.
  - Lexical names enter their TDZ.
  - Function declarations are created last, so they win.

The spec keeps parameters and body vars in two environments when parameters have expressions (§10.2.11 step 28), and so does the interpreter: for a parameter list that is not simple, `functionBody` gives the body a new var environment inside the parameters' one, and declares there each body var that repeats a parameter's name with that parameter's value. Compiled code keeps one environment and gets the same resolution by order: for such a list the analyzer walks the parameters before it hoists the body's declarations, so their references resolve outward, and a body binding whose name they used is renamed (`paramShadow`, R-BLOCK-1's `blockName`). A body function that repeats a parameter's name, and a body var that repeats the name of a parameter they refer to, is a second binding, renamed the same way, and a var starts as the parameter's copy (R-FN-4).

**E6 — Per-iteration copies.** `copyIteration` is CreatePerIterationEnvironment (§14.7.4.4). It copies the head's `let` bindings into a new environment whose parent is the loop's outer one:
- once before the first test;
- once after each body, before the update.

For-in and for-of make each iteration's environment in `iterationStep`, which is §14.7.5.7 step 6. **Proved.**

### 5.3 Completion values

`runList` is StatementList evaluation with UpdateEmpty (§6.2.4.4, §14.2.2):
- it keeps the last non-empty value;
- an abrupt completion with an empty value takes it.

Further implementations:
- loops are ForBodyEvaluation's `V` (§14.7.4.3);
- `if` is §14.6.2;
- try is §14.15.3, UpdateEmpty(C, undefined) or the finally block's;
- switch is CaseBlockEvaluation (§14.12.2);
- labels are LabelledEvaluation (§14.13.4);
- `ExpressionStatement` gives its value.

So `baseline.eval` returns a Script's completion value, as indirect eval would. **Proved.**

### 5.4 Statements

| Construct | Spec | Step | Notes |
|---|---|---|---|
| Block | §14.2.2, §14.2.3 | `BlockStatement` | an environment only when it declares something (E1); `finishScope` disposes |
| `var` / `let` / `const` / `using` | §14.3.1–2; ERM AddDisposableResource | `VariableDeclaration` | `let x;` initializes to undefined; `using` adds the resource before binding, so a bad value leaves the name in its TDZ |
| `if` | §14.6.2 | `IfStatement` | |
| `while`, `do`-`while` | §14.7.2–3 | `WhileStatement`, `DoWhileStatement` | LoopContinues and the loop's value |
| `for` | §14.7.4.2–3 | `ForStatement` | E6; a `using` head is disposed when the loop ends |
| `for`-`in` | §14.7.5.6–7, §14.7.5.9 | `forInOfStep` | the head expression runs with the head's names in their TDZ (step 2); null or undefined ends the loop at once |
| `for`-`of`, `for await` | §14.7.5.6–7 | `forInOfStep`, `iterationStep` | `next()` throwing does not close the iterator (R6 `done`); break, return and outer continue close it normally; a body throw closes it abruptly; for-await awaits each result and `return()` |
| `switch` | §14.12.2–4 | `SwitchStatement` | the cases before `default`, then those after, tested strictly in order; then fall-through from the match or from `default` |
| `try` | §14.15.3 | `TryStatement`, `tryAbrupt`, `tryFinally` | M3; the catch parameter gets its own environment, in its TDZ while it binds (§14.15.2) |
| labeled | §14.13.4 | `LabeledStatement` | the label set reaches the labeled loop for `continue L` |
| `break` / `continue` / `return` / `throw` | §14.8–11, §14.14 | | `return` in an async generator awaits (§14.10.1 step 3) |
| `with` | §14.11.2 | `WithStatement` | object environment (E2); a name found there calls with that `this` (§13.3.6.2 EvaluateCall step 1.b) |
| function declaration | §15.2.6, §B.3.2.1 | `FunctionDeclaration` | created at scope entry; Annex B copies the block binding to the var binding when the declaration is reached |
| class declaration | §15.7.16 | `ClassDeclaration` | |
| `import` / `export` | §16.2.1.7.3.1, §16.2.3.7 | `instantiateModule` and the export steps | imports are bound and their modules evaluated before the body; exports are live accessors defined first |

### 5.5 Expressions

| Construct | Spec | Notes |
|---|---|---|
| names, `this` | §13.1.3, §13.2.1 | E2, E4; `this` before `super()` throws |
| literals | §13.2.3; §13.2.7.3 | a regex is a new object each evaluation |
| templates | §13.2.8.6; §13.2.8.4 | substitutions through ToString (`runtime.toString`); tagged: the site's template object is made once (`templateObject`), then the tag is called with its `this` |
| array literal | §13.2.4.1 | holes advance the length; a spread appends its iterator's values |
| object literal | §13.2.5.4–5 | properties in order; computed keys through ToPropertyKey before the value; methods get the object as their home; `__proto__: v` sets the prototype (§13.2.5.5); anonymous values are named by their keys (NamedEvaluation) |
| function, arrow, class expressions | §15.2.5, §15.3.4, §15.7.16 | a named function expression's own name is immutable, sloppy-silent; NamedEvaluation (`evaluateNamed`) names anonymous ones |
| member access | §13.3.2.1, §6.2.5.5 | `memberReference`: object then key, ToPropertyKey when the value is read or written (§6.2.5.5 step 3); `super.x` checks `this` first (§13.3.7.1) and reads from the home's parent with `this` as the receiver (§10.2.7 [[HomeObject]]) |
| optional chains | §13.3.9 | the first `?.` with a null or undefined base makes the whole chain undefined (`CHAIN_BROKEN` passes through inner links); a parenthesized chain ends one; calls keep the object they read from |
| calls | §13.3.6.1–2 | `calleeReference`: a member's method is read before the arguments; `argumentList` spreads iterables; a direct eval is §19.2.1.1 |
| `new` | §13.3.5.1.1 | callee, then arguments, then the constructor check |
| `super(…)` | §13.3.7.1 | arguments, then Construct with this function's new.target, then BindThisValue (a second call throws after constructing), then the class's fields |
| unary operators | §13.5 | `typeof` of an unresolvable name is `"undefined"`; `delete` per §13.5.1.2 (strict TypeError for what cannot be deleted; `delete super.x` is a ReferenceError) |
| `++` / `--` | §13.4.2.1 | ToNumeric of the old value, then the write |
| binary operators | §13.6–13.12 | JScript's operators; `**` through the captured Math.pow; `in` with ToPropertyKey; `instanceof` honors `Symbol.hasInstance` (§13.10.2) |
| `&&` `\|\|` `??` | §13.13.1 | short-circuit; `"use nanish"` counts NaN |
| conditional, comma | §13.14, §13.16 | |
| assignment | §13.15.2 | reference first; compound operators read once; logical ones stop early and name an anonymous right side; `f() = v` calls `f`, then throws ReferenceError (`GRAMMAR.md` §8) |
| destructuring | §13.15.5, §8.6.2–3 | §5.7 below |
| pipe `\|>` | `GRAMMAR.md` §6.1 | head once into the topic, then the body (`topicOf` finds the pipe frame whose body runs) |
| `.=` | `GRAMMAR.md` §6.3 | the chain starts from the target's value (`dotBaseOf`) |
| raw string literals | `GRAMMAR.md` §5.6 | a `StringLiteral`, read raw by the lexer |
| `catch` | `GRAMMAR.md` §6.7 | the left side; on a throw from it, the fallback (`catchAbrupt`); any other completion goes on |
| `~=` and `~:` before BigInt arithmetic | `GRAMMAR.md` §6.8 | as `=` and `:`; the operators and tests the parser marks `bigint` call the runtime's (R-BIGINT-2) |
| `yield`, `yield*` | §15.5.5 | §5.9 below |
| `await` | §27.7.5.3 | suspends; the driver resumes (R8) |
| `new.target`, `import.meta` | §13.3.12 | the function's new.target; the module's meta object, made once |
| `import()` | §13.3.10.1 | a promise; failures reject it |

### 5.6 Functions and calls

**`makeFunction`** is OrdinaryFunctionCreate plus MakeConstructor or MakeMethod (§10.2.3, §10.2.5, §10.2.7) and SetFunctionName (§10.2.9):
- The function is a real JScript function made by `makeArity`, so native code can call it. Its `FunctionCode` is hidden on it.
- Generators get a `prototype` inheriting from %GeneratorPrototype% (§15.5.3).

**`invoke`** is [[Call]] and [[Construct]] (§10.2.1–2):
- Class constructors refuse a call without new.target.
- A base class's fields are added before the body (§10.2.2 step 6).
- A generator runs FunctionDeclarationInstantiation, then returns its generator object made from `fn.prototype` (§27.5.3.1, EvaluateGeneratorBody).
- An async function returns `asyncRun`'s promise, so errors in its parameters reject it (§27.7.5.1).
- For a construct call, the result is the returned object, or else `this`. A derived constructor uses `derivedReturn`.

**`callFromHost`** handles calls from native code. `this` arrives as JScript passes it: the global object for none, which strict code reads as undefined (D13). A `new` is recognized by a fresh instance of the function (D20).

### 5.7 Patterns

`bindPattern`, `objectPatternStep`, `arrayPatternStep` and `elementStep` implement BindingInitialization (§8.6.2) and DestructuringAssignmentEvaluation (§13.15.5):
- **Object patterns.** The source must not be null or undefined (RequireObjectCoercible). Each key is evaluated, then its target; a rest element copies the keys not named (CopyDataProperties).
- **Array patterns.** One IteratorStep per element; elisions step too. A rest element collects what remains. At the end the iterator is closed if it is not done; an abrupt completion closes it as M3 says.
- **Element order.** An assignment target that is a member is evaluated before its value is fetched, then the default applies to undefined, then the put happens (§13.15.5.5 step 1, §13.15.5.6). A default for a plain name is NamedEvaluation.

### 5.8 Classes

`classStep` is ClassDefinitionEvaluation (§15.7.14):
1. **The class scope and heritage.** The class scope holds the inner name in its TDZ and a fresh PrivateName for each private name (steps 1–6; `classEnv`). The heritage is evaluated there.
2. **The constructor** (`classConstructor`). The heritage must be a constructor or null (step 8). The constructor is the explicit one or the default (step 14; `defaultConstructor` passes its arguments on, as the spec's default derived constructor does). Then `classSetup` (R9).
3. **The elements, in order** (`classElement`). Computed keys are evaluated. Methods and accessors are defined non-enumerable. Private methods are recorded on their names. Fields are collected with their initializers (§15.7.10).
4. **Last:** the inner name is initialized, then static fields and static blocks run in order (steps 27–31; `staticBlock` runs with the class as `this`).

Methods' home objects record the parent that `super` reads from (`superParent`). ES3 cannot change a prototype, so the parent recorded at creation is the one [[GetPrototypeOf]] would give. The exception is a subclass's static side, D17.

### 5.9 Generators, async functions, async generators

- **`yield v`** suspends with `v`.
  - In an async generator the driver awaits `v` first (R8). A `return()` resumption awaits its value before returning (AsyncGeneratorUnwrapYieldResumption, §27.6.3.7; `asyncYieldResumed`).
- **`yield*`** (`delegateStep`) is §15.5.5 steps 4–8:
  - Each received completion goes to the inner iterator's `next`, `throw` or `return`.
  - The inner result is passed on `raw`; an async generator passes its value on unawaited.
  - A missing `throw` closes the iterator, then throws a TypeError. A missing `return` returns, after an await in an async generator.
  - An async generator awaits `return()`'s final value, and unwraps a return resumption first (states 13–15).
- **`await`** suspends; the driver resumes with the value or the reason (R8).
- **Top-level await** in the entry module makes `baseline.eval` return the module's promise (`asyncRun` with the first outcome). An imported module that awaits is refused before it runs (`CONTRACT.md` §5).

### 5.10 Eval

- **Direct eval** (`directEval`, PerformEval with direct true, §19.2.1.1): the code runs in a new declarative environment under the caller's.
  - Its vars and functions go to the caller's var environment, or stay in its own if it is strict (EvalDeclarationInstantiation, §19.2.1.3).
- **Indirect eval** (`indirectEval`) does the same in the global environment, with `this` the global object.
- Both parse with the caller's strictness and run `checkSupported`.
- **The var / lexical clash** (§19.2.1.3 step 3): before declaring, `evalVarClash` walks from the eval's environment to its var environment. A lexical binding of a var's name in a declarative environment on the way (not a `with` object, not a catch parameter's, §B.3.4), a lexical name the function's own environment marks, or a global lexical binding when the vars go to the global object, is a SyntaxError before any of the code runs. A name only Annex B functions declare is left unhoisted instead (§B.3.2.3).
- **`Function(…)`** reached from interpreted code (directly, or through `call` / `apply`) makes an interpreted function (R14).
- **Throw expressions** (proposal): the `ThrowExpression` step evaluates its operand and throws its value, which the machine turns into a throw completion.

### 5.11 Where `baseline.eval` deviates

The ΔE deviations:
- D1–D3, D5, D7, D8, D11, D12, D14, D15, D17, D26, D27, D29, D30, D33–D35: shared runtime representations;
- D36, D37, D39 and D40: JScript's own Date, case-conversion, Array and number methods and conversions;
- D13 and D20: native callers;
- D28, D32 and D42: host values and JScript's own function objects;
- D21: the `"use es3"` path.

Everything else in §5 is the spec's algorithm.

---

## 6. T2 — compiled code behaves as `baseline.eval` does

Section 6 of `baseline.js` lowers the analyzed tree to an ES3 tree. The state-machine pass turns generators and async functions into step functions. Section 7 prints the result.

For each rule, the argument is that running the output under JScript produces the same trace as the interpreter's steps for the same construct. Each case cites:
- ES3's evaluation order (ECMA-262 3rd edition §11–12), which JScript follows except for the quirks measured in `jscript-quirks.js`;
- the runtime lemmas of §4;
- the invariants L1–L7.

### 6.1 Invariants of the lowering

- **L1 — Temps.** `temp()` returns a new name each time (`release` is a no-op). So a temp is assigned exactly once on every path that reads it, before the read. A temp's value is the value of the expression it captured. **Proved.**
- **L2 — Names.** `prepareScope` / `blockName` give every binding an output name: its own, or a fresh one when another binding of that name is declared in, or referenced from, the same function (R-BLOCK-1). Fresh names come from the name service, whose prefix (`bl$`) begins no identifier in the file. So output names are unique among bindings visible together, and an identifier's output name denotes exactly its analyzer binding (F3.2). **Proved.**
- **L3 — Order.** Every lowering keeps the evaluation order of the source:
  - operands stay in left-to-right position;
  - side effects that must happen first are sequenced first;
  - `&&`, `||`, `?:` and sequences keep their short circuits;
  - a value needed later is held in a temp (L1).

  The rule cases below check this one by one.
- **L4 — The property layer in output.** Every member read, write and call in compiled code goes through the templates of R-PROP-1 (with R-PROP-5's miss path for `this[key]`), R-PROP-2 and R-PROP-3, which compute `layerGet`, `putValue` and the method call of R3, except for the documented native paths (primitives D4, host objects D3).
- **L5 — Hazards.** The printer refuses every hazard in `GRAMMAR.md` §10 with an `InternalError` (§8): named function expressions, generators, non-ES3 names and properties, and trailing holes. The lowering never produces one:
  - R-FN-3 and R-BLOCK-3 remove named function expressions and block functions;
  - R-TRY-1 renames catch parameters;
  - R-ARRAY-1 removes trailing holes;
  - quoting removes reserved-word properties;
  - comments starting with `@` are defused.
- **L6 — Statement placement.** The printer puts each statement on its source line where it can (`Printer`). Placement changes only layout, never evaluation. Minified output's helper aliases change only how a helper is reached (`Lowerer.prototype.helperAliases`): each alias is read from the runtime once, in the prelude, before any of the program runs, and the helpers in `HELPER_ALIASES` are never replaced and ignore their own `this`. So `$a(o, k)` calls the same function with the same arguments as `$.proxyRead(o, k)`.
- **L7 — Strictness.** JScript runs everything sloppy. So each observable effect of strict mode is implemented explicitly:
  - `this` (R-STRICT-1);
  - `arguments` (R-STRICT-2);
  - writes to undeclared names (`setGlobal`);
  - writes through setter-less accessors (`write(…, strict)`);
  - const writes.

  Early errors come from the parser.

### 6.2 Rules

Each rule is given as: the form, what it is lowered to, and why the output matches the interpreter.

**R-NAME-1 — reading a name** (`reference`).
- **Lowered to:** the binding's output name (L2), with three refinements:
  - a per-iteration binding reads its environment object's property (R-LOOP-1);
  - a read that can precede initialization is checked against `UNINIT` (R-TDZ-1);
  - an imported name reads its namespace's export through `bl$.get` (R11).
- **Matches** E2's lookup: the same binding, the same TDZ error, the same live import.

**R-NAME-2 — writing a name** (`storeName`).
- **Lowered to:** for a const, an inner class name, a `using` name or an import, the value is evaluated, then `constWrite` throws. A TDZ name throws ReferenceError after the value. An undeclared name in strict code goes through `setGlobal`.
- **Matches** `Env.prototype.assign` in the same order.

**R-TDZ-1 — when a TDZ check is needed** (`needsTDZCheck`). A read needs no check exactly when it cannot run before the binding is initialized:
- it is in the binding's function, after the declaration ends, and not across a `switch` case;
- or it is inside a closure that is created after the declaration ends, and no function on the way is a hoisted declaration created where the binding's scope starts. A declaration is created at the start of the scope that holds it, which may come before the binding (`hoisted-function-tdz`).

In every other case the check is emitted, so the output throws exactly where E2 throws. Leaving out a check where it cannot fire changes nothing.

**R-BLOCK-1 / R-BLOCK-2 — block bindings** (`prepareScope`, `block`, `enterBlock`).
- **Lowered to:** a block's lexical bindings become vars of the function, under L2's output names. On block entry each is set to `UNINIT` where a check can fire, or to undefined for a `let` inside a loop, so each iteration starts fresh.
- **Matches:** E1's per-entry environment is reproduced. A fresh entry re-initializes, and a closure that outlives one iteration is handled by R-LOOP-1.

**R-BLOCK-3 — functions in blocks** (`hoistFunctions`).
- **Lowered to:** at block entry, an assignment of the function expression, named. JScript would hoist a declaration out of the block (`block-function-hoist`).
- **Matches** BlockDeclarationInstantiation (§14.2.3). The Annex B copy runs where the declaration stood (`withoutHoisted`), as in the interpreter's `FunctionDeclaration` step.

**R-LOOP-1 — loop bindings captured by closures** (`enterBlock`, `headEnv`, `captureEnvs`).
- **Lowered to:** a loop-captured binding lives in an environment object, created fresh on each entry to its block. A closure that reads such bindings is created inside an immediately called function that receives the current environment objects. A `for (let …)` head copies its object before the update.
- **Matches** E6.
- **A fix (2026-12-28):** only an environment made outside the closure is passed in. One made inside it, in a loop of the closure itself or of a function nested in it, is that function's own variable; passing it in from outside left the function reading an undefined environment (markdown's `renderTable`, compiled for the first time; `nested-loop-env`).

**R-DECL-1 — declarations** (`declaration`).
- **Lowered to:** each declarator stores its value in order, through R-NAME-2 rules marked as initializing. `let x;` stores undefined.
- **Matches** the `VariableDeclaration` step, including NamedEvaluation (`namedValue`).

**R-FN-1 / R-FN-2 / R-FN-3 — functions** (`functionDeclaration`, `functionValue`, `functionExpression`).
- **Lowered to:**
  - A declaration at the top of a function or program stays a native declaration, named at scope entry. JScript hoists it there, which is FunctionDeclarationInstantiation step 36.
  - A function expression is an ES3 function expression.
  - Parameters after the first default, rest or pattern are read from `arguments`, so `length` is ExpectedArgumentCount (§15.1.5).
  - A named function expression whose body uses its name gets a wrapper that declares it, so the name is visible only inside (§15.2.5) and JScript cannot leak it (`nfe-leak`).
  - NamedEvaluation sites are named (`named`); every other anonymous function gets its own `name` of `""` (D19, closed).
- **Matches** `makeFunction` and E5, given R4.

**R-FN-4 — the parameters' environment** (`splitParameters`, `copyParameters`).
- **Lowered to:** for a parameter list that is not simple, the analyzer walks the parameters, then declares the body. A body function that repeats a parameter's name, or a body var that repeats the name of a parameter the parameters refer to (a default, a computed key or a closure reads or writes it), gets a binding of its own, renamed by `blockName`; the parameter keeps its name and its references. Once the parameters are bound, each such var is assigned the parameter's value: `a$1 = a`. A function of that name is declared under the new name, which JScript hoists; under the old one, JScript would hoist it before the parameters are bound, and the parameter's value would replace it.
- **Matches** §10.2.11 step 28: the body's var environment holds a binding per var name, initialized to the parameter's value when the names match and the name is not a function's (28.f.i.4), and function objects are set in it last (step 36). A var whose parameter nothing in the parameters refers to stays one binding with it: only the parameters' own code could tell them apart, and the var would start with the parameter's value. E5 makes the same environments (`functionBody`).

**R-ARROW-1 / R-ARROW-2 / R-ARROW-3 — arrows** (`thisValue`, `argumentsAlias`, `functionValue`).
- **Lowered to:** `this`, `arguments` and `new.target` inside an arrow are the enclosing function's, aliased into vars of it. Arrows are marked non-constructible.
- **Matches** E4's arrow rule and R4. At a program's top level there is no enclosing function to alias: R-ARROW-4 covers an undeclared `arguments` there, and R-GLOBAL-2 a declared one.

**R-ARROW-4 — `arguments` in an arrow at a program's top level** (`globalArguments`, `runtime.getGlobal`, `typeOfGlobal`, `putGlobal`).
- **Lowered to:** an undeclared `arguments` that an arrow at the top level reads becomes `bl$.getGlobal("arguments")`. `typeof arguments` becomes `bl$.typeOfGlobal("arguments")`, and a sloppy write becomes `bl$.putGlobal("arguments", value)`.
- **Matches** §9.1.1.4 through the global object, as the interpreter's `Env.prototype.lookup` and `assign` do: a read of a missing property throws a ReferenceError, typeof gives "undefined", and a sloppy write makes the property. A strict write is `setGlobal`, as for any unresolved name. The ES3 function an arrow becomes would otherwise find its own arguments object.

**R-META-1 — `new.target` and `import.meta`** (`metaProperty`).
- **Lowered to:** `new.target` reads a var of the nearest non-arrow function, set once as it starts by `runtime.newTarget(this, callee)`: the constructor `new` was applied to, else undefined. `import.meta` reads a var of the module, set once as the module starts by `runtime.importMeta()`, which makes the module record's object the first time: a null prototype and `url`, the path the module was imported from.
- **Matches** §13.3.12.1: new.target is GetNewTarget (§9.4.5); import.meta is the module record's [[ImportMeta]], created on first use and the same object after. Read when the module starts, it is the module's own however late a function that reads it is called. The interpreter keeps the same object on the record. `Object.getPrototypeOf` reports it as `Object.prototype` (D14).

**R-FN-5 — bindings named `arguments`** (`renameArguments`, `copyParameters`).
- **Lowered to:** every binding named `arguments` below the program's own scope gets a fresh name (`arguments$1`), so `arguments` in the output always means the native object: the one R-ARROW-2 aliases and the one the lowering reads parameters from. A var of that name in a function that is not an arrow, and has no parameter of the name, starts as the arguments object: `arguments$1 = arguments`, once the parameters are bound.
- **Matches** §10.2.11: with a parameter of that name there is no arguments object (step 18), and the renamed parameter holds the argument; otherwise a var of that name is the arguments object's binding (step 27), or with parameter expressions its copy (step 28.f.i.4); a function or lexical declaration of the name replaces it (steps 18 and 36). Renaming keeps each reference on the binding F3 resolved it to.

**R-STRICT-1 / R-STRICT-2 — strict mode** (`strictThis`, `bindingTarget`).
- **Lowered to:** a strict function's `this` is read through `strictThis`, so the global object reads as undefined, and a String object the runtime did not make (JScript's box of a string `this`) as its string (D13). Methods, getters and setters read `this` plainly. A strict function's `arguments` is an unlinked copy (§10.4.4.6).
- **Matches** E4 and E5, except where D13 applies. `callFromHost` applies the same `strictThis` before the interpreter binds a strict function's `this`, so a native call gives a strict function that is not a method the same `this` in both engines.

**R-PROP-1 — member reads** (`memberRead`).
- **Lowered to:**
  ```
  (t1 = o) instanceof Object ? ((t2 = t1[k]) instanceof bl$A ? t2.read(t1) : t2) : native
  ```
  where the native path is `t1[k]`, or `stringIndex` for a computed read on a string.
- **Matches** R1, except D4. Each subexpression is evaluated once (L1), and the key is converted where JScript converts it, at the access.

**R-PROP-2 — member writes** (`memberWrite`).
- **Lowered to:** object, then key, then value, each once. An `Accessor` found takes the write with the function's strictness; otherwise the write is native.
- **Matches** R2 and the `AssignmentExpression` step's order: reference, then right side, then put.

**R-PROP-3 — method calls** (`methodCall`).
- **Lowered to:** the method is read once through the layer before the arguments, and called with the object as `this` through `Function.prototype.call`. A host object's method is called natively, by name.
- **Matches** `calleeReference` plus `methodOf`, plus `invokeCallee`.

**R-CALL-1 — calls** (`callExpression`).
- **Lowered to:** a member callee uses R-PROP-3; another callee is called natively with `this` undefined; spread arguments go through `apply` (R-SPREAD-1).
- **Matches** the `CallExpression` step. A direct eval never reaches lowering (F4).

**R-NEW-1 — `new`** (`newExpression`).
- **Lowered to:**
  ```
  new (t1 = F)(a, (t2 = b, bl$.constructor(t1), t2))
  ```
  That is the callee, the arguments, then the constructor check inside the last argument, keeping arity and native `new`. With no arguments the check wraps the callee. With spread, `runtime.construct` checks after building the array.
- **Matches** the `NewExpression` step and §13.3.5.1.1 (`new-order`).

**R-SPREAD-1 / R-ARRAY-1 — spread and array literals** (`spreadArray`, `arrayLiteral`).
- **Lowered to:** a list with spread or trailing holes is built in order: push the plain items, iterate the spread ones, then set `length` for trailing holes (`array-trailing-comma`). A plain literal stays as written.
- **Matches** the `ArrayExpression` step and `argumentList` (R6).

**R-OBJ-1 — object literals** (`objectLiteral`, `objectSteps`).
- **Lowered to:** a literal of plain `key: value` properties stays a literal, with quoted keys and named values. Anything else is built step by step on a fresh object, in source order:
  - `defineData`, `defineNamed`, `defineAccessor(…, named)` and `copyData`;
  - `withPrototype` for `__proto__`.
  - Methods with `super` get the object as their home.
- **Matches** the `ObjectExpression` step. The prototype replacement copies the properties made so far, which is unobservable: the object has not escaped yet.

**R-UNARY-1 — unary operators** (`unary`). `typeof object.member` is `typeOfMember(object, key)`: native `typeof` of the member for a host object (D28), `typeOf` of the layer read otherwise, as the interpreter's typeof step does.
- **Lowered to:**
  - `typeof` goes through `runtime.typeOf` (Symbols, BigInts). An undeclared name's `typeof` stays native, so it does not throw.
  - `delete` of a member is native.
- **Matches** `typeofStep` and `deleteStep`, except where deleting re-exposes an enumerable flag (D2).

**R-UPDATE-1 — `++` / `--`** (`update`).
- **Lowered to:** the target is read once and converted with unary `+` (ToNumeric), then written back through R-NAME-2 or R-PROP-2. A super or private target goes through R-ASSIGN-1's compound form, which converts the old value the same way. Postfix yields the old number.
- **Matches** the `UpdateExpression` step.

**R-BINARY-1 / R-LOGIC-1 — operators** (`binary`, `logical`).
- **Lowered to:**
  - ES3 operators stay as they are, and `**` calls the captured `Math.pow`.
  - `a ?? b` becomes `(t = a) != null ? t : b`, with `t === t` added under `"use nanish"`.
  - `#x in o` becomes `privHas`.
- `instanceof` calls `runtime.instanceOf`, the InstanceofOperator both engines share (§13.10.2, `instanceof-has-instance`).
- **Matches** `binaryOperation` and the `LogicalExpression` step.

**R-PROP-6 — proxies at member access** (`proxyChecks`, `runtime.proxyRead` and the others).
- **Lowered to:** in R-PROP-1, a read that finds undefined on an object tests `t1[bl$P] !== void null` and then calls `bl$.proxyRead(t1, key)`; R-PROP-3's method read does the same. In R-PROP-2, a write over undefined calls `bl$.proxyWrite(t1, key, value, strict)` instead. `key in object` and `delete object[key]` test the object first and call `bl$.proxyHas` / `bl$.proxyDelete`. `"ban assists"` leaves all four native.
- **Matches** R1 and R2 for proxies (R19). The hidden record is an own property of every shell, so the test is true of a proxy and of each object that inherits one. On a proxy the native read finds nothing but a marker (for the names Object.prototype would give it, which reaches the trap through R-PROP-1's marker branch) or a forwarding `toString` / `valueOf` (D34). On an object that inherits a proxy, the runtime asks the proxy only when the object holds nothing under the key, which is OrdinaryGet and OrdinarySet reaching the parent's [[Get]] and [[Set]] (§10.1.8.1, §10.1.9.2) with the object as receiver.

**R-PROP-7 — a Symbol's toString** (`namesToString`, `symbolToStringRead`).
- **Lowered to:** in R-PROP-1 and R-PROP-3, a read of `toString` by name or by a string literal key whose value is not an Accessor tests `t2 === bl$SK` (the function native code converts a Symbol with, `runtime.SYMBOL_KEY`) and gives `bl$.SYMBOL_TO_STRING` in its place. `"ban assists"` leaves the read as it is.
- **Matches** R1 for Symbols. A Symbol is an object whose prototype's `toString` returns its internal key, so native property access with it as the key works (D1). The spec's Symbol.prototype.toString (§20.4.3.3) is what a read through the property layer must give, and the test finds exactly that one function: `layerGet` makes the same exchange (R1), so the interpreter and the runtime's built-ins agree. A read by a key held in a variable is not tested (D1).

**R-PRIM-1 — Symbol.toPrimitive at operators** (`findPrimitiveBindings`, `convertedPair`, `looseEquality`, `runtime.toOperand`).
- **Lowered to:** each operand of a converting operator that is not provably primitive is checked: `t instanceof Object && t[bl$TP] != null ? bl$.toOperand(t, hint) : t`, with the operator's hint (`OPERATOR_HINTS`: "default" for `+`, "number" for the arithmetic, bitwise and relational operators, unary `+ - ~`, `++` / `--` and the compound assignments). When the left operand is checked, both are first evaluated into temps, so neither converts before both are evaluated: `(t1 = a, t2 = b, check(t1)) op check(t2)`. `==` and `!=` call `runtime.looseEqual` when a checked side has the method. `**`, templates and the runtime's conversions (`toString`, `toNumber`, `toKey`) check inside the runtime. `"ban assists"` leaves the operators native.
- **Provably primitive:** a literal, a template, the result of an operator, or a read of a binding `findPrimitiveBindings` keeps. It keeps a var, let or const of a function or Module whose every write is provably primitive, starting from all of them and removing any with a write that is not, until nothing changes; a binding written by a pattern, by for-of or by an Annex B function, a parameter's copy, and anything at a Script's top level (which other scripts can write) are removed at once. Since every write to a kept binding is in the program and gives a primitive, given that the kept bindings hold primitives, induction on the steps of a run shows each read of one gives a primitive, so skipping its check changes nothing.
- **Matches** §7.1.1 ToPrimitive and the operator steps (§13.15.3 ApplyStringOrNumericBinaryOperator, §7.2.12 IsLessThan, §7.2.13 IsLooselyEqual): an object without the method converts as JScript's operator converts it, with valueOf and toString in the hint's order, which is OrdinaryToPrimitive; one with the method converts through `runtime.toPrimitive`. A Symbol reaches `toOperand`, through `Symbol.prototype[Symbol.toPrimitive]`, and throws. The interpreter's `binaryOperation`, unary and update steps make the same conversions (D33 lists where conversions stay JScript's). `+` takes R-PRIM-2 instead.

**R-PRIM-2 — `+` with a BigInt or a Symbol.toPrimitive method** (`addition`, `addCheck`, `runtime.add`).
- **Lowered to:** `a + b` with an operand that is not provably primitive becomes `(t1 = a, t2 = b, check(t1) || check(t2) ? bl$.add(t1, t2) : t1 + t2)`, where each check is `t instanceof Object && (t[bl$TP] != null || t instanceof bl$BI)` and `bl$BI` is the runtime's BigInt constructor. Only the operands that need it are checked, and an unchecked literal stays in place. A compound `+=` does the same with its read. A BigInt literal, and a negated one, are not provably primitive (R-BIGINT-1). `"ban assists"` leaves `+` native.
- **Matches** §13.15.3 ApplyStringOrNumericBinaryOperator: `runtime.add` converts both with no hint, left first. If either is then a string, both become strings, and a BigInt becomes its digits. Otherwise a Symbol throws, a BigInt beside a Number throws, and two BigInts throw because their arithmetic is not supported (D5). Every other pair has no BigInt and no method to call, so JScript's `+` gives the spec's result. JScript's own `+` drops the TypeError a BigInt's valueOf throws and gives undefined, which is why `+` cannot use R-PRIM-1's per-operand conversion. The interpreter's `binaryOperation` calls `runtime.add` for the same operands (`isAddOperand`).

**R-ASSIGN-2 — a call as an assignment target** (`assignment`, `runtime.callTarget`).
- **Lowered to:** `t = callTarget(object, key), callArgs(t, [args]), hostPut(t, value)`, with `hostRead(t)` for a compound operator. A host base is kept for JScript's native `o[k](…) = v`; any other base reads the method, evaluates the arguments, makes the call and throws the ReferenceError before the right side.
- **Matches** the interpreter's assignment step, which takes the same two paths. Checked under cscript by `tests/tools/host-check.js` (its first nine entries, in both modes), since the reference has no COM objects.

**R-ASSIGN-1 / R-DOT-1 — assignment** (`assignment`).
- **Lowered to:**
  - `=` evaluates the reference, the value, then the put.
  - Compound operators evaluate the object and key into temps, read once, combine and write.
  - `&&=`, `||=` and `??=` write only when they must.
  - `.=` reads the target into a temp, the base of its right-hand chain (`dotBase`).
  - A call target is called, then throws.
- **Matches** the `AssignmentExpression` step, with L1 for the single evaluation.

**R-PIPE-1 — the pipe** (`binary`).
- **Lowered to:** `(t = head, body)`, with `%` lowered to `t`.
- **Matches** the pipe step and `topicOf`.

**R-OPT-1 — optional chains** (`optionalChain`, `calleeRead`, `calleeCall`).
- **Lowered to:** the chain is evaluated left to right into temps. Each optional link's check guards that link and everything after it, testing the previous link's value. Calls get the receiver read last. A parenthesized chain being called is called after the whole chain. A method the chain calls is read as R-PROP-3 reads one: on a host object or a primitive it is not read, the value is the host marker, and the call is made natively (`receiver.m(args)`), since JScript refuses to read a COM method except to call it.
- **Matches** the `OptionalMemberExpression` / `OptionalCallExpression` steps and `chainBroken`. The host marker is not null, so a host method's `?.()` always calls it, as the interpreter does; a primitive's method is found by JScript's own lookup, as in R-PROP-3.

**R-TPL-1 / R-TPL-2 — templates** (`templateLiteral`, `taggedTemplate`).
- **Lowered to:** `"a" + bl$.toString(x) + "b"`. A tagged template's site object is created once per site and cached in a program var.
- **Matches** the template steps and `templateObject`.

**R-BIGINT-1 — BigInt literals.**
- **Lowered to:** `bl$.bigint("digits")`, an interned value. A literal negated in place (`-10n`) becomes `bl$.bigint("-10")`, and `-0n` becomes `0n`.
- **Matches** the `BigIntLiteral` step and the `UnaryExpression` step's same fold (D5). Unary minus on any other BigInt throws in both.

**R-BIGINT-2 — operators after `~=` and `~:`** (baseline; `binary`, `unary`, `update`, `assignment`, `logical`, `condition`, `MATH_OPERATORS`).
- **Lowered to:** each node the parser marks `bigint`, the operators and tests on the right of `~=` or `~:` (`GRAMMAR.md` §6.8), calls the runtime's operator: `bl$.mathAdd(a, b)`, `bl$.mathLess(a, b)`, `bl$.mathNegate(a)`, and `bl$.mathStep(old, true)` for `++` after `bl$.mathNumeric`; `!` and each marked test go through `bl$.truthy`, and `a && b` is `bl$.truthy(t = a) ? b : t`. Every other node is lowered as before, so a file without `~=` or `~:` compiles to the same text. A `~:` property is lowered as a `:` one, its value's marked nodes as above.
- **Matches** the interpreter's steps, which call the same runtime operators for marked nodes (`compoundOperation`, `isTrue`). The operators follow §6.1.6.2 and §13.10–§13.15 for BigInts on base-10^7 limbs, division by Knuth's algorithm D, the bitwise operators on two's complement; `bigint-check.js` compares them with Node's (`42-bigint-statements`).

**R-REGEX-1 / R-REGEX-2 — regular expression literals** (`regexLiteral`).
- **Lowered to:** a pattern `regexProgram` marks native, emitted as JScript is to run it (R-REGEX-1): as written, or written out by `regexForJScript` (R13) and wrapped in `runtime.regexShown(literal, pattern, flags)`, which keeps the pattern and flags as written for `source`, `flags` and `toString`; any other, `runtime.regex(pattern, flags)`, a new engine RegExp at each evaluation (R-REGEX-2, §13.2.7.3). `checkRegexLiteral` built the program in the feature check, so an UnsupportedError or a v-class SyntaxError was raised before lowering.
- **Matches** the `RegExpLiteral` step, which calls `createRegExp` with the same decision (R13).

**R-PROP-4 — RegExp fields** (`memberRead`).
- **Lowered to:** a non-computed read of `global`, `ignoreCase`, `multiline` or `source` becomes `runtime.regexField(object, name)`: an engine RegExp answers from its state (JScript's RegExp.prototype holds those four read-only, so no inheriting object can carry them), any other value is read through the layer as R-PROP-1 would.
- **Matches** the interpreter's `getV`, which does the same for those names.

**R-PROP-5 — `this[key]` reads** (`memberRead`, `boxedThis`).
- **Lowered to:** for a computed read of `this` in a sloppy function, a method, a getter or a setter, R-PROP-1's template with `t2 === void null ? bl$.getIndexOf(t1, key) : t2` in place of its last `t2`; `"ban assists"` leaves R-PROP-1's. `getIndexOf` gives the character at a canonical index within a String object's length (StringGetOwnProperty, §10.4.3.5), and undefined for any other key or object.
- **Matches** R1. A read that finds a value, or an accessor, takes R-PROP-1's path. A read that finds undefined gives undefined, unless the object is a String object and the key one of its indices: then the spec's String exotic [[GetOwnProperty]] gives the character, as `layerGet`'s fallback does for the interpreter. The String object JScript boxes a string `this` in holds no index properties, so on it every index read takes this path (D29).

**R-THROW-1 — throw expressions** (proposal; `expression`).
- **Lowered to:** `runtime.raise(operand)`.
- **Matches** the `ThrowExpression` step: the operand is evaluated, then thrown (`38-throw-expressions`).

**R-CATCH-1 — the catch operator** (baseline; `catchExpression`, `runtime.attempt`, the Emitter's `CatchExpression`).
- **Lowered to:** `bl$.attempt(function() { return a }, function() { return b })`, each alternative lowered where it stands, so its names, temps and `super` are the code's around it; `this` and `arguments`, which a function would change, are passed in as its parameters (`replaceThis`) when an alternative uses them. In a coroutine, an alternative with a `yield` or `await` stays a `CatchExpression`, of which the state machine makes a try region around the left side, whose handler evaluates the fallback (R-GEN-4).
- **Matches** the `CatchExpression` step, whose handler (`catchAbrupt`) takes a throw from the left side and lets any other completion go on (`41-catch-expressions`).

**R-FOR-1 / R-FOR-2 / R-FOR-3 / R-FOR-4 — loops** (`forStatement`, `forInStatement`, `forOfStatement`, `forAwaitStatement`).
- **Lowered to:**
  - `for` keeps ES3 `for`, with R-LOOP-1 copies.
  - `for`-`in` walks `forInKeys` and checks `hasKey` (R5).
  - `for`-`of` runs `IteratorRecord.step`, closes on early exit, and aborts on a throw from the body, through a try statement around the body. It does not close when `next()` throws (R6).
  - `for await` awaits each `next()` and `return()`.
  - The labels on a loop (`a: b: for …`, the loop's label set, §14.13.4) go onto the native loop each lowering makes (`Lowerer.prototype.labeled`), inside the statements set up around it, so `break` and `continue` target the same statement as in the source. A label on any other statement stays on its lowered statement or block.
- **Matches** `forInOfStep` and `ForStatement`.

**R-SWITCH-1 — switch** (`switchStatement`).
- **Lowered to:** the cases share one block scope entered before the tests (R-BLOCK-2). The tests are ES3 `case` expressions, compared with `===` in order. JScript evaluates them as ES3 does, which is §14.12.2's order. Function declarations are hoisted on entry.
- **Matches** the `SwitchStatement` step (`30-control-flow`).

**R-TRY-1 — try** (`tryStatement`).
- **Lowered to:** an omitted catch parameter gets a fresh name. A pattern parameter is destructured at the start of the catch body. The parameter keeps its renamed output name, so it cannot leak (`catch-param-leak`).
- **Matches** the try steps. ES3 try / catch / finally has §14.15.3's semantics.

**R-PAT-1 / R-PAT-2 — destructuring** (`bindPattern`, `assignPattern`, `pattern`).
- **Lowered to:** one expression:
  - `RequireObjectCoercible` (`coercible`), then the keys in order, then the rest;
  - array patterns through `IteratorRecord` with `close` at the end;
  - defaults as `(t = value) === undefined ? d : t`;
  - member targets evaluated before their values.
- **Matches** §5.7, except D16: ES3 has no try inside an expression, so an element that throws does not close the iterator.

**R-CLASS-1 … R-CLASS-4 — classes** (`classDeclaration`, `classValue`, `constructorFunction`, `superCall`, `superRead`, `superWrite`, `homeOf`).
- **Lowered to:** a function that receives the evaluated heritage and builds the class in §15.7.14's order:
  - the constructor checks `new` with `classCheck`;
  - `classSetup`;
  - elements in order through `defineMethod`, `defineAccessor`, `privateMethod`, and field lists;
  - the inner name;
  - statics and static blocks.
- **The constructor** does the following:
  - A base constructor adds its fields first.
  - A derived constructor keeps `this` in a var set to `UNINIT`. `super(…)` constructs through `superConstruct`, binds once (`superCalled`) and adds the fields. The constructor returns through `derivedReturn`.
- **`super.x`** reads from the heritage's prototype (or the heritage, for statics) with `this` as the receiver.
- **Matches** §5.8, given R9. D17 is shared.

**R-GEN-1 … R-GEN-4, R-ASYNC-1, R-ASYNC-2 — coroutines.** §6.3.

**R-MOD-1 — modules** (`moduleStatement`, `bindImports` in `lowerProgram`).
- **Lowered to:**
  - Imports are bound before any code is lowered, so a function declared above an import reads it through the namespace.
  - The namespace variable is assigned first, then each export's accessor, then the imports (`programPrologue` keeps that order), so a cycle back to the module finds its exports.
  - The output runs inside a function. A module compiled when it is imported has no footer, and a precompiled one's footer does not drain while it is imported (R7, R11).
- **Matches** `instantiateModule`, except D18: a compiled export has no TDZ check.

**R-USING-1 / R-USING-2 — `using`** (`usingDeclaration`, `usingBlock`).
- **Lowered to:** a block with `using` runs inside
  ```
  try { … } catch (e) { stack.fail(e) } finally { stack.dispose() }
  ```
  or, with `await using`, a `finally` block that awaits where DisposeResources does:
  ```
  while(stack.next()) try { await stack.value } catch (e) { stack.fail(e) }
  stack.end()
  ```
  Each declaration registers its value (`use`).
- **Matches** `addDisposable` plus `beginDisposal` / `disposeStep`, which drive the same DisposeCapability (R10).

**R-GLOBAL-1 — `"use globals"`** (`lowerProgram`, `functionDeclaration`).
- **Lowered to:** a Script's own names leave the prelude's `var` list; `runtime.declareGlobals([names])` makes each a global property (undefined unless it exists, CreateGlobalVarBinding §9.1.1.4.16) before anything runs, and top-level functions are assigned on entry (CreateGlobalFunctionBinding). Code that names them then resolves to the global object, wherever the host evaluates the output.
- **Matches** `instantiateProgram`, which gives every interpreted Script these semantics (`37-globals`, run wrapped in a function).

**R-GLOBAL-2 — a sloppy Script's own `arguments`** (`bindingTarget`, `lowerProgram`, `functionDeclaration`).
- **Lowered to:** a Script's top-level binding named `arguments` is `bl$.global.arguments` wherever the Script reads or writes it, its arrows included. It leaves the prelude's `var` list. A `var` or function one is made a global property by `runtime.declareGlobals` before anything runs (undefined unless it exists), and a function one is assigned on entry; a `let`, `const` or `class` one takes its TDZ marker there. `delete arguments` is `false`.
- **Matches** §9.1.1.4 for the `var` and function forms (CreateGlobalVarBinding, CreateGlobalFunctionBinding; a declared binding is not deleted), and D22 for the lexical ones, which compiled code keeps as globals. A var of the name could not do it: the ES3 function an arrow becomes has an arguments object of its own, and in code JScript runs with `eval` a top-level `arguments` is a binding of that code, which a write never takes past (`eval-arguments-write`). Strict code cannot declare the name, and a module's code is strict.

**R-ENUM-1 — `enum` declarations** (`enumObject`).
- **Lowered to:** the `const` declaration the parser reads, whose value is `runtime.enumOf([names], [values])`: the member names, and the values the parser worked out, written as literals (a negative number, `-0` included, as a minus before its size).
- **Matches** the interpreter's `EnumExpression` step, which calls `runtime.enumOf` with the same two lists, and the `const` it is, so its block scope and temporal dead zone are `const`'s (R-BLOCK-1, R-TDZ-1). The analyzer refuses a read by name of a member the enum does not declare, before either engine runs (GRAMMAR.md §6.9).

**R-STMT-1 — custom statements** (`expandUses`, `Writing`).
- **Lowered to:** nothing of its own. The parser writes each use out as its definition's public code (GRAMMAR.md §6.10), before names are resolved, and the lowering compiles that code as it would the same code written by hand: a block, with labels for the body's `break` and `continue` and for the definition's `return`; or a call of an arrow function, awaited or delegated to with `yield*` where the interface is async or a generator; or, for a get that only returns one expression, that expression, after a temporary for each slot.
- **Matches** the interpreter, which runs the same written-out tree, so both engines run one program. What private code works out is written into the tree as literals while the file is parsed, before either engine sees it, and a slot's checks when the use runs are ordinary code of the tree (`typeof`, `instanceof`, `Array.isArray`, comparisons), so each engine runs them as its own.

**R-FLAGS-1 — the run-wide flags** (`lowerProgram`).
- **Lowered to:** a program whose flags, the file's or the caller's, include `"use crypto"`, `"use powershell"` or `"use spec"` starts with `runtime.runFlags(names)`, before its prologue's other statements and so before its imports: `"powershell"` first when it is on, then `"crypto"` for either of the others (`runFlagNames`). The first `"crypto"` of the run draws the seed, and throws when it cannot, before anything of the program runs.
- **Matches** `baseline.eval` and the interpreter's import of a module, which call `runtime.runFlags` with the same names once the file is checked, before it runs or loads what it imports. Both engines share the one record, so a flag read by either holds for both; the crypto tests' `use-crypto`, `use-crypto-fails`, `use-powershell` and `use-powershell-fails` run the flags in each. `checkFlags` refuses the flags beside `"use es3"`, whose file is passed through with nothing to record them, and `"use spec"` beside `"ban assists"` and `"use nanish"` (CONTRACT.md §4).

**R-DECO-1 / R-DECO-2 — decorators and auto-accessors** (proposal; `classValue`).
- **Lowered to:** the class function takes the class decorators (evaluated first) before the heritage; it creates a Decoration (R16) after `classSetup`; each element's decorators are evaluated into a var before its computed key, and the element is registered after it is defined; fields get `initializer` / `after`; the static elements begin with `apply()`, which the inner class name follows to the final class; the function returns `finish()`. `accessor x = v` is `autoAccessor` over private storage plus a field for that storage (R-DECO-2).
- **Matches** `classStep` with the same Decoration (R16); both are checked against a hand-written desugaring (`39-decorators`).

### 6.3 Generators and async functions

`lowerCoroutines` turns each generator or async function into
```
bl$.generator(outer)
bl$.async(outer)
bl$.asyncGenerator(outer)
```
`outer` runs the parameter prologue at call time, so parameter errors throw or reject when called, as EvaluateGeneratorBody and AsyncFunctionStart require. It returns `[step, tryEntries]`. Function declarations move to `outer`, where JScript hoists them anyway.

- **R-GEN-1 — statements without a yield.**
  - **Emitted as:** themselves, with `break`, `continue` and `return` rewritten to complete through the context (`abrupt`).
  - **Matches** M3's travel of completions through enclosing try regions.
- **R-GEN-2 — try statements with a yield.**
  - **Emitted as:** `[try, catch, finally, after]` locations. `Context.prototype.dispatch` routes a throw to the innermost covering catch or finally, and `finish` resumes the saved completion.
  - **Matches** `TryStatement` / `tryAbrupt` / `tryFinally`.
- **R-GEN-3 — expressions with yields.**
  - **Emitted as:** resumption points. Every operand evaluated before a later yield is first stored in a temp, so the order is unchanged (L3). Short circuits become control flow. An object literal's operands are its values, in order (§13.2.5.5): the only object literals that reach this pass have plain `key: value` properties with constant keys, since the lowering builds any other object step by step, as a sequence, whose steps are operands in their own right.
- **R-GEN-4 — the wrapper.**
  - **Emitted as:** `runtime.generator`, `runtime.async` or `runtime.asyncGenerator` over a `CompiledCoroutine`, driven by R8.
  - **Matches:** the interpreter's coroutines use the same drivers (R8), so suspension, resumption, `return()`, `throw()`, job order and yield* forwarding follow the same code once the body suspends. T2 for coroutines therefore reduces to the body: R-GEN-1 to R-GEN-3 against M3 and M4.

### 6.4 The printer and G2's first two clauses

**P1 — The ES3 grammar.** `printProgram` emits only ES3 productions. Each node type it does not know is an `InternalError` (§8).
- Identifiers are checked with `isES3Name` against JScript's 36 reserved words, which a probe measured (`reserved-words.js`). Reserved property names are quoted.
- Strings are quoted with escapes (`quoteString`), and numbers printed exactly (`numberText`).
- Precedence and dangling `else` are parenthesized.

**Status:** proved by the case analysis in the printer, and tested: `wsh-host check` makes JScript parse every compiled fixture, and `internal-check` makes Node parse the output of every input it compiles (§9.1).

**P2 — Determinism.** The lowering and the printer are functions of the tree and the flags:
- fresh names come from a counter;
- no step reads the clock or randomness;
- object iteration orders are the analyzer's own.

The header's timing field is the only varying text (`CONTRACT.md` §2). **Proved.**

---

## 7. G1, G4

### 7.1 G1 — input errors

**Where input errors come from.** The only places that raise input errors are these:
- `readOptions`: TypeError, for wrong or old options;
- the lexer and parser: SyntaxError (F1, F2);
- the analyzer: SyntaxError (F3.5);
- `instantiateProgram`'s redeclaration check: SyntaxError (E3);
- `checkFlags` and `checkSupported`: UnsupportedError (F4);
- the type checks at the top of `baseline` and `baseline.eval`;
- `baseline.eval`'s `"ban eval"` refusal: TypeError.

**When.** Each is raised before lowering or evaluation starts. The exception is a module that a running program imports, which is checked when imported (`CONTRACT.md` §3).

**Positions.** Each error carries a line and column where a position applies. The rest name their flag or argument in the message.

**Exclusivity.** Once these checks pass, `baseline` lowers and prints, which either returns (G2) or reaches an `InternalError` (§8). So G1 excludes G2, and G2 is the only other outcome of a call.

**Termination.** Every stage is a structural recursion over the finite tree, or a loop over a finite list. The interpreter terminates exactly when the program does: each step makes progress on a finite tree, except where the program itself loops.

### 7.2 G4 — `"use es3"`

The `"use es3"` flag bans every feature tag (`GRAMMAR.md` §9). So a file that parses with it is ES3 syntax, and §4.1's extra checks hold or the parser has refused it. For such a file:
- `baseline` returns the source unchanged.
- `baseline.eval` runs it through `runtime.globalEval` (D21).

ES3 code means the same under ES3 and ES2025, except for the semantic changes the later editions made:
- In ES3, `this` for a callback's undefined becomes the global object; that matches sloppy ES2025.
- Strict mode cannot appear, by the check.

JScript runs ES3 as measured, except the quirks §4.1 excludes or D9–D12 name. **Tested** by the probes.

---

## 8. `InternalError` is unreachable

Each `internalError` site and the invariant that keeps it from firing:

| Site | Invariant |
|---|---|
| scope analysis: unknown node type | the parser builds only node types in `CHILDREN` (F1) |
| lowering: unknown statement or expression | `statement` and `expression` handle every type the parser builds in statement or expression position; checked by `internal-check` (§9.1) |
| lowering: `with`, unsupported regex, direct eval | refused by `checkSupported` first (F4) |
| lowering: unexpected property key | property keys are identifiers, strings, numbers, BigInts, computed or private (F1) |
| lowering: `super` outside a method, `super()` outside a derived constructor | early errors (F2) |
| lowering / interpreter: undeclared private name | the parser refuses an undeclared private name (F2) |
| lowering: `using` outside a disposal block | `usingBlock` wraps every statement list containing `using`; F2 refuses `using` elsewhere |
| printer: non-ES3 statement, expression, declaration kind, name, property, operator, key, trailing hole, named function expression, generator | L5: each lowering rule emits only ES3 nodes, and the hazards are removed by the rules cited there; checked by `internal-check` and by JScript parsing every compiled fixture |
| state-machine pass: cannot split a node / a yield in an unexpected place | R-GEN-3 handles every expression and statement type that can contain a yield; a `yield` cannot appear elsewhere (F2) |
| `Context.finish` / `caught` without a matching entry | the emitter registers every try region before emitting its catch and finish calls (R-GEN-2) |
| interpreter: no step for a node type | every node type the parser builds in a position the machine evaluates has a step; the others (patterns, class members, specifiers, `Super`, `PrivateName`, template elements) are handled by their parent's step and never pushed |
| interpreter: initializing an undeclared name | every declaration is instantiated before its code runs (E3, E5, `instantiateScope`, `declareHead`, the catch environment) |
| interpreter: a topic or `.=` base outside its expression | the parser allows `%` only inside a pipe body and `DotAssignBase` only inside a `.=` chain, and neither can cross a function boundary (F2), so the frame is on the same machine's stack |
| interpreter: `super` outside a method | early error (F2); every method and field environment has a home |
| interpreter: `using` outside a disposing scope | every environment a `using` can be declared in has an owner frame: block, function body, static block, for, iteration, program |
| interpreter: unknown binary operator | the parser produces only the operators `binaryOperation` lists |

`internal-check` compiles every `parse-check` snippet and every fixture, and fails on any error other than an input error. It currently reports 465 compiled, 0 problems.

Before this document was written, it found one reachable `InternalError`: top-level await reached the printer. That construct is now refused by `checkSupported`.

---

## 9. Evidence

### 9.1 What runs

- **Fixtures** (`node tests/run.js`):
  - `corpus/`: one per feature, plus combinations, control flow, advanced generators, async iteration, advanced classes, modules across files, function names, the eval-only features, `"use globals"`, throw expressions and decorators;
  - `builtins/`: the Iterator helpers, the Set methods, disposable stacks, weak references, `Function`, the regex engine, integrity levels, `JSON`, `Reflect` and the smaller members, `normalize`, `BigInt.asIntN` / `asUintN`, `Number.prototype.toString(radix)`, `toFixed` / `toExponential` / `toPrecision`, the members no other fixture reached: Array, String, Number and Math, Object and Reflect, the keyed collections, Promise and the timers; String objects; the deprecated features that stay (CONTRACT.md §8.1); Symbol.toPrimitive; Proxy; Date's parsing and strings; about two hundred everyday operations, compared with Node; and the binary data: `ArrayBuffer`, the typed arrays, `DataView`, `Atomics`, base64 and hex;
  - `regressions/`, one per defect found;
  - `errors/`;
  - `stress/`: seven programs that look like real work, written with valid but unlikely code, which `stress-bench.js` also times.
- **How each runs.** Every program runs three ways: Node as the reference (or a hand-written `.ref.js`), compiled under `cscript`, and `baseline.eval` under `cscript`, unless a directive limits it (`@eval-only`, `@compiled-only`, `@wrapped`). Its output must match the reference exactly. The current result is **255/255 PASS**.
- **Parser checks:** `parse-check` 380/0 (33 skipped), `pattern-check` 270/0 over `baseline.js` and every fixture, `lex-check` 203,566 tokens over `baseline.js` and the corpus, 0 problems.
- **Printer:** `roundtrip-check` re-prints ES3 sources.
- **Internal errors:** `internal-check` 536/0, each fixture's output also recognized as precompiled and not once one character changes.
- **Built-in coverage:** `coverage.js` writes `COVERAGE.md`. Each of the 468 functions and accessors the runtime installs is called by a passing fixture in both modes, counting only the program's own calls (none made while the compiler runs or the harness logs). Each of the 67 data properties holds the value Node's has.
- **Normalization:** `normalize-check.js`, every code point in all four forms and 200 000 random sequences against Node, 0 failures.
- **Binary data:** `binary-check.js`, the runtime's conversions against Node's in both byte orders and both store layouts (R18), 0 failures in 1 862 824 checks.
- **Math:** `math-check.js`, the installed Math functions against Node's: the exact cases bit for bit, exact powers and cubes, and 200 000 random inputs each, all within 3 ulps; `round`, `max` and `min` exactly.
- **Probes:** `jscript-quirks.js` (68 checks, including `eval-scope`, `eval-function-expression` and `error-to-string`), `reserved-words.js`, `numbers.js`, `com-guard.js`, `accessor-cost.js`.

### 9.2 Which fixtures exercise which rules

| Rule | Fixtures |
|---|---|
| R-NAME-1/2, R-TDZ-1, R-BLOCK-1/2, R-DECL-1 | 05-let-const, block-scope-shadow, const-assignment, temporal-dead-zone, hoisted-function-tdz |
| R-BLOCK-3, R-FN-1/2/3 | 12-default-params, 13-rest-params, hoisted-function-tdz, 35-function-names |
| R-FN-4 | parameter-environment, parameter-scope |
| R-LOOP-1, R-FOR-1 | 20-for-of, for-of-closure, 30-control-flow, nested-loop-env |
| labels on loops (R-FOR-1 … 4) | labeled-loops |
| R-FOR-2 | 33-classes-advanced (for-in over an instance), 35-function-names |
| R-FOR-3, R-PAT-1/2 | 07-destructuring-objects, 08-destructuring-arrays, 20-for-of, 31-generators-advanced |
| R-FOR-4, R-ASYNC-1/2 | 19-async, 32-async-iteration |
| R-GEN-1…4 | 14-generators, generator-lazy, 31-generators-advanced, object-literal-yield |
| R-ARROW-1/2/3 | 11-arrows, arguments-bindings |
| R-FN-5 | arguments-bindings |
| R-META-1 | import-meta, 33-classes-advanced (new.target) |
| R-STRICT-1/2 | strict-mode, string-objects, and `host-check.js` (a native call's strict `this`) |
| R-PROP-1/2/3 | getter-literal, string-index, 23-reserved-word-properties, every fixture |
| R-PROP-5 | string-objects, and `host-check.js` (a native call's sloppy `this`, `"ban assists"`) |
| R-OBJ-1, R-SPREAD-1, R-ARRAY-1 | 09-object-literals, 21-array-spread, 22-object-spread, object-shorthand-spread |
| R-OPT-1 | 10-optional-chaining, optional-chain-short-circuit, and `host-check.js` (COM methods) |
| R-LOGIC-1, R-ASSIGN-1 | 16-logical-assignment, 18-nullish, nullish-precedence, nullish-unary |
| R-PRIM-1 | to-primitive, and `host-check.js` (`"ban assists"`) |
| R-PRIM-2 | bigint-add, to-primitive |
| R-ARROW-4 | arguments-top-level, arguments-top-level-module |
| R-PROP-6, R19 | proxy, and `host-check.js` (`"ban assists"`, native reads of a shell) |
| R-PROP-7 | symbol-to-string, and `host-check.js` (`"ban assists"`) |
| R-BINARY-1, R-UNARY-1, R-UPDATE-1 | 15-typeof, 17-exponent, 26-combinations, instanceof-has-instance, bigint-add |
| R-NEW-1, R-CALL-1 | new-order, every fixture |
| R-TPL-1/2 | 01-templates |
| R-BIGINT-1 | 03-bigint, bigint-add |
| R-PIPE-1, R-DOT-1 | 24-pipeline, 27-dot-assign |
| R-CLASS-1…4, R9 | 06-classes, class-private-getter, 33-classes-advanced, 35-function-names, class-extends-object, new-target-super |
| R-SWITCH-1, R-TRY-1 | 30-control-flow |
| R-MOD-1, R11 | 04-modules (compile check), 34-modules, module-own-flags, and `host-check.js` (precompiled modules, a host loader) |
| R7 (footers) | `host-check.js` (natively, under `globalEval`, in an import) |
| R-USING-1/2 | 29-using, await-using-order, disposable-stack |
| R-REGEX-1/2, R-PROP-4 | regex-engine, regex-native, and `regex-check.js` |
| R-GLOBAL-1 | 37-globals |
| R-GLOBAL-2 | arguments-script-var, arguments-script-function, arguments-script-let |
| R-FLAGS-1 | crypto-es3, spec-assists, spec-nanish, and `parse-check.js` |
| R-ENUM-1 | 43-enum, the `enum-*` errors, and `parse-check.js` |
| R-STMT-1 | 44-statements, the `statement-*` errors, and the bible |
| R-THROW-1 | 38-throw-expressions |
| R-CATCH-1 | 41-catch-expressions |
| R-BIGINT-2 | 42-bigint-statements, and `bigint-check.js` |
| R-DECO-1/2 | 39-decorators |
| R12, R14, R15 | iterator-helpers, set-methods, function-constructor, weak-references, disposable-stack |
| R17 | normalize, and `normalize-check.js` |
| R18 | array-buffer, typed-arrays, data-view, atomics, base64-hex, and `binary-check.js` |
| R20 | error-cause |
| each installed built-in (D8) | the fixtures `COVERAGE.md` lists beside it |
| lexer additions | 02-numeric-separators, 25-radix-literals, 40-raw-strings |
| eval-only (§5.10, `with`) | 36-eval-only |

### 9.3 Defects the differential run found

Ten defects in the compiler (T2 failures), each fixed with a fixture:
1. function declarations nested in function bodies were dropped;
2. a missing TDZ check inside hoisted functions;
3. yield* in an async generator;
4. modules sharing global scope;
5. exports defined before their namespace;
6. imports bound after code that reads them;
7. imported modules draining the job queue;
8. writes to imports;
9. `new` checking its callee before the arguments;
10. the feature checks running inside the lowering, so top-level await became an `InternalError`.

Two defects in the interpreter, a missing `this` binding and the indirect eval scope, were also caught against Node (T1).

Later work (2026-12-23) found three more in the compiler, each fixed with a fixture: a class extending a class that extends `Error` skipped its parent's constructor body; an Annex B block function's var binding was never declared (`annexb-var-binding`); `await using` deferred its first disposal by a job (`await-using-order`). A review of the runtime found one in a built-in shared by both engines: `BigInt()` read strings with JScript's `\s` and a bare optional minus, so it refused `0x` / `0o` / `0b` and `+` forms, made a separate `-0n`, and threw `SyntaxError` where ToBigInt throws `TypeError` (`bigint-conversion`). The same review found JScript's radix `toString` writing large values with a parenthesized exponent; the runtime now uses V8's algorithm (`number-radix`), which agreed with V8 on 100 000 random doubles and radices, and under cscript on all 2 914 non-decimal cases of a 3 000-case sample (radix 10 stays native; CONTRACT.md §6 explains its last digit). It also found JScript's `toFixed`, `toExponential` and `toPrecision` rounding a 17-digit approximation instead of the exact value, wrong in 387 of 4 000 random cases; the runtime's versions expand the exact value (`number-format`) and agreed with V8 on 200 000 random cases in a vm and on all 4 000 under cscript.

Writing the coverage list (2026-12-23) found 96 installed built-ins that no fixture called. The fixtures written for them found these defects, all in the shared runtime and all now fixed:
- **String objects.** A String object's characters were invisible to `Object.keys` / `values` / `entries`, spread and `String.raw`, because JScript gives it no index properties. The runtime's reads and key lists now treat it as the spec's String exotic object (`object-members`, `string-methods`). Compiled code's own reads did not (D29) until the fill below.
- **`Object.assign`** stored each value directly, so a setter on the target never ran.
- **`Object.fromEntries`** accepted an entry that is not an object, read the key before the value, and left the iterator open on an error.
- **`Function.prototype.bind`** gave its result no `name` (`"bound f"`) and a `length` of 0.
- **Math.** These failed at the cases §21.3.2 makes exact, or lost all accuracy where their formulas cancel (`number-math`):
  - `log10(1000)` was 2.9999999999999995, and `cbrt(64)` was 3.9999999999999995;
  - `cbrt`, `expm1`, `sinh` and `tanh` dropped the sign of `-0`;
  - `hypot` overflowed and underflowed, ranked NaN above an infinity, and had `length` 0;
  - `sinh` and `cosh` overflowed early (`sinh(710)` is finite);
  - `sinh`, `tanh`, `asinh` and `atanh` were inaccurate near 0 (`asinh(1e-300)` was 0).

  `math-check.js` now holds them to Node's results.

Filling String objects at creation (2026-12-23) narrowed D29 to the String objects JScript makes itself: the global `String` is now the runtime's, whose `new String` gives each character an index property; `strictThis` unboxes JScript's box of a string `this`; and a compiled `this[key]` that finds nothing asks the runtime (R-PROP-5). The `string-objects` fixture fails in both modes on the build before. Writing it found these defects in the shared runtime, all now fixed:
- `String(symbol)` gave the Symbol's internal key instead of its descriptive string (`"Symbol(t)"`).
- `Object.getOwnPropertyNames` of a String object left out `length`; `Object.hasOwn` was false at a string's indices, and `Object.getOwnPropertyDescriptor` undefined there.
- A strict function that native code called with a string `this` (`[0].map(f, 'ab')`) saw it boxed, in both engines.
- Reading the string of an object that only inherits `String.prototype` threw a TypeError (`Object.keys(Object.create(String.prototype))`); the runtime now checks the internal class first.

Closing D25 (2026-12-24) gave compiled code the parameters' environment (R-FN-4); `parameter-environment` now runs in both modes and fails compiled on the build before. It also found a compiled defect D25 had not stated: a body function that repeats the name of a parameter with a default or a pattern lost to the parameter's value (`function f(a = 1) { function a() {} }` left `a` a number), since JScript hoists the declaration before the parameters are bound.

Writing those cases found two defects around `arguments`, now fixed (`arguments-bindings`, which fails in both modes on the build before):
- **Shared (F3).** A plain function nested in one that declares `var arguments` resolved its own `arguments` to that var, so the interpreter gave it no arguments object.
- **Compiled.** A binding named `arguments` kept its name in the output. An arrow reading it read its own arguments object (`function f(arguments) { return (() => arguments)(); }`), and a parameter of that name took the place of the object the lowering reads, so `function f(arguments, b = 2)` never saw `b`.

The deprecated-features audit (2026-12-24, `CONTRACT.md` §8.1) checked MDN's list against the spec, JScript and the runtime. Nothing was dropped. It found these wrong among the features that stay, now fixed (`deprecated`, which fails in both modes on the build before; `jscript-quirks.js` records JScript's side):
- JScript's HTML methods wrote upper-case tags and left a `"` in the attribute unescaped.
- JScript's `getYear` gave the full year after 1999.
- JScript's `toUTCString` wrote its own format, and its `toGMTString` was a separate function.
- JScript's `compile` refused the runtime's RegExps and patterns only the matcher runs.
- Compiled strict code read `arguments.callee` as undefined instead of throwing.

A strict function's `caller` and `arguments` cannot be made to throw, since JScript's are read-only (D32).

Adding Symbol.toPrimitive (2026-12-24, R-PRIM-1) found these, all fixed (`to-primitive`, which fails in both modes on the build before):
- A Symbol in `+`, a template or another operator converted to its internal key, in both engines, where the spec throws a TypeError; so did a Symbol passed to `padStart`, `includes`, `String.raw`, `Symbol.for` and the runtime's other string-taking built-ins, and `toInteger` read one as 0.
- `BigInt()` converted an object with JScript's valueOf and toString rather than through the property layer.

Adding Proxy (2026-12-24, R-PROP-6, R19) found these, all fixed (`proxy`):
- `Object.getOwnPropertyDescriptor` reported every Symbol-keyed property as non-enumerable, so a spread or `Object.assign` from a descriptor's view skipped it.
- `Reflect.get` of a typed array's element with another receiver gave undefined, since it read through the receiver; the element is read from the array that holds it (§10.4.5.5). `Reflect.set` with another receiver stored nothing; the spec defines the property on the receiver (§10.4.5.6).

Planning a host's rewrite (2026-12-24, R7, R11) found these in how programs are loaded, all fixed (`host-check.js`, whose new checks fail on the build before):
- A precompiled module ran its footer's drain inside the import, so the importer's queued jobs ran early, and the import waited for every timer still pending. The footer now leaves the event loop to the outermost program (`endProgram`).
- An interpreted importer read a precompiled module as module source and failed with a ReferenceError. Precompiled files now run natively under either engine.
- Replacing `baseline.loader` did nothing, since imports called the runtime's own copy.
- Code that `runtime.globalEval` ran, such as a `"use es3"` program under `baseline.eval`, saw `baseline` as its `this`, where a Script's is the global object.

Writing a host's console and its AUTO language (2026-12-24) found these, all fixed:
- A label on a `for`-`of`, `for`-`in` or `for await` loop was put on the block the lowering set up around the loop, so compiled output JScript refuses for a `continue` to it, or `for await` lost it. The labels now go onto the native loop (R-FOR-1 … 4; `labeled-loops`).
- The parser refused `continue a` in `a: b: for …`, where the spec puts both labels in the loop's label set (§8.3.3; `labeled-loops`).
- `symbol.toString()` returned the internal key in both engines (R-PROP-7; `symbol-to-string`).
- `Error`, `TypeError` and the other NativeErrors were JScript's, which take (number, description): `new Error(message, { cause })` made the message `"[object Object]"` and no cause. They are the runtime's now (R20; `error-cause`).
- An `await` or `yield` in an object literal after its first property was an internal error ("the printer received a non-ES3 expression: ObjectProperty"): the state-machine pass stored each earlier property whole, as if it were an operand. It now stores the values (R-GEN-3; `object-literal-yield`).

Checking the documents before publishing (2026-12-24, `tests/tools/docs-check.js`, and running the README's examples) found these, fixed:
- `++`, `--` and compound assignment on a private field (`++this.#count`, `this.#n += 1`) failed in compiled code: the object's temp was passed to `privSet` before the read inside its value had set it. The object is now evaluated once, ahead of the read and the write (R-ASSIGN-1; `private-update`).
- Compiled `import.meta` made a new object at each read, from whichever module was being imported at that moment, so `import.meta === import.meta` was false and a function called after its module had finished saw another module's. A module now reads it once as it starts (R-META-1; `import-meta`).

After publishing (2026-12-24), these were found and fixed (`bigint-add`, which fails in both modes on the build before):
- `+` with a BigInt operand gave a wrong value in both engines, because JScript's `+` drops the TypeError the BigInt's valueOf throws. `'total ' + 10n` gave `"total "`, and `10n + 1` gave undefined where the spec throws. `+` now sends a BigInt operand to `runtime.add` (R-PRIM-2).
- A negative BigInt literal (`-5n`) threw, as unary minus on any BigInt does (D5). It is now folded into the literal (R-BIGINT-1).
- `++` and `--` on a private field or a super property holding a string joined "1" to it (`"5"` became `"51"`), because the compound form they borrow converted with `+`'s hint. They convert to a number first now (R-UPDATE-1).
- In compiled code, an arrow at a program's top level read and wrote its own arguments object as `arguments`, where the spec has the global one or a ReferenceError. It now uses the global object (R-ARROW-4; `arguments-top-level` and `arguments-top-level-module`, which fail compiled on the build before). D31 keeps only a sloppy Script's own `var arguments`.
- `class X extends Object` threw a TypeError in both engines: the check for a valid prototype used `instanceof Object`, which Object.prototype is not, and `super()` called JScript's Object, which returned a plain object. Any object now passes, and Object's instance is `this` (R9; `class-extends-object`). Subclassing Array, Date, String, Number and Boolean, which fails for reasons ES3 cannot change, is now stated as D35.
- `Date.parse` and `new Date(string)` were JScript's, which reads none of the Date Time String Format: `Date.parse('2020-02-29')` was NaN. The runtime reads that format first now. An invalid Date's `toString` and the other string methods gave `"NaN"`; they give `"Invalid Date"` (`date-strings`, which fails in both modes on the build before). What stays JScript's is stated as D36 and D37.
- A lone surrogate in a string literal was printed as it is, so `compile.js`, which writes UTF-8, turned it into U+FFFD. The printer escapes it now, and `internal-check` checks that every output is well-formed (`lone-surrogate-literal`).
- Comparing everyday operations with Node found three differences no deviation stated, now D14's null-prototype objects, D38 (an undeclared name in compiled code throws JScript's TypeError) and D39 (JScript's `join` on a string).
- An optional call of a COM method (`fso.FileExists?.(path)`, `dictionary?.Item('a')`) threw in compiled code, which read the method as a value, where the interpreter called it. The chain now calls a host object's method natively, as a plain call does (R-OPT-1; `host-check.js`, two entries).
- `f.apply(self, arrayLike)` threw in compiled code, since JScript's `apply` takes only an Array or an arguments object, where the interpreter made a list from the array-like. The runtime's `Function.prototype.apply` does that in both engines now (`everyday-code`). Probing JScript's own built-ins also found `join(undefined)` (now in D39), the string-to-number difference of D40, and `Math.round`'s, which D40 stated until the repair below.
- An error a program made had JScript's own `number` and `description` as enumerable properties, so `JSON.stringify(new Error('m'))` was `{"number":0,"description":"m"}`, where the spec gives `{}`. The runtime hides both on the errors it makes (R20; `everyday-code`); D2 states the errors JScript throws by itself.
- In compiled code, `new.target` in a superclass's constructor reached through `super()` was undefined, since `runtime.newTarget` took a call for `new` only when the instance's constructor was the function running; an abstract base class's `if(new.target === Base)` could not tell. `super()` now passes its own new.target on, through any number of classes (R9; `new-target-super`, which fails compiled on the build before).
- JScript's `Date.UTC()` with no arguments gave a time in 1900, and one past the time range gave a number; the runtime's gives NaN for both, as TimeClip does (`date-strings`).
- `baseline.eval` refused to call a COM object as a function (`shell.Environment('Process')('PATH')`, a COM object's default method), which compiled code calls natively, as JScript does. The interpreter calls a host object natively too now (`host-check.js`).
- Assigning to a call of a COM object (`dictionary('n') = 4`) threw a TypeError in compiled code without making the call, where the interpreter makes it and throws the ReferenceError (Annex B's web-compatible assignment to a call). JScript calls a COM object's default property only where the call's value is used, and the compiled form discarded it; it is now passed to `invalidTarget`, in every such form (`host-check.js`).
- `baseline.js` declared `getMethod` twice in one scope, so the second silently replaced the first everywhere. The first is gone, and `internal-check` now fails any function declared twice in one scope.

The stress fixtures (2026-12-24), programs written with valid but unlikely code, found these, each now fixed with a fixture of its own in `regressions/` that fails in both modes on the build before:
- `if (x) function f() {}` in sloppy code (§B.3.3) declared `f` nowhere: compiling it crashed, and `baseline.eval` threw a ReferenceError. The parser now gives such a body the block §B.3.3 describes, which the analyzer already handles (`annexb-if-function`).
- `Object.getPrototypeOf` reported Function.prototype for a class with a superclass, and Object.prototype for its prototype object, so a static private field could not be reached through a mixin's class. It also reported Object.prototype for an object made by `Object.create(p)` or `{ __proto__: p }` whenever `p` was not its own constructor's prototype, and `{}` for a null prototype, which sent compiled `super` in such a literal's methods to Object.prototype. The runtime records the prototype wherever it makes such a link (D14; `class-constructor-prototype`, `object-create-prototype`).
- A tagged template's strings were not reported frozen (§13.2.8.4; `template-object-frozen`).
- JScript's `Math.max` and `Math.min` return a single argument unconverted, so `Math.max('5') + 1` was `'51'`, and stop converting at a NaN; its `Math.round` floors x + 0.5, which rounds in the addition, so `Math.round(0.49999999999999994)` was 1 and an odd integer above 2^52 moved to an even one. The runtime repairs all three (`math-max-one-argument`, `math-round-exact`, `math-check.js`; probes `math-max-one-argument`, `math-max-nan`, `math-round-below-half`, `math-round-odd-integer`).
- Two more are stated rather than fixed: a BigInt's explicit `valueOf()` throws, and `Object(1n)` is the BigInt itself (D5).

The speed work (2026-12-25) found these, fixed, each failing on the build before:
- `baseline.packedBytes = false` changed nothing, since a new buffer read the runtime's own copy of the switch; `binary-check.js` had checked the packed layout twice.
- `Object.getPrototypeOf` on a built-in iterator (an array's, a string's, a Map's or Set's, `matchAll`'s, a helper's, `Iterator.from`'s wrapper) gave a plain object instead of its kind's prototype, which has no `constructor` of its own to name it (D14). Those prototypes also had an own property named `undefined`, holding the link to Iterator.prototype that `Object.getPrototypeOf` should have reported: the key the runtime records a prototype under was set after they were made, while the file loads (`iterator-prototypes`).
- In compiled code, a sloppy function's `arguments` was not iterable (`[...arguments]` threw "object is not iterable"), since it is JScript's own object, which has no Symbol.iterator. GetIterator now takes such an object as the spec's, with `Array.prototype.values` (D41; `arguments-iterable`).
- A COM collection was not iterable: `for…of`, spread and destructuring over a folder's `Files` threw "object is not iterable", and `Array.from` of one gave `[]`, so scripts wrapped collections in a generator of their own. Every iteration now finds a collection's method where it looks for `Symbol.iterator`, walking one `Enumerator` (D42; `host-check.js`). `Array.from` also read `Symbol.iterator` twice, once itself and again in GetIterator, so a getter there ran twice; it now iterates with the method it read (§23.1.2.1).

Building the crypto folder (2026-12-26) found one, fixed with a fixture that fails in both modes on the build before: `Object.defineProperty` read an `enumerable` its descriptor left out as `false`, so redefining an enumerable property's value hid it, `{ enumerable: true }` never showed a hidden property (a class's methods and accessors among them) again, and a descriptor with neither a value nor an accessor made no property. It now keeps the property's own enumerability for a field left out, as ValidateAndApplyPropertyDescriptor does (§10.1.6.3), false only for a new property, and such a descriptor makes a property that holds `undefined` (`define-property-attributes`).

Running the proposals' vanilla equivalents (2026-12-24) found one more: `Object.defineProperty` threw for every descriptor on the WSH global object, where D3 refuses only accessors, so the common `Object.defineProperty(globalThis, name, { value, … })` failed; and it let a Symbol or a BigInt through as a target. A data descriptor on a host object is now an assignment, and any non-object is refused (`define-global-data`, which fails in both modes on the build before).

The on-hold round (2027-01-01) found these, fixed, each failing on the build before:
- The matcher's case-insensitive matching used JScript's case mapping, which predates many letters and pairs a few otherwise: `/σ/i` missed `ς`, `/ș/i` missed `Ș`, `/ɘ/i` matched `Ǝ`, no astral letter folded under `u`, and a backreference under `u` compared code units. The matcher now reads Unicode 17.0 tables, and a backreference compares code points (R13; `regex-engine`, `case-check`, `regex-icase-final-sigma`).
- A sloppy Script's own top-level `arguments` went wrong in compiled code (D31): its arrows read their own arguments object, `delete arguments` removed it, `'arguments' in globalThis` was false, and a function of that name threw when called. It is now the global object's property throughout the Script (R-GLOBAL-2; `arguments-script-var`, `arguments-script-function`, `arguments-script-let`, `eval-arguments-write`).
- A regex literal the matcher cannot run yet (a `\q{…}` in a `v` class) raised its UnsupportedError without the literal's line and column, so xscript's pointer could not show it: the feature check tested the error with `instanceof UnsupportedError`, which never holds, since baseline's error types make native Errors with their own names. It tests the name now (`xscript-check`).
- `regex-check` on new seeds found a JScript quirk in patterns that had run natively: a part that can match empty and holds a positive lookahead, repeated a fixed two or more times, fails the whole match when a pass matches empty (`/a(?:(?=c)){2}/` on `"ac"` gives null, where the spec gives `a`). Such a pattern runs on the matcher now, as one holding an anchor already did (R13; `regex-native`, `regex-lookahead-repeat`).

---

## 10. Open obligations

What this document does not establish, so that nothing above is read as more than it is:

1. **The shared parts are tested, not proved.** The front end and the runtime (F1–F4, R1–R20) are shared by both engines, so T2 cannot see their defects. Their evidence is the comparison with Node in §9.
2. **Hand-written, not machine-checked.** A machine-checked proof would need a formal model of the source semantics, which is out of scope.
3. **Built-ins (D8).** `COVERAGE.md` maps every built-in the runtime installs to its evidence: the passing fixtures that call it, in both modes, and the checks that go further (`normalize-check.js`, `math-check.js`). A row shows that the built-in ran inside a correct program, not that every input gives the right result. Built-ins JScript provides itself are not listed; their known defects are repaired (`jscript-quirks.js`) or stated (D12, D29).
4. **The engine.** JScript is assumed to run ES3 as the probes measured (`CONTRACT.md` §7, assumption 2).
