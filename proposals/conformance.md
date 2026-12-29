# Proposal: a conformance group, `"use spec"`

**Status:** draft: written, with questions still open. **Kind:** a flag group, and the checks and replacements it turns on.

## Summary

baseline differs from the standard in some places on purpose, where following it would cost too much speed or size; `docs/CONTRACT.md` §6 lists each difference and why. `"ban assists"` gives up more of the standard for speed. A file that starts with `"use spec"` asks for the opposite trade: wherever baseline can buy back the standard's behavior at a cost, it does.

```javascript
"use spec";

const big = 2n ** 64n;         // 18446744073709551616n, as if the statement used ~=
total + missing;               // a ReferenceError, not JScript's "'missing' is undefined"
crypto.randomUUID();           // from the secure generator, as under "use crypto"
```

It can't buy back everything: what native code sees, and the conversions JScript makes inside its own operators, stay as they are. So "spec" is the aim, and the group's exact list is what it gives.

## Motivation

The idea came as `"use strict"` made to enforce every standard where it can. `"use strict"` already means strict mode, though: every module and every class body is strict whether it says so or not, and most scripts start with it, so all of them, the helper folders' own modules included, would pay the cost without asking, with no way out. A group of its own lets a file ask.

Which files would: tests that compare baseline with another engine, code carried over from Node or a browser that relies on the standard's details, and anything where a wrong answer costs more than a slow one. Today such a file asks for each part separately where it can (`~=` for each BigInt statement) and goes without the rest.

baseline already gathers flags into groups (`"ban bloat"`, `"ban proposals"`, `"use es3"`, CONTRACT.md §4), so one flag that stands for several is the usual shape.

## Examples

```javascript
"use spec";

import { config } from "./config.esx.js";

let n = 0n;

if(n)                          // false: 0n is falsy, as the spec says
    console.log("never");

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

The group's members are of two kinds: how the file is compiled, which belongs to the file, and what the runtime does, which belongs to the whole run.

### For the file

| Member | Closes | What it costs |
|---|---|---|
| The assists stay on | — | `"ban assists"` beside it is refused (Restrictions) |
| BigInt arithmetic everywhere, as if every statement used `~=` | D5 | every arithmetic and comparison operator, and every test of a condition, goes through the runtime: 2.3 to 2.7 times JScript's own operator, measured 2026-12-27 |
| A `ReferenceError` for a name no scope declares | D38 | a test at each read of a global name |
| An imported binding read before its module sets it throws | D18 | a test at each read of an import |
| An iterator closed when a destructuring assignment throws | D16 | the pattern written as statements, where it is one expression today |

### For the run

As with `"use crypto"`, these start once any loaded file asks, and stay on for every file after, since they change the runtime that every file shares:

| Member | Closes | What it costs |
|---|---|---|
| [`"use crypto"`](use-crypto.md) | the Web Cryptography API's "cryptographically strong" | about 1.2 s at the first random value, and 5 ms for a UUID instead of 1 |
| The runtime's own `Date.prototype.toString`, `toDateString` and `toTimeString` | D36 | the spec's form, written in ESX in place of JScript's methods |
| The runtime's own `toUpperCase` and `toLowerCase`, with Unicode's special casings | D37 | the casing tables in the runtime, and a slower call |
| The runtime's own `Array.prototype.join` | D39 | a slower `join`, on the hot path of string building |

### Out of reach

Some differences can't be bought back at any price, and stay under the group:

- **What native code sees:** accessors, Symbol keys and the property layer's markers (D1, D2, D30), String objects JScript makes (D29), a strict function's `caller` (D32), and `this` as JScript passes it (D13).
- **What JScript's operators do inside:** a number turned into text by `"" + n` (D11), and text turned into a number by `+s` (D40), where the explicit `String(n)` and `Number(s)` could be replaced but the operators can't.
- **What ES3 can't express:** a subclass's inherited statics (D17), and the rest of §6 whose reason is a limit of JScript rather than a cost.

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

- **The cost is the file's arithmetic.** BigInt arithmetic for the whole file puts every `+`, `<` and `if` through the runtime, numbers or not, since the compiler can't tell which values are BigInts. A loop-heavy file may run two or three times slower.
- **The run's members reach files that didn't ask.** A library that relies on JScript's `join` speed, or loaded before the flag was seen, gets the replacement too.
- **The group grows.** As baseline learns to buy back more, a file that says `"use spec"` gets more checks after an update; its results move toward the spec, and its speed may drop.
- **The name promises more than it gives.** "Out of reach" above stays, and a reader might take `"use spec"` for a promise of full conformance.

## Decisions

- **Not `"use strict"`** (2026-12-28): the user went on to name a group of its own.

## Open questions

1. **The name.** Spitballed: `"use tc39"`, `"use stdlib"`, `"use spec"`, `"use baseline"` and `"use mandate"`. Proposed: `"use spec"`. TC39 writes ECMAScript only, while secure random bytes come from a W3C standard; "stdlib" reads as the built-in objects, which leaves out the operators; every file already uses baseline; and "mandate" doesn't say what is mandated. "spec" is short, matches how people say "per spec", and covers ECMAScript, Web IDL and the Web Cryptography API alike.
2. **The first members.** Proposed: those for the file (the assists, BigInt arithmetic, `ReferenceError`, the imports' check, iterators closed) and `"use crypto"`, with the runtime's replacements (D36, D37, D39) after them.
3. **The run's members at all.** Should the group change the runtime for every file, as the replacements would, or keep to the file's own members and `"use crypto"`?
4. **Fixed or growing.** Does the group take each new member as baseline learns it (proposed), or keep the list it had, with a new name for a longer one?
5. **The members as flags of their own.** Is BigInt arithmetic for a whole file also a flag by itself, or only part of the group, as features are banned only in groups?

## History

- **2026-12-28:** the user put `"use strict"` as a way to enforce every standard where possible. A group of its own was proposed instead, built like the existing flag groups, with `"use crypto"` as one member and the rule that it can't stand beside `"ban assists"`. The user spitballed five names.
- **2026-12-29:** drafted, with each of CONTRACT.md §6's differences sorted into those the group closes for the file, for the run, and those out of reach.
