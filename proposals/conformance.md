# Proposal: `"use spec"`, a conformance group

**Status:** built (2027-01-01), with its first member, `"use crypto"`; the other candidates join as each is built. `docs/CONTRACT.md` §4 describes it, and the `spec-assists` and `spec-nanish` errors test its restrictions. **Kind:** a flag group, and the checks and replacements it turns on.

## Summary

baseline differs from the standard in some places on purpose, where following it would cost too much speed or size; `docs/CONTRACT.md` §6 lists each difference and why. `"ban assists"` gives up more of the standard for speed. A file that starts with `"use spec"` asks for the opposite trade: it drops every such workaround that baseline can buy back at a cost.

```javascript
"use spec";

crypto.randomUUID();           // from the secure generator, as under "use crypto"
```

Its first member is [`"use crypto"`](use-crypto.md); the others join as they are built (Meaning lists the candidates). It can't buy back everything: what native code sees, and the conversions JScript makes inside its own operators, stay as they are. So "spec" is the aim, and the group's list is what it gives.

## Motivation

The idea came as `"use strict"` made to enforce every standard where it can. `"use strict"` already means strict mode, though: every module and every class body is strict whether it says so or not, and most scripts start with it, so all of them, the helper folders' own modules included, would pay the cost without asking, with no way out. A group of its own lets a file ask.

Which files would: tests that compare baseline with another engine, code carried over from Node or a browser that relies on the standard's details, and anything where a wrong answer costs more than a slow one. Today such a file asks for each part separately where it can (`~=` for each BigInt statement, `"use crypto"` once drafted) and goes without the rest.

baseline already gathers flags into groups (`"ban bloat"`, `"ban proposals"`, `"use es3"`, CONTRACT.md §4), so one flag that stands for several is the usual shape.

## Examples

With the candidates below built, a file that says `"use spec"` would get, for instance:

```javascript
"use spec";

import { config } from "./config.esx.js";

let n = 0n;

if(n)                          // false: 0n is falsy, as the spec says
    console.log("never");

total + missing;               // a ReferenceError, not JScript's "'missing' is undefined"

[record.id, record.name] = row;    // row's iterator is closed if a setter on record throws

config.port;                   // in an import cycle, before config.esx.js has run:
                               // a ReferenceError, where compiled code gives undefined
```

## Syntax

```
"use spec"
```

A flag in the file's directive prologue (GRAMMAR.md §4), and `{ use: ["spec"] }` as an option of `baseline()` and `baseline.eval`. Today `"use spec"` names no flag, so it is an ordinary directive that sets nothing.

## Meaning

### Where it reaches

- **`"use crypto"` travels the entire tree,** the whole "bloodline" of modules (parents, aunts, nieces, grand-nieces and so on): once any loaded file says `"use spec"`, every random byte of the run is secure, as when a file says `"use crypto"` itself.
- **Every other member reaches the file and its children,** the user's "child processes": the modules it spawns, and through them the modules they spawn, down to the leaf nodes. A program the run starts is not a child; it is a run of its own. Those are compiled and run as though they carried the flag too; the rest of the run is left as it was. So a member that replaces a built-in, `join` say, can't swap the one the whole run shares: code under the flag calls the spec's version where it calls `join`, and other code keeps JScript's.
- **A module two files load** runs once, as the first of them to load it had it: under the flag if a `"use spec"` file loaded it first, as written if another file did. The file that loads it second gets it as it is, without an error.

### The members

The group grows as baseline learns to buy back more; there's no fixed list. Its first member is `"use crypto"`. These are the candidates found in CONTRACT.md §6, with what each would cost a file under the flag, and how much work it would be to build:

| Candidate | Closes | What it costs when on | Work to build |
|---|---|---|---|
| The assists kept: `"ban assists"` beside the flag refused | — | nothing beyond today's default | small: a check of the flags |
| BigInt arithmetic everywhere, as if every statement used `~=` | D5 | every arithmetic and comparison operator, and every test of a condition, goes through the runtime: 2.3 to 2.7 times JScript's own operator (measured 2026-12-27) | small: `~=`'s lowering, applied to every statement |
| A `ReferenceError` for a name no scope declares | D38 | a test at each read of a global name | medium |
| An imported binding read before its module sets it throws | D18 | a test at each read of an import | small |
| An iterator closed when a destructuring assignment throws | D16 | the pattern written as statements, where it is one expression today | medium |
| A sloppy function's `arguments[Symbol.iterator]` | D41 | about 4 µs at each call of a function that reads `arguments` | small |
| `writable`, `configurable`, `freeze`, `seal` and `preventExtensions` enforced | D27 | a check at every property write and delete | large: the property layer's write path |
| The spec's form for a Date's `toString`, `toDateString` and `toTimeString` | D36 | a slower conversion of a Date to text | small |
| Unicode's full case mapping in `toUpperCase` and `toLowerCase`, and in case-insensitive regular expressions | D37, and part of D12 | the casing tables in the runtime, and slower calls | medium: the tables of SpecialCasing.txt and the letters outside the Basic Multilingual Plane |
| The spec's `join` on a string, and `join(undefined)` | D39 | a slower `join`, on the hot path of string building | small |
| `String(n)` in the spec's shortest form | D11, for explicit conversions only | a slower conversion | large: a shortest-digits algorithm in ES3 |
| `Number(s)` reading `0b` and `0o` | D40, for explicit conversions only | a test at each conversion | small |

