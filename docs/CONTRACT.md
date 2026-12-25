# baseline Contract

This document defines what "correct" means for `baseline`. `PROOF.md` argues that the code meets it; the tests under `tests/` check that the code and the argument agree. `GRAMMAR.md` defines the input and output languages; `STYLEGUIDE.md` defines how the code is written.

---

## 1. Terms

- **ESX** — modern ECMAScript: ECMA-262 16th edition (ES2025), with Annex B.
- **The additions** — the TC39 proposals baseline supports and the forms baseline adds of its own (`GRAMMAR.md` §5–§6). They are not part of ESX.
- **Source semantics** — the meaning a program has: ECMA-262's for its ESX, the proposals' and `GRAMMAR.md`'s for the additions, and the semantics of the file's flags (§4 below).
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
- running the code under JScript behaves as `source` does under source semantics, except for the deviations in §6.

**G3 — Correct evaluation.** `baseline.eval(source, options)` behaves as `source` does under source semantics, except for the deviations in §6.

**G4 — Correct pass-through.** When a file passes the `"use es3"` check, running it natively under JScript behaves as it does under source semantics, except for the deviations in §6.

`baseline.InternalError` is not one of the outcomes: the proof's claim is that it is unreachable, and the tests try to reach it.

`PROOF.md` proves G2 in two steps, so the two engines check each other:
- **T1:** `baseline.eval` matches source semantics, shown rule by rule against spec sections.
- **T2:** compiled output under JScript matches `baseline.eval`, shown one lowering rule at a time.

---

## 3. Errors

| Error | Raised when | Raised by |
|---|---|---|
| `SyntaxError` | the input is neither ESX nor one of the additions, breaks an early-error rule, or has a misplaced, misspelled, unknown, or contradictory flag | lexer, parser |
| `TypeError` | `source` is not a string; an option is unknown or has the wrong type; a caller option contradicts a file flag; `baseline.eval` is given a file that says `"ban eval"` | orchestration |
| `baseline.UnsupportedError` | the input is valid but asks for something the ES3 target cannot express (§5) | feature check, before lowering |
| `baseline.InternalError` | a compiler invariant failed — always a bug in baseline | any stage |

The first three are **input errors**: each carries `line`, `column`, and `source` (the offending text) where a position applies. No input error is ever raised after lowering or evaluation starts: the feature check (§5) runs first. There are two exceptions, both source text that a running program supplies:
- a module that a running program imports, which is parsed and checked when the import runs, so its input error arrives then, at the import;
- the text given to `Function`, which is parsed and checked when `Function` is called, so its input error is thrown by that call, as the spec's SyntaxError is.

Errors thrown **by the user's program** while it runs are not baseline errors. They are part of the program's observable behavior and must match source semantics like any other result.

---

## 4. Flags and options

Flags are directive strings at the top of a file (`GRAMMAR.md` §4). The same names can be passed by the caller as `{ use: [...], ban: [...] }`.

| Flag | Default | Meaning |
|---|---|---|
| `"use strict"` | off (classes and Modules are always strict) | strict mode, as the spec defines it. JScript ignores strict mode, so baseline implements its observable effects itself. |
| `"use module"` | chosen by `GRAMMAR.md` §3 | parse with the `Module` goal |
| `"use es3"` | off | the file claims to be plain ES3, with nothing newer and none of the additions. baseline checks the claim (§4.1); if it holds, `baseline()` returns the source unchanged and `baseline.eval` runs it natively. |
| `"ban eval"` | allowed | `baseline.eval` refuses the file with a `TypeError`; only `baseline()` may process it |
| `"use proposals"` / `"ban proposals"` | allowed | allow or forbid the additions: every feature whose edition is *proposal* or *baseline* in `GRAMMAR.md` §9 |
| `"ban bloat"` | allowed | forbid the features whose lowering rewrites a whole function body or class, the biggest growth in output: generators, async functions (with async generators, `await` and `for await`) and decorators (`GRAMMAR.md` §9) |
| `"ban headers"` | headers on | no `@baseline` header and no footer |
| `"ban assists"` | assists on | remove the checks compiled code makes by default where JScript would otherwise go wrong silently: the `this[key]` fallback, without which the `this` JScript boxes from a string reads `undefined` at its indices (D29, R-PROP-5); the Symbol.toPrimitive check at each operator, without which an operand converts natively, with valueOf and toString (D33, R-PRIM-1), and `+` with a BigInt gives a wrong value instead of a TypeError (D5, R-PRIM-2); the proxy check at each member read, write, `in` and `delete`, without which compiled code sees a proxy's empty shell (D34, R-PROP-6); and the check at each read of `toString`, without which a Symbol's `toString()` gives its internal key (D1, R-PROP-7). `baseline.eval` keeps them all. |
| `"use nanish"` | off | `??`, `??=` and `?.` treat `NaN` like `null` and `undefined`. A non-spec dialect, so it is opt-in. |
| `"use globals"` | off | a compiled Script's top-level declarations (`var`, functions, and the lexical ones, D22) are created as properties of the global object before it runs, instead of as variables of the code around it. This restores Script semantics for hosts that evaluate compiled code inside a function (a REPL helper, a script loader); names the host function declares itself still shadow globals. `baseline.eval` already gives Scripts these semantics, so there it changes nothing. A SyntaxError in a Module, whose declarations are its own, and beside `"use es3"`, whose file is passed through unchanged. |

