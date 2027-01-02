# Proposal: `implements`

**Status:** planning: decided, not built yet, with two [upgrades](#upgrades) added on 2027-01-01. **Kind:** syntax, one of baseline's own forms: a promise about what code uses, checked when it compiles.

## Summary

A function can say which outside things it uses, and baseline checks the promise when it compiles:

```javascript
function info(...messages) implements console, Math(pow) {
    let n = Math.pow(1, 2);

    console.log(...messages);
}
```

This `info` promises to use `console`, and `Math`, but only `Math.pow`. If it later calls `Math.random`, or reads `Date`, it no longer compiles. The same works for a declaration (`const PI implements Math = Math.PI`). A target can get a short name for the function's own use (`implements console as _`), and `implements this` allows any global. A sub-proposal makes promises for a whole program, about the kinds of value it writes: `* implements! RegExp;` says it writes no regular expressions.

## Motivation

What a function uses is written nowhere: a reader, or a tool, finds it by reading every line. A declared, checked list:

- **documents a dependency where it starts:** `function info(...messages) implements console, Math(pow)`;
- **catches drift:** a function that promised `Math(pow)` and starts calling `Math.random`, or reading `Date`, fails to compile;
- **tells the compiler what it may leave out.** For baseline this is the practical part. The runtime installs every built-in when it loads (`docs/CONTRACT.md` §8), and compiled code checks values it cannot prove to be plain numbers, strings or booleans (`docs/PROOF.md` R-PRIM-1, R-PROP-3). A program that says it writes no regular expressions, or uses no promises, tells it which of those parts, and which checks, it does not need.

## Examples

```javascript
const PI implements Math as M = M.PI;

let M = 5;          // M was the declaration's own, and is free again here

function info(...messages) implements console as _, Math(pow) {
    let n = Math.pow(1, 2);

    _.log.apply(null, messages);
}

// Any global, through `this`.
var x = -1;

function setGlobalX(value) implements this {
    x = value;
}

// Refused when compiling:
const E implements Math = 2.718281828;            // SyntaxError: E promises to use Math, and does not

function area(r) implements Math(PI) {
    return Math.PI * r ** 2 + Math.floor(r);      // SyntaxError: Math.floor is outside the filter (PI)
}

function stamp() implements Math(floor) {
    return Math.floor(Date.now() / 1000);         // SyntaxError: Date is a global the clause does not list
}

function pick(r) implements Math(floor) {
    const m = Math;                               // SyntaxError: a filtered target is copied
    return m.floor(r);
}
```

## Syntax

```
LexicalBinding :
    BindingIdentifier Initializer?
    BindingIdentifier ImplementsClause Initializer
    …

FunctionDeclaration :
    function BindingIdentifier ( FormalParameters ) ImplementsClause? { FunctionBody }
    …   (function expressions, generators, async functions and methods alike)

ImplementsClause :
    implements ImplementsTarget
    ImplementsClause , ImplementsTarget

ImplementsTarget :
    this
    IdentifierReference ImplementsFilter? ( as BindingIdentifier )?

ImplementsFilter :
    ( )
    ( IdentifierName ( , IdentifierName )* )
```

The program-wide forms, the sub-proposal below:

```
ImplementsKinds :
    * implements KindList ;
    * implements! KindNames ;

KindList :
    Kind ImplementsFilter?
    KindList , Kind ImplementsFilter?

KindNames :
    Kind
    KindNames , Kind

Kind : one of
    Array BigInt Boolean Function Number Object Promise RegExp String
```

`implements!` is written with no space before the `!`. `implements` is a reserved word in strict code and an ordinary name elsewhere. In each position above it follows a declared name, a parameter list or a `*` at the start of a statement, where no valid program has it, so nothing that runs today changes meaning.

## Meaning

- **The scope**, the code the promise is about. For a declaration, it is the value after `=`; for a function, the parameters and body.
- **Only what is listed.** A scope with an `implements` clause uses only the globals the clause lists. A global, here, is a name declared at no level below the top: a declaration at the top level of a Script or of a Module (a Module's own, though the spec does not make it global), or a property of the global object, built-ins (`Math`, `Date`, `JSON`) and a host's objects (`WScript`, `console`) alike. Reading, writing or calling any other global in the scope is an early `SyntaxError`. `undefined`, `NaN` and `Infinity` are always allowed, since they are constants. Names the scope declares, and the variables of the functions around it, are its own.
- **The promise.** Each target is used in its scope, by its name or its alias, at least once: called, read from (`Math.PI`), passed as an argument, assigned, yielded or returned. A target the scope never uses is an early `SyntaxError`.
- **`this`.** `implements this` lists every global at once, a Module's top-level names included. The scope may use any of them, and the promise is that it uses at least one. The word names the global scope, not the value of `this`, so it means the same in a Module, where `this` at the top level is undefined. Only the bare word is allowed: `this` takes no alias and no filter. Beside it, another target keeps its own filter: in `implements this, Math(pow)`, every global is allowed, and `Math` only through `pow`.
- **The alias.** `as M` gives the target a second name, `M`, as a `const`, in the scope only. It never leaks out: after `const PI implements Math as M = M.PI;`, `M` is free to declare.
- **The filter.** `Math(pow)` means that only `Math.pow` is used. Reading, calling or optionally calling any other member of `Math`, or of its alias, in the scope is an early `SyntaxError`. `Name(a, b, c)` allows `Name.a`, `Name.b()` and `Name.c?.()`.
- **No copies of a filtered target.** A filtered target, or its alias, is used only through the members its filter names. Assigning it anywhere, passing it as an argument, returning, yielding or spreading it, and reading a computed member of it (`Math[name]`) are early `SyntaxError`s, so nothing can reach another member by another name. `Name()` therefore allows only uses that copy nothing: `typeof Name`, a comparison, a test such as `if(Name)`.

Nothing extra runs while the script runs: an alias becomes a hidden variable, and the rest is checked when compiling.

## Vanilla equivalent

In plain JavaScript, the alias is a parameter of a function called on the spot, and the checks are gone:

```javascript
const PI = (function(M) {
    return M.PI;
})(Math);

let M = 5;

function info(...messages) {
    const _ = console;
    let n = Math.pow(1, 2);

    _.log.apply(null, messages);
}

var x = -1;

function setGlobalX(value) {
    x = value;
}
```

What baseline would emit is closer to the source: the alias is renamed, so it needs no function. In outline, leaving out the checks baseline adds to property reads (the property layer):

```javascript
var bl$M1, PI = (bl$M1 = Math, bl$M1.PI);
var M = 5;
```

## Sub-proposal: the program's kinds

```javascript
* implements Function, Number();
* implements! RegExp, Promise;
```

At the top of a program, promises about the kinds of value its source writes. Each kind covers its own syntax:

| Kind | Covers |
|---|---|
| `Array` | `[1, 2, 3]` |
| `BigInt` | `123n` |
| `Boolean` | `true`, `false` |
| `Function` | `function`, `function*`, arrows, calls |
| `Number` | `123`, `0x123`, `0o123`, `1e3` |
| `Object` | `{ … }` |
| `Promise` | `async`, `await` |
| `RegExp` | `/abc/g` |
| `String` | `"abc"`, `'def'`, `` `gh${i}` `` |

- **`* implements` (must use).** Each kind listed is written somewhere in the program; one that is not is an early `SyntaxError`, as for any target. A filter limits the kind's constructor: `Number()` allows number literals but no `Number.isNaN`, `Number.parseFloat` or other member, so the idea is used, and nothing of the global.
- **`* implements!` (must not use).** Each kind listed is never written: its syntax is an early `SyntaxError` anywhere in the program, and the compiler may leave out the parts of the runtime that only that syntax needs.
- **Neither.** A kind in neither list may be written or not: the runtime keeps everything for it, with no promise either way. So a program with no `*` line means what it means today.

Its use for baseline: a program that declares `* implements! RegExp, Promise;` tells the compiler that the regular expression engine and the event loop's end of the program are not needed by anything the program writes.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **Targets are names, or `this`.** A target is a name in scope or a global (`Math`, `console`, `fileSystem`), not an expression (`implements fso.GetFolder`).
- **Only the listed globals** are used, unless the clause lists `this`.
- **Every target is used**, and a filtered one only through the members its filter names, never copied.
- **`this` takes no alias and no filter:** `implements this as G` and `implements this(x)` are refused.
- **An alias cannot be assigned**, and is not visible outside its scope.
- **No `implements` on arrow functions or classes**, for now.
- **The program-wide forms:** they must be at the top level of a Script or Module, may not use `as`, may list only the nine kinds above, and are allowed once each. A kind may not be in both lists, and a filter is allowed only after `* implements`.

## Known issues

- **Strings come without string syntax.** Every property name is a string (`o.x`), `typeof` gives strings, a host's methods return them (`fileSystem.GetFileName(path)`), and so do `String(n)` and `JSON.stringify`. So `* implements! String` promises only that the program writes no string literal or template. The string checks in compiled code can be left out only if the promise covers the values, which the compiler cannot verify: it would be an unchecked promise, unsafe when broken, as `"ban assists"` is (`docs/CONTRACT.md` §4). The same holds for any kind whose values can arrive without its syntax.
- **Exclusive lists cost code.** A function that uses five globals lists five, or `this`. A filtered scope cannot pass its target along (`log(Math)`), though nothing would go wrong.
- **Code built at run time is out of reach.** `eval`, `Function` and `globalThis[name]` can use anything; the last is refused only where `globalThis` is not listed.
- **The word.** In TypeScript, Java and C#, `class A implements B` says that A has B's shape, which is a different promise. TC39 keeps `implements` reserved, presumably for a class form like that one. A function or declaration form does not collide with a class form, but readers coming from those languages will expect the other meaning.
- **`*` reads as a typo.** A statement that starts with `*` is valid only here.
- **`implements!` reads like TypeScript.** There, `x!` says a value is not null, and `let x!: T` that it is assigned. Here the `!` means "never".

## Decisions

Decided 2026-12-24; nothing is built yet.

- **Exclusive:** yes, since checking the promise otherwise would cost too much. A scope uses only the globals its clause lists, and `implements this`, with no alias, allows them all: `var x = -1; function setGlobalX(value) implements this { x = value }`.
- **Copies of a filtered target:** refused.
- **The kinds' form:** `* implements …;`.
- **What the compiler may drop:** what the program says it never uses. `* implements` lists the kinds it must use, `* implements!` the kinds it must not; a kind in neither may be used, and keeps everything the runtime has for it, with no guarantee.
- **Modules:** a Module's top-level name counts as a global, and `implements this` covers it.
- **`this` with a filter or an alias:** refused. Only `implements this` itself is allowed.

## Upgrades

Added 2027-01-01, when the user chose two of four upgrades put to them, and then answered their questions: **across modules** and **kinds that drop checks**. Not taken: `implements` on arrows and classes, and checks while the script runs.

### Across modules

Compiling a file reads the `implements` clauses of the local modules it imports, from their sources, as `xscript //C` already follows their imports. So an imported name keeps the promise its module made, and a promise reaches through the calls a scope makes by name:

```javascript
// log.esx.js
export function info(...messages) implements console {
    console.log(...messages);
}

// main.esx.js
import { info } from "./log.esx.js";

function area(r) implements Math(PI), info {
    info("area of", r);             // info keeps its promise: it uses console

    return Math.PI * r ** 2;
}

function half(r) implements Math(PI) {
    info("half of", r);             // SyntaxError: info uses console, which half does not list

    return Math.PI * r / 2;
}
```

- **Through calls.** A call by name of a function whose clause the compiler has read, in the file or imported, counts as using what that clause lists, unless the scope lists the function itself, which then stands for its whole promise. A call to a function with no clause counts as the call alone.
- **Where the clauses come from:** the imported module's source, when it is a local file the compiler can read. A `script:` import, an `import()` whose name is worked out at run time, and a module compiled elsewhere bring none, and their names are checked as they are today.
- **The program's kinds** reach the whole tree: `* implements! RegExp;` holds for every module the file imports, directly or through others, so "never" holds for all the code the run compiles.

### Kinds that drop checks

A program's `* implements!` of a kind whose values compiled code checks for lets the compiler leave that kind's checks out of every module of the tree: a narrower `"ban assists"` (`docs/CONTRACT.md` §4), one kind at a time. Two kinds join the nine above:

| Kind | Refused anywhere in the tree | Checks left out |
|---|---|---|
| `Proxy` | `new Proxy`, `Proxy.revocable` | the proxy check at each member read, write, `in` and `delete` (R-PROP-6) |
| `Symbol` | `Symbol()`, `Symbol.for`, and the well-known symbols | the `toString` check (R-PROP-7), and the path Symbol keys take |

- **Values from outside.** A host, another script, or code compiled while the script runs (`eval`, `new Function`) can still hand a file a proxy or a symbol. The promise is about the code the compiler sees, as `"ban assists"`'s is, and the documentation says so: a file that takes such values from outside should not make it.

## Open questions

None.

## History

- **What it was first for.** The idea first named two more gains, garbage collection and source maps. Neither gains anything in baseline today: JScript's collector cannot be steered by declarations, and baseline emits no source maps. Leaving out parts of the runtime, and checks, is what the promise can actually buy.
- **The kinds' form.** The `*` line was chosen over a flag directive (`"use …"`, GRAMMAR §4), which would have needed a new flag shape for a list.
- **2027-01-01:** the user chose two upgrades out of four put to them, across modules and kinds that drop checks, and the proposal went back to draft for their questions. The user then answered all five as recommended: a promise reaches through calls by name; clauses come from local sources; the program's kinds reach the whole tree; `Proxy` and `Symbol` are the kinds that drop checks; values from outside are said to be unchecked, as under `"ban assists"`. It was planning again.