### Out of reach

Some differences can't be bought back at any price, and stay under the group:

- **What native code sees:** accessors, Symbol keys and the property layer's markers (D1, D2, D30), String objects JScript makes (D29), a strict function's `caller` (D32), and `this` as JScript passes it (D13).
- **What JScript's operators do inside:** a number turned into text by `"" + n` (D11), and text turned into a number by `+s` (D40), where the explicit `String(n)` and `Number(s)` could be replaced but the operators can't.
- **What ES3 can't express:** a subclass's inherited statics (D17), the prototype of an object the runtime didn't make (D14), a `new` call told from a plain one (D20), subclasses of `Array` and the wrapper types (D35), and the rest of §6 whose reason is a limit of JScript rather than a cost.

`docs/CONTRACT.md` would say, beside each difference, whether `"use spec"` closes it.

## Vanilla equivalent

A file can ask for some of it by hand today:

```javascript
const big ~= 2n ** 64n;                        // BigInt arithmetic, one statement at a time

function read(name) {                          // a ReferenceError, one name at a time
    if(!(name in globalThis))
        throw new ReferenceError(name + " is not defined");

    return globalThis[name];
}
```

and the rest not at all.

## Restrictions

Each is an early `SyntaxError`:

- **Beside `"ban assists"`,** since one asks for the checks and the other removes them.
- **Beside `"use nanish"`,** a dialect that differs from the spec on purpose.
- **Beside `"use es3"`,** whose file is passed through unchanged, so nothing could be checked.
- **`"ban spec"`**, the wrong word for the flag's name.
- **Beside `"ban bloat"` or `"ban proposals"`:** allowed. They ban forms, which takes nothing from how the rest behaves.

## Known issues

- **The cost is the file's arithmetic,** once BigInt arithmetic is a member: every `+`, `<` and `if` goes through the runtime, numbers or not, since the compiler can't tell which values are BigInts. A loop-heavy file may run two or three times slower.
- **A child with two parents.** Since the first file to load a module decides how it runs, a `"use spec"` file can get a child that ran without the flag, and a plain file one that runs under it, and slower. Which it gets depends on the order of the run's imports, not on the file's own text. Putting the flag in the shared module itself, or loading the `"use spec"` file first, makes sure.
- **Compiled copies.** `xscript //C` makes one copy of a module. A module that is a child of a `"use spec"` file in one script and not in another would need a copy for each, or would have to be compiled under the flag for both.
- **The group grows.** As baseline learns to buy back more, a file that says `"use spec"` gets more checks after an update; its results move toward the spec, and its speed may drop.
- **The name promises more than it gives.** "Out of reach" above stays, and a reader might take `"use spec"` for a promise of full conformance.

## Decisions

- **Not `"use strict"`** (2026-12-28): a group of its own.

Decided 2026-12-29:

- **The name:** `"use spec"`, out of `"use tc39"`, `"use stdlib"`, `"use spec"`, `"use baseline"` and `"use mandate"`.
- **What it does:** drops every workaround baseline takes against the spec, wherever it can buy the spec back.
- **The first member:** `"use crypto"`.
- **Where it reaches:** the file and its children only, except `"use crypto"`, which travels the entire tree. The user's words for them (2026-12-31): a child process is a module the file spawns, a leaf node; the tree is the entire bloodline.
- **The list grows,** with no concrete list yet: the candidates join as each is built, in no set order.
- **`"use bigint"`,** BigInt arithmetic for a whole file as a flag of its own, besides being a member: maybe. It would be a proposal of its own.

Decided 2026-12-31:

- **A child with two parents:** whichever file loads a shared module first decides how it runs. The other choice was for a `"use spec"` file to refuse a child already loaded without the flag.

## Open questions

None.

## History

- **2026-12-28:** the user put `"use strict"` as a way to enforce every standard where possible. A group of its own was proposed instead, built like the existing flag groups, with `"use crypto"` as one member and the rule that it can't stand beside `"ban assists"`. The user spitballed five names.
- **2026-12-29:** drafted, with each of CONTRACT.md §6's differences sorted into those the group could close for the file, for the run, and those out of reach. Then the user's answers: `"use spec"`; `"use crypto"` first; a reach of the file and its children, where the draft had the replacements change the runtime for the whole run; a list that grows. The draft's other members became candidates.
- **2026-12-31:** two questions the user had answered were taken off the open questions: the next members (no list yet) and `"use bigint"` (maybe). The user then said what "child processes" and "the tree" meant: the modules a file spawns, and the whole bloodline of modules. That bore out the draft's reading of a member's reach as the modules a file loads. Last, the user ruled on a child with two parents: the first file to load it decides. With no questions left, the draft became planning.
- **2027-01-01:** built, with its first member: `"use spec"` turns `"use crypto"` on for the run, and refuses `"ban assists"`, `"use nanish"` and `"use es3"` beside it. No other candidate is built yet, so its reach of the file and its children has nothing to carry so far.