- **Combining:** caller options and file flags combine as a union. If they contradict each other (one says `use`, the other `ban`), that is a `TypeError` naming both.
- **`path`:** a third option, `{ path: "C:\\…\\main.js" }`, says where the source was read from. `baseline.eval` resolves a module's relative imports, and `import.meta.url`, against it; a module evaluated with a path joins the module registry, so a cycle back to it finds it.
- **Unknown names:** an unknown flag is a `SyntaxError` in a file and a `TypeError` in the caller's options, and so is an unknown option. Features are banned only in groups (`"ban bloat"`, `"ban proposals"`, `"use es3"`), never one feature tag at a time.
- **Verification:** a flag may restrict what baseline does, or claim something about the file. baseline checks every claim. A flag can never make baseline skip a check that §2 depends on.

### 4.1 The `"use es3"` check
The file must parse under the ES3 target grammar, and must also:
- contain none of the JScript hazards in `GRAMMAR.md` §10 (named function expressions, functions declared in blocks, trailing commas, reserved-word property names, `\v`, comments starting with `@`);
- not reference a `catch` parameter's name anywhere else in the enclosing function;
- not contain `"use strict"` anywhere, because JScript would ignore it.

A full parse is required. A token scan cannot see ESX syntax built from ES3 tokens (`{a}`, `for (x of y)`, `var [a] = b`), and JScript's own parser accepts code it runs differently from the spec.

---

## 5. What raises `baseline.UnsupportedError`

These are valid ESX that the ES3 target cannot express faithfully. Each is found by the feature check (`checkSupported`) before lowering or evaluation starts. An entry leaves the list when a faithful lowering is found. The list never grows silently: adding an entry is a change to this contract.

| Feature | Engines | Why |
|---|---|---|
| `with` statements | compiled | identifier lookup through `with` bypasses the property layer (§6 D1). `baseline.eval` runs them, with object environments (§9.1.1.2). |
| Direct `eval(…)` | compiled | the evaluated string would need compiling against the caller's renamed bindings. Indirect eval in compiled code is JScript's own (D23), and `new Function` compiles its text at global scope (§8). `baseline.eval` runs a direct eval in the caller's scope, and an indirect one in the global scope (§19.2.1.1). |
| Top-level `await` | compiled; under `baseline.eval`, a module that another module imports | a compiled program, and an import, run to the end synchronously. Under `baseline.eval` the entry module may await; then `baseline.eval` returns a promise. |
| Strings in `v`-flag classes (`\q{…}`) and the properties of strings (`\p{RGI_Emoji}` and the other six of Table 71) | both | The runtime's matcher (R-REGEX-2) matches one code point per class. Every other flag and pattern feature of §22.2 runs on it, property escapes included (from tables of Node's Unicode data, written by `tests/tools/unicode-tables.js`). A literal is refused by the feature check; `new RegExp(…)` with one throws the UnsupportedError when it is called. |

---

## 6. Deviations

The only ways in which compiled code (**C**), `baseline.eval` (**E**), or native and `"use es3"` code (**N**) may behave differently from source semantics. The engines column says where each applies.

| ID | Engines | Deviation | Cause |
|---|---|---|---|
| D1 | C E | Accessors (getters and setters) and Symbol-keyed properties work only through baseline's code. Native code reading such a property sees the accessor marker object, or the Symbol's internal key string. Native code that converts a Symbol to a string, JScript's own built-ins included (`[symbol].join()`), gets the same key. baseline's code reads a Symbol's `toString` as Symbol.prototype.toString (R-PROP-7), except a compiled read by a key held in a variable (`symbol[name]()`), and every compiled read under `"ban assists"`. | ES3 has no accessor properties. They are emulated by the property layer, which only compiled and interpreted code go through. A Symbol is an object whose `toString`, as native code sees it, returns its key, so that native property access with a Symbol works. |
| D2 | C E | Non-enumerable properties (class methods, Symbol-keyed properties, runtime-installed built-ins, `name`) are hidden from baseline's `for`-`in` and from the runtime's `Object.keys`, `JSON.stringify`, etc., but not from native `for`-`in`. JScript gives each error object its own `number` and `description`; the runtime hides them on the errors a program and the runtime make, but an error JScript throws by itself (calling `undefined`, a failing COM call) shows them to `Object.keys` and `JSON.stringify`. | ES3 cannot mark a property non-enumerable. |
| D3 | C E | `Object.defineProperty` with a getter or setter on a host object — any COM object, or the WSH global object — throws a `TypeError`. A data descriptor there is an assignment of its value, so `Object.defineProperty(globalThis, 'name', { value })` defines a global, without the attributes (D27); a COM object that takes no new properties refuses it with its own error. | Host objects are not `instanceof Object`, so the property layer must leave them alone (`com-guard.js`). |
| D4 | C | Getters or setters defined on `String.prototype`, `Number.prototype` or `Boolean.prototype` are not seen when compiled code reads through a primitive value; it reads the marker. | Compiled reads on primitives take the native path, which keeps the property layer cheap. ES2025 defines no such accessors itself. The interpreter reads them through the layer. |
| D5 | C E | Arithmetic and comparison operators applied to BigInt values throw a `TypeError`, for two BigInts as for a BigInt beside a Number: `10n + 5n`, `10n * 2n`, `10n < 5n`, `10n == 10`, and unary `-` on a BigInt value. `+` with a string works as the spec says (`'total ' + 10n` is `"total 10"`), and so does a negative literal (`-10n`). `===` and `!==` compare BigInts by value. BigInt literals, `BigInt()`, `BigInt.asIntN` / `asUintN` and the BigInt methods work, and `typeof` reports `'bigint'`. `BigInt.asUintN` of a negative value refuses a width above 2^20 bits with a `RangeError` (the result would have that many digits); V8 allows up to 2^30. Under `"ban assists"`, compiled `+` with a BigInt gives a wrong value instead of the error. A BigInt is an object at run time, so `0n` is true where a condition tests it: `if(0n)`, `!0n`, `0n || x` and `Boolean(0n)` treat it as true, where the spec makes it false. For the same reason `Object(1n)` is the BigInt itself (`typeof` gives `'bigint'`, not `'object'`), and calling its `valueOf()` throws the operators' TypeError. | Supporting the operators would mean rewriting every arithmetic operator in every file, and every test of a condition. `+` alone is checked, where an operand may be an object (R-PRIM-2), since JScript's `+` drops the TypeError a BigInt's conversion throws. |
| D6 | N | Native code's `typeof` reports Symbols and BigInts as `'object'`. | They are runtime objects. baseline's `typeof` reports them correctly. |
| D7 | C E | `Function.prototype.toString` shows the generated code, or for an interpreted function its forwarding stub. | — |
| D8 | C E N | Built-ins the runtime does not provide keep JScript's behavior, or are absent. Measured 2026-12-23 against every ES2025 member Node has on the standard objects, the absent ones are: `Object.setPrototypeOf` and `__proto__` (D14); the Annex B `__defineGetter__` family (a new `Object.prototype` property would show up in every native `for`-`in`). `Symbol.species` getters exist; the binary data methods construct through them, the runtime's Array, Map, Set, Promise and RegExp methods construct their results directly, so `P.resolve(1)` for `class P extends Promise` is a Promise, not a `P`. | An ES3 object cannot change its prototype. |
| D9 | N | In `"use es3"` files, `s[i]` on a string gives `undefined`. | `string-index` in `jscript-quirks.js`. It is native syntax, so no polyfill can repair it, and it cannot be detected statically. |
| D10 | N | `for`-`in` key order in native code is JScript's. | baseline's `for`-`in` goes through the runtime, which uses the spec's order. JScript's own order has not been measured yet. |
| D11 | C E N | Converting a number to a string can give a different last digit than the spec's shortest form (`1.8210604786872863` where the spec says `…864`). The value always reads back identically. | JScript's own number-to-string conversion, measured by `tests/probes/numbers.js` (110 of 425 cases differ in text, none in value). Implicit conversions (`"" + n`) are native and cannot be replaced. |
| D12 | C E N | **N:** native code's regular expressions run on JScript's engine: a capture group that did not take part in a match is `""` instead of `undefined`, a group inside a repeated part keeps its capture from an earlier repetition, and an empty global match moves `lastIndex` on. **C E:** baseline's regular expressions follow §22.2, except that (a) case-insensitive matching uses JScript's case mapping of single code units plus the CaseFolding.txt entries it lacks, so astral letters do not fold; (b) `global`, `ignoreCase`, `multiline` and `source` of an engine RegExp read `RegExp.prototype`'s values when native code reads them, or when compiled code reads them with a computed key; (c) `Symbol.split` and `Symbol.matchAll` construct from `%RegExp%`, not from the species constructor, as the runtime's other RegExp methods do (D8). | `regex-unmatched-group`, `regex-quantified-group-reset` and `regex-empty-lastIndex` in `jscript-quirks.js`. A pattern JScript runs as the spec does stays native (R-REGEX-1). Any other runs on the runtime's matcher (R-REGEX-2). JScript's `RegExp.prototype` holds those four properties read-only, so no object that inherits it can have them, and compiled `.global`-style reads go through `runtime.regexField` (R-PROP-4). |
| D13 | C E | In a strict function, a `this` that is the global object reads as `undefined`, even when passed explicitly (`f.call(globalThis)`); a String object JScript made reads as its string, even when passed explicitly (`f.call(Object('ab'))`, D29); a number or boolean `this` arrives boxed. In compiled code, methods, getters and setters read `this` as JScript passes it: the global object for a plain call, and any primitive boxed. Under `baseline.eval` this happens only when native code calls an interpreted function, and then to every strict function, methods included: interpreted calls (including `.call` / `.apply`) pass `this` exactly. Built-in methods the runtime installs also receive a primitive `this` boxed, so one that returns its receiver (`Iterator.prototype[Symbol.iterator].call(5)`) returns the wrapper object. | JScript runs everything sloppy: a plain call passes the global object, and primitives are boxed. baseline can only recognize the global object, and the String objects it did not make itself (`strictThis`, R-STRICT-1). |
| D14 | C E | `Object.getPrototypeOf` answers from the object's `constructor.prototype`, unless the runtime recorded the object's prototype, which it does wherever it made the link and the constructor cannot name it: the typed array prototypes and constructors, a class with a superclass and its prototype, and an object made by `Object.create` or a `{ __proto__: p }` literal whose `p` is not its own constructor's prototype (`p` null included). `isPrototypeOf` is JScript's own and walks the native chain, where a class constructor inherits Function.prototype (D17). `Object.setPrototypeOf` is not provided; `Reflect.setPrototypeOf` returns true only when the prototype would not change. `Reflect.construct(F, args, newTarget)` with a `newTarget` other than `F` calls `F` on an object made from `newTarget.prototype`, which a class constructor `F` refuses with a TypeError. An object with a null prototype (`Object.create(null)`, `{ __proto__: null }`) still inherits Object.prototype's members through native lookup: `'toString' in o` is true and `o.toString` is a function, though `Object.keys`, for-in and JSON see none of them. A generator, async or async generator function is a JScript function: its prototype is Function.prototype, its `constructor` is `Function`, and `Object.prototype.toString` gives `[object Function]`, where the spec has %GeneratorFunction% and its kin. | ES3 has no access to [[Prototype]], and every object JScript makes inherits Object.prototype. The runtime can record only the links it makes itself. |
| D15 | C E | `Object.prototype.toString.call(null)` and `.call(undefined)` give `"[object Object]"`. | JScript passes the global object for both, so the repaired toString cannot tell them apart (`toString-null`). |
| D16 | C | When assigning one element of an array destructuring pattern throws, the iterator is not closed. | The pattern is lowered to one expression, and ES3 has no try/catch inside an expression. Normal completion and break/return in for-of still close it. The interpreter closes it. |
| D17 | C E | A subclass copies the superclass's static properties when the class is defined, so statics added to the superclass later are not inherited. | ES3 cannot make one function inherit from another. |
| D18 | C | Reading an imported binding before its module has initialized it gives `undefined` rather than a ReferenceError. | Compiled exports are accessors defined at module start, without a TDZ check. The interpreter's exports read the module's own bindings, TDZ included. |
| D19 | — | *Closed 2026-12-23.* Every anonymous function has its own `name` `""`, and a class field under a computed key names the anonymous function it holds. | Arrows, generators and async functions get the name from the runtime wrapper that already makes them; a plain function expression costs one `runtime.named` call. |
| D20 | C E | When native code calls a function with a `this` that is an instance of that function, the call is taken for `new`: compiled `new.target` reads the function, and an interpreted class constructor runs instead of throwing. | ES3 cannot tell a `new` call from a plain one; a fresh instance is the sign both engines use (`runtime.newTarget`, `callFromHost`). Calls the interpreter makes itself always know which they are. |
| D21 | E | A `"use es3"` file that `baseline.eval` runs natively keeps its top-level `var` and function declarations to itself: they do not become properties of the global object. | JScript's eval runs in its caller's scope even when called indirectly (`eval-scope` in `jscript-quirks.js`), so native code can only be run inside a function made by `new Function` (`runtime.globalEval`). Compiled modules run there too, which suits them, since a module's declarations are its own. |
| D22 | C | A Script's top-level `let`, `const` and `class` bindings are variables of the global code, so other scripts and native code see them as global properties. | They are lowered to `var` (R-BLOCK-1). The interpreter keeps them in the realm's declarative environment (§9.1.1.4), shared by the Scripts it runs, as the spec does. |
| D23 | C | Indirect `eval` in compiled code is JScript's: it accepts ES3 source only, and runs in the calling function's scope. | The runtime does not replace the global `eval`: native code relies on JScript's eval, for example to load scripts into the global scope. Under `baseline.eval`, an indirect eval is interpreted as eval code (§19.2.1.1). `Function` is replaced (§8): it compiles its text, and under `baseline.eval` interprets it. |
| D24 | — | *Closed 2026-12-23.* A sloppy direct eval whose `var` would hoist over a like-named lexical binding is a SyntaxError (§19.2.1.3 step 3), with the catch-parameter exemption of §B.3.4; an Annex B function there stays in its block (§B.3.2.3). | — |
| D25 | — | *Closed 2026-12-24.* In a function whose parameters have default values or patterns, a body `var` that repeats the name of a parameter is a binding of its own, which starts as a copy of the parameter (§10.2.11 step 28), and a body function of that name starts as the function; closures in the parameters keep the parameter (`parameter-environment`). Other names the parameters use resolve outward, even when the body declares them (`parameter-scope`). | Compiled code renames the body's binding and copies the parameter into it once the parameters are bound (R-FN-4). |
| D26 | C E | Each `Map` and `Set` has an own, non-enumerable `size` data property, kept in step with its contents, besides the `size` getter on its prototype. So `hasOwnProperty('size')` is true, and assigning to `size` changes what it reads. | Native code reads a getter as its marker (D1), and native code commonly reads `.size`. |
| D28 | C E | `typeof` of a host value that JScript types `'unknown'` (a COM method) is `'unknown'`, where the spec's table gives `'function'` for a callable object (§13.5.3.1). | Scripts written for WSH test for `'unknown'`, and JScript's own `typeof` answers it (`typeof-unknown`), so baseline keeps it. Compiled `typeof object.member` asks the runtime (`typeOfMember`), since a COM method may only be the direct operand of `typeof`. |
| D27 | C E | The `writable` and `configurable` attributes are not enforced. Properties the spec makes read-only (a built-in prototype's `Symbol.toStringTag`, a function's `name`, a class's `prototype`) can be assigned and deleted, and `Object.getOwnPropertyDescriptor` reports every data property as writable and configurable, except a String object's characters and `length`. `Object.freeze`, `seal` and `preventExtensions` record the level asked for, which `isFrozen`, `isSealed` and `isExtensible` report, but writes, additions and deletions still succeed. | ES3 has no attributes on user properties. Enforcing them would need a check on every property write and delete, which the property layer keeps off the fast path. |
| D29 | C E N | A String object that JScript makes itself has no index properties, where the spec gives it one per character (§10.4.3): `Object('ab')`, and the `this` JScript boxes a string in for a sloppy function, a method, a getter or a setter. On such an object, compiled reads other than `this[key]` give `undefined` at its indices (`Object('ab')[0]`, `const self = this; self[0]`), and so does native code; `0 in this` is false in both engines. `new String(…)` gives every character an index property, which every engine sees (`string-objects`); those can be assigned and deleted (D27). The runtime's built-ins see the characters of any String object (`Object.keys` / `values` / `entries`, `getOwnPropertyDescriptor`, `hasOwn`, `Object.assign`, spread, `String.raw`, the array methods), and so do `baseline.eval`'s member reads (`object-members`). Under `"ban assists"`, compiled `this[key]` reads `undefined` at those indices too, where `baseline.eval` still reads the character. | JScript's `Object()` and its boxing cannot be replaced. The global `String` is the runtime's, and fills each object it makes (§8); a compiled `this[key]` that finds nothing asks the runtime (R-PROP-5). Any other compiled read would need a String check, and `in` is native in the property layer (§8). |
| D30 | C E N | A typed array's elements are own properties that each hold the shared marker for their index (§8), so reads and writes reach the buffer through the property layer. Where the spec's integer-indexed object does something no ordinary property can, it differs: a write to an index that is not valid (`ta[10] = 1`, `ta[-1] = 1`, `ta['1.5'] = 1`) creates an ordinary property instead of being ignored; a read of such a key looks along the prototype chain instead of giving undefined; `delete ta[0]` removes the element instead of returning false; native code reads the markers instead of the values; and a constructor does not inherit from `%TypedArray%` but holds its functions (as D17). `Reflect` and the descriptor functions follow the spec (`typed-arrays`). Making a typed array, or resizing its buffer, sets one property per element. | ES3 has no integer-indexed exotic objects. The markers work because the property layer already checks the value it reads; a key with no property holds no marker to check. `delete` and `in` are native (§8). |
| D31 | C | In a sloppy Script that declares `arguments` at its top level (`var arguments`), an arrow function there reads and writes its own arguments object instead of that variable. An undeclared `arguments` in an arrow at a program's top level is the global object's property, or a ReferenceError, as the spec says (R-ARROW-4; `arguments-top-level`, `arguments-top-level-module`). Inside any function, arrows read the enclosing function's object or the closer binding, as the spec does (`arguments-bindings`). | An arrow compiles to an ES3 function, which has an arguments object. Inside a function the lowering aliases the enclosing one's (R-ARROW-2) and renames bindings of the name (R-FN-5). A top-level binding keeps its name so other scripts see it (D22), and in code that JScript evaluates with `eval`, a top-level `var arguments` is not on the global object while that code runs (measured 2026-12-24), so the runtime cannot read it there. Strict code cannot declare the name at all. |
| D32 | C E | A strict function's `caller` and `arguments` properties are read, where the spec throws a TypeError (§10.2.4 AddRestrictedFunctionProperties). Compiled code reads JScript's values (the calling function, the arguments object); `baseline.eval` reads its functions' (`null`). A strict function's `arguments.callee` throws in both engines. | JScript gives every function its own read-only `caller` and `arguments`, which no assignment or accessor can replace (`function-caller-readonly`). |
| D33 | C E N | `Symbol.toPrimitive` is honored by the operators, template literals, `String`, `Number`, `Date`, `Symbol` and `BigInt`, and the built-ins the runtime installs (`to-primitive`). These convert an object natively instead, with valueOf and toString: a computed property key in compiled code (`o[k]`, `k in o`); JScript's own built-ins, such as `charAt`, `indexOf` and the other String methods it provides, `Array.prototype.join` and `sort`, the Math functions, `isNaN`, `isFinite`, `parseFloat` and `Date.UTC`; and native code. Under `"ban assists"`, compiled operators convert natively too, where `baseline.eval`'s still honor it. | JScript's own conversions call valueOf and toString. A check costs a test at every site; the runtime makes it where an operator meets an operand it cannot prove primitive (R-PRIM-1), and in its own conversions, but not at property keys, the hottest path, nor inside JScript's built-ins. |
| D34 | C E N | A proxy is a shell: an object, or for a callable target a function, that holds nothing of its own. Compiled code, `baseline.eval` and the runtime's built-ins reach its traps (`proxy`), with these limits. Native code and JScript's own built-ins see the shell: `Object.prototype.hasOwnProperty`, `propertyIsEnumerable` and `isPrototypeOf`, JScript's String and Array methods, and native `for`-`in`. An object proxy's `toString` and `valueOf` read as functions that forward to the get trap when called, so JScript's own conversions work; a compiled write of either lands on the shell. A function proxy's `length` is its target's when the proxy is made, and `call`, `apply`, `bind` and its other inherited names are read without the get trap. A name added to `Object.prototype` after the latest proxy was made is read without the trap. `Proxy.prototype` reads as undefined, but `'prototype' in Proxy` is true. The invariants (§10.5) are checked against the descriptors the runtime reports, which D27 makes writable and configurable. Under `"ban assists"`, compiled member access sees the shell, and a proxy is reached only through `Reflect`, Object's functions, the other built-ins and `baseline.eval`. | An ES3 object cannot intercept access to a key it does not hold, so a read or write that finds nothing checks for the shell's hidden record (R-PROP-6); a key the shell would inherit from Object.prototype holds a marker on the shell's prototype instead. Native code makes no such check, and JScript's function `length` is read-only. |
| D35 | C E | A class that extends `Array` throws a `TypeError` when its constructor calls `super()`. One that extends `Date`, `String`, `Number` or `Boolean` makes an ordinary object that inherits the prototype, so the methods it inherits throw a `TypeError` (`'this' is not a Date object`). Classes that extend `Object`, `RegExp`, `Map`, `Set`, `Error`, `Promise` (D8), `ArrayBuffer`, the typed arrays or the program's own classes work. | JScript's Array, Date and wrapper methods check that the object is one JScript made as such, and ES3 can neither make one with another prototype nor give an ordinary object their internal state. |
| D36 | C E N | A valid Date's `toString`, `toDateString` and `toTimeString` give JScript's form (`Sat Feb 29 12:30:00 MST 2020`), where the spec's is `Sat Feb 29 2020 12:30:00 GMT-0700`. An invalid Date's string methods give `"Invalid Date"`, and `Date.parse` and `new Date(string)` read the spec's Date Time String Format (§21.4.1.32) before JScript's own formats, which the spec leaves to the implementation (`date-strings`). | JScript's methods write the form; the runtime repairs only what a program is likely to test, an invalid Date, and leaves the text of valid ones to JScript. `toISOString` gives the standard form. |
| D37 | C E N | `toUpperCase`, `toLowerCase` and their locale forms are JScript's: each code unit maps on its own, so the special casings of Unicode's SpecialCasing.txt (`'ß'.toUpperCase()` is `'ß'`, not `'SS'`) and the letters outside the Basic Multilingual Plane are left as they are. | JScript's own methods, which the runtime does not replace. |
| D38 | C | Reading or calling a name that no scope declares, when the global object has no property of that name, throws JScript's TypeError (`'x' is undefined`) instead of a ReferenceError. `typeof x` gives `'undefined'`, as the spec says, and `baseline.eval` throws the ReferenceError. | Compiled code reads a global name natively, the fast path for `Math`, `WScript` and every other global; a check at each such read would cost a test per read. |
| D39 | C E N | JScript's own `Array.prototype.join` and `toLocaleString` throw a TypeError when `this` is a string (`Array.prototype.join.call('abc', '-')`), and `join(undefined)` joins with `"undefined"` where the spec joins with `","`. The array methods the runtime installs (`map`, `filter`, `includes`, `at`, …) treat a string as the spec does, as do `slice`, `concat` and the other JScript methods. | JScript's methods, which the runtime does not replace, since `join` sits on the hot path of string building. |
| D40 | C E N | Converting a string to a number reads JScript's grammar, which predates ES2015's binary and octal forms: `Number('0b101')` and `+'0o17'` are NaN, where the spec gives 5 and 15 (`0x` works). | JScript's own conversion, which every operator makes natively. |

These are **not** deviations, because the spec allows them: weak collections (`WeakMap`, `WeakSet`) never release their targets, since the spec never requires garbage collection. JScript's decimal Number-to-String sometimes ends in a different last digit than Node's (`15.807400226593017` where V8 writes `…018`; 5 of 86 random doubles in one sample). Both round-trip to the same Number, and §6.1.6.1.20 step 5 leaves that digit open; choosing the closest is only the recommendation of its NOTE 2, which V8 follows. Conversions in operators are native, so `toString(10)` stays native too. `Atomics.wait` throws a TypeError: there is one agent, it cannot suspend, and §25.4.3.14 (DoWait) throws for such an agent before it compares the value. A host where the main thread may block, as Node's may, answers `"not-equal"` or `"timed-out"` instead; `Atomics.waitAsync` works here, woken by `notify` or its timeout.

---

## 7. Assumptions

`PROOF.md` relies on these. Breaking one voids the guarantee for the program that breaks it.

1. **Load order:** `baseline.js` loads before every other script in the process, so every later script sees its globals, and no earlier polyfill keeps stale versions of them (an earlier `Symbol` polyfill would leave old `Symbol.iterator` keys behind).
2. **Engine:** the JScript engine is the one measured here (version string `11.0.16384`). Re-run `tests/probes/` on any other engine before trusting the guarantee there.
3. **Untouched internals:** user code does not modify the `baseline` global, the property layer's markers, or the internal keys the runtime stores on objects. It also does not replace the ES3 built-ins baseline captures when it loads.
4. **Unedited output:** compiled output runs as baseline produced it.
5. **Resources:** the program does not run out of stack or memory. Both engines can do so at different depths. The interpreter uses a few host stack frames per call of an interpreted function and none for nesting inside one call.

---

## 8. Runtime and property layer

- **Spec'd globals** are installed unconditionally when `baseline.js` loads, replacing any earlier versions a host or polyfill library installed:
  - `Symbol` and the well-known symbols
  - `Promise` and its job queue
  - `Iterator` and its helpers, with every built-in iterator (arrays, strings, `arguments`, `Map`, `Set`, generators) inheriting `Iterator.prototype`
  - `Map`, `Set` (with the set methods), the weak collections, `WeakRef` and `FinalizationRegistry`
  - `DisposableStack` and `AsyncDisposableStack`
  - property-descriptor functions backed by the property layer
  - `Error` and the NativeErrors (`TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `EvalError`, `URIError`), which take `(message, options)` and install a cause (§20.5.1.1, §20.5.8.1) where JScript's take `(number, description)`; each makes JScript's own error object, so the errors the engine throws share their prototypes (R20)
  - `Error` subclasses, including `AggregateError` and `SuppressedError`, and the spec's `Error.prototype.toString`
  - `Function`, which compiles its text as `baseline()` does (CreateDynamicFunction, §20.2.1.1.1). The runtime keeps JScript's own `Function` for itself; native code that needs JScript's should capture it before `baseline.js` loads.
  - `Function.prototype.apply` (§20.2.3.1), which takes its arguments from any array-like, where JScript's own takes only an Array or an arguments object
  - `Proxy` and `Proxy.revocable` (§28.2), with every trap and invariant of §10.5; `Reflect`, Object's functions, `Array.isArray`, `instanceof`, JSON, spread and `for`-`in` go through the traps (D34)
  - `Symbol.toPrimitive`, with `Date.prototype[Symbol.toPrimitive]` and `Symbol.prototype[Symbol.toPrimitive]`, which every operator, template and conversion the runtime makes honors (R-PRIM-1; D33 lists where JScript's own conversions run instead)
  - `Number` (§21.1.1.1) and `Date` (§21.4.2.1), which convert their arguments through Symbol.toPrimitive, and in `Number`'s case a BigInt to the nearest Number; `new` makes JScript's Number and Date objects, and the prototypes stay JScript's own
  - `Date.UTC` (§21.4.3.4), which clips its result to the time value range, as JScript's does not
  - `Date.parse` (§21.4.3.2), which `new Date(string)` shares: the Date Time String Format, then JScript's own formats; and an invalid Date's `toString`, `toDateString`, `toTimeString` and locale strings, which give `"Invalid Date"` (D36)
  - `String` (§22.1.1.1): `new String(…)` gives each character an index property and a hidden mark (§10.4.3; D29), and a call converts a Symbol to its descriptive string. `String.prototype` stays JScript's own object, and the runtime keeps JScript's `String` for its own conversions.
  - `RegExp` (§22.2.4.1) with `RegExp.escape`, `RegExp.prototype`'s `exec`, `test`, `toString`, the flag getters and the `Symbol.match` / `matchAll` / `replace` / `search` / `split` methods; the `String.prototype` methods that take a pattern (`match`, `matchAll`, `replace`, `replaceAll`, `search`, `split`) dispatch through those symbols. A native RegExp keeps JScript's matcher (R-REGEX-1), with templates still expanded by the spec's GetSubstitution.
  - the well-known symbols `match`, `matchAll`, `replace`, `search`, `split` and `metadata`
  - `JSON` (§25.5), with `Date.prototype.toISOString` and `toJSON`, which JScript lacks
  - `Reflect` (§28.1), `Object.getOwnPropertyDescriptors`, `Function.prototype[Symbol.hasInstance]`, `Array.prototype.copyWithin` / `toSpliced` / `[Symbol.unscopables]`, `String.prototype.isWellFormed` / `toWellFormed` / `trimLeft` / `trimRight`, `Math.acosh` / `asinh` / `atanh` / `fround` / `f16round`, `Symbol.prototype.description`, the `Symbol.species` getters, `Iterator.prototype[Symbol.dispose]`
  - `Number.prototype.toString` for a radix other than 10 (§21.1.3.6), with V8's digits, since JScript writes large values with a parenthesized exponent (`5.v1j4f4ds7at(e+13)`)
  - `Number.prototype.toFixed` / `toExponential` / `toPrecision` (§21.1.3.3, .2, .5), rounding the exact value: JScript's round a nearby 17-digit decimal (`(24.9915).toFixed(3)` is `"24.992"`; the value is 24.99149999…) and pad past 17 digits with zeros
  - `BigInt.asIntN` / `asUintN` (§21.2.2.1-2)
  - `String.prototype.normalize` (§22.1.3.15): the four forms of UAX #15, from tables of the pinned Unicode version
  - binary data: `ArrayBuffer` (resizable, `transfer`), `SharedArrayBuffer` (growable), `DataView`, the 12 typed arrays over `%TypedArray%`, `Atomics` with one agent, and `Uint8Array`'s base64 and hex methods (ES2026). A buffer keeps four bytes in each slot of its hidden store; `baseline.packedBytes = false` gives buffers made afterwards one slot per byte, faster by up to a fifth on single-byte access and four times larger (D30)
  - `Array.prototype.toString` (§23.1.3.36), which calls `join` on any object; JScript's own refuses anything but an Array
  - JScript's legacy `RegExp.$1` … `$9`, `lastMatch` and the other statics, copied onto the replaced `RegExp` after each match JScript's engine makes, for WSH scripts that read them
  - `globalThis`
  - the Math functions JScript lacks (`cbrt`, `log2`, `log10`, `log1p`, `expm1`, `hypot`, `sinh`, `cosh`, `tanh` and the rest), exact where §21.3.2 lists an exact result (the sign of zero, the infinities) and on exact powers and cubes, and otherwise within 3 ulps of V8's (`math-check.js`)
  - repairs for the JScript built-in bugs measured by `jscript-quirks.js`, among them Annex B members JScript has (§8.1): the HTML methods (`html-method-case`), `getYear` / `setYear` (`getYear-after-1999`), `toUTCString` in the spec's form with `toGMTString` the same function (`toUTCString-format`, `toGMTString-identity`), `RegExp.prototype.compile`, which takes the runtime's RegExps and patterns only its matcher runs (`compile-unsupported`), `Math.max` and `Math.min`, which convert every argument first where JScript's return a single argument unconverted and stop converting at a NaN (`math-max-one-argument`, `math-max-nan`), and `Math.round`, exact where JScript's floor(x + 0.5) rounds in the addition (`math-round-below-half`, `math-round-odd-integer`)
  - BigInt values, and timers (HTML spec)

  Built-in functions are named by the key they are installed under, as the spec names them; JScript functions have no `name` of their own. Everything else is JScript's own, or a host's (D8). `COVERAGE.md` lists every function and accessor the runtime installs, with the passing fixtures that run it, and every data property, with its value checked against Node's.
- **`baseline.*` helpers** cover what has no spec'd name: `getter`, `setter`, `generator`, `async`, and helpers for iteration, classes, private names and disposal. For hosts, `baseline.promiseState(promise)` reads what no program can: `{ state: 'pending' }`, or `{ state: 'fulfilled' }` / `{ state: 'rejected' }` with its `value`, and null for anything that is not one of the runtime's promises. `baseline.uncaughtErrors()` counts the errors from jobs and timers that `baseline.drain()` reported (`Uncaught NAME: MESSAGE`, on the standard error stream) and carried on past; `run.js` exits with code 1 when it is not 0, when the file itself throws, or when its last value is a rejected promise. A rejection nothing handles elsewhere is not counted: the runtime does not track a promise's handlers.
- **Programs, imports and the event loop:**
  - A compiled program ends with a footer that runs the event loop (`baseline.drain()`: the jobs, then each timer when it is due), but only for the outermost program. While a module is being imported, or `baseline.globalEval` is running code, the footer leaves the jobs to the code that started it, since a job runs only when no code is running (§9.5). So a host that runs precompiled files during its own run loads them with `baseline.globalEval` or `baseline.importModule`, and drains when it ends. `"ban headers"` leaves the footer out.
  - `baseline.importModule(specifier)` reads each file with `baseline.loader(path)`, which a host may replace; the default reads UTF-8 with ADODB.Stream. A file `baseline()` already compiled (its header's hash matches) runs natively, under either engine. The hash detects a changed file, not a forged one: anyone can compute it, so a loader trusts what it loads.
  - `baseline.globalEval(code)` runs ES3 code natively at global scope, with the global object as `this`. D21 says where its declarations go.
- **The property layer** is always on. Compiled code reads and writes properties through an inline check that skips host objects and primitives. Computed reads on strings (`s[i]`) are the one exception: they go through `charAt`, because JScript's own `s[i]` gives `undefined` (`string-index`). A computed read of `this` in a sloppy function or a method that finds nothing asks the runtime, for the String object JScript boxes a string `this` in (R-PROP-5). Measured on a tight loop with `tests/probes/com-guard.js`, it costs about 2.4–3.4× per property read and 2.0–2.2× per method call. Real programs spend only part of their time on property access, so the cost to a whole program is lower.
- **JScript's global object is a host object:** it is not `instanceof Object` (`com-guard.js`). That is the reason for D3.

### 8.1 Deprecated and obsolete features

MDN's list of deprecated and obsolete JavaScript features (read 2026-12-24), each followed to the spec. A deprecated feature stays when JScript has it or baseline provides it; every obsolete one is absent. The `deprecated` fixture runs each one that stays, in both modes.

| Feature | Status |
|---|---|
| HTML-like comments `<!--` / `-->` (§B.1.1) | baseline's lexer, in Scripts only (JScript has none) |
| RegExp `$1`–`$9`, `input`, `lastMatch`, `lastParen`, `leftContext`, `rightContext`, and their `$` aliases | JScript's, with its own `index` and `lastIndex`: copied onto the runtime's `RegExp` after each match JScript's engine makes (§8); a match on the runtime's matcher does not set them |
| `RegExp.prototype.compile` (§B.2.4.1) | the runtime's, since JScript's refuses the runtime's RegExps |
| regex syntax outside Unicode mode (§B.1.2) | JScript's for native patterns; the runtime's matcher follows §B.1.2 |
| a function's `caller` and `arguments`, and `arguments.callee` | JScript's; strict functions differ (D32) |
| `Object.prototype.__proto__`, `__defineGetter__`, `__defineSetter__`, `__lookupGetter__`, `__lookupSetter__` | absent (D8); the `__proto__` key of an object literal is not deprecated, and works |
| the String HTML methods, `anchor` … `sup` (§B.2.2.2-14) | JScript's, replaced by the spec's CreateHTML |
| `String.prototype.substr` (§B.2.2.1) | JScript's, repaired (`substr-negative`); a call JScript's own gets right (a string `this` with no Symbol.toPrimitive, a number start from 0, a number or absent length) goes straight to it, so native code that calls substr in a loop stays fast |
| `String.prototype.trimLeft` / `trimRight` (§B.2.2.15-16) | the runtime's: the same functions as `trimStart` / `trimEnd` |
| `Date.prototype.getYear` / `setYear` / `toGMTString` (§B.2.3) | JScript's, replaced (§8) |
| octal escapes in strings and regexes, legacy octal literals (§12.9.3–4, §B.1.2) | JScript's, and baseline's lexer and matcher, in sloppy code |
| `escape` / `unescape` (§B.2.1) | JScript's, which agree with the spec |
| `with` | `baseline.eval` only (§5); kept by ruling |
| `for (var x = init in o)` (§B.3.5), a `var` that repeats a catch parameter (§B.3.4), labelled function declarations (§B.3.1) | JScript's, and baseline's parser and analyzer, in sloppy code |
| every obsolete feature: `for each`, `let` blocks, expression closures, legacy generators and iterators, `StopIteration`, comprehensions, sharp variables, `arity`, `__count__`, `__parent__`, `__iterator__`, `__noSuchMethod__`, `Object.prototype.eval`, `watch` / `unwatch`, `Object.observe` and `Array.observe`, the String and Array generics, `quote`, the `flags` argument of `match` / `replace` / `search`, `WeakMap.prototype.clear`, `toLocaleFormat`, `Number.toInteger`, `Proxy.create`, `ParallelArray`, `toSource` / `uneval`, and the RegExp constructor's `multiline` / `$*` | absent: the parser refuses the syntax, and neither JScript nor the runtime has the members |

---

## 9. Evidence

- `PROOF.md` — the written argument for T1 and T2: one case per lowering rule, keyed by rule ID (`R-FEATURE-N`), each citing its spec section.
- `tests/probes/` — measurements of JScript itself, re-run whenever the engine or a claim here changes.
- `tests/fixtures/` — programs run three ways and compared:
  1. the program under Node, the independent reference (a program that uses the additions has a hand translation, `.ref.js`, that Node runs instead);
  2. `baseline()` output under `cscript`;
  3. `baseline.eval` under `cscript`.
- `tests/fixtures/errors/` — inputs baseline must reject, each checking the error's type. `tests/tools/parse-check.js` compares baseline's verdict on many more inputs with Node's.
- `tests/tools/` — the parser checked against Node (`parse-check`, `pattern-check`, `lex-check`), the printer round-tripped (`roundtrip-check`), and `internal-check`, which compiles every snippet and fixture and fails on an `InternalError` or output that is not a valid Script.
