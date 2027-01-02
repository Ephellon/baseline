# Proposal: `enum` declarations

**Status:** built (2027-01-01). `docs/GRAMMAR.md` §6.9 describes it, and `docs/PROOF.md` R-ENUM-1 how it is compiled; the fixtures are `43-enum` and the `enum-*` errors. **Kind:** syntax, one of baseline's own forms: TC39's enum proposal, with automatic numbering added.

## Summary

An enum is a named set of constant values, such as the directions a player can move or the levels of a log:

```javascript
enum Direction { Up, Down, Left, Right }

move(Direction.Left);
```

Members given no value are numbered from 0, so `Direction.Left` is 2. The enum is an object whose members can never change, and a loop over it gives each member's name and value. baseline would compile it to a `const` holding such an object, as TC39's proposed enums are.

## Motivation

A script that names its states, levels or codes writes a frozen object by hand today (one whose members cannot be changed), and nothing checks the values it holds:

```javascript
const LogLevel = Object.freeze({ Error: 'ERROR', Warn: 'WARN', Info: 'INFO' });
```

A declaration says what it is, numbers the members it is not given values for, and lets the compiler refuse a mistake (values of mixed kinds, a misspelled member) before the script runs.

## Examples

```javascript
enum Direction {
    Up,             // 0
    Down,           // 1
    Left,           // 2
    Right,          // 3
    INVALID = -1,   // a valued member may follow unvalued ones: they are numbers too
}

enum HTTPStatusCode {
    Success = 200,
    NotFound = 404,
    ServerError = 500,
}

enum LogLevel {
    Error = "ERROR",
    Warn = "WARN",
    Info = "INFO",
}

enum Flag {
    Read = 1 << 0,
    Write = 1 << 1,
    Execute = 1 << 2,
    ReadWrite = Read | Write,   // 3: an earlier member, by name
}

function move(direction) {
    switch(direction) {
        case Direction.Up:   return [0, -1];
        case Direction.Down: return [0, 1];
    }
}

for(const [name, level] of LogLevel)
    console.log(name, level);       // Error ERROR, Warn WARN, Info INFO

Direction.Upp;                      // SyntaxError when compiling: Direction has no member Upp
```

## Syntax

```
Declaration :
    …
    EnumDeclaration

EnumDeclaration :
    enum BindingIdentifier { EnumMemberList? }

EnumMemberList :
    EnumMember
    EnumMemberList , EnumMember ,?

EnumMember :
    IdentifierName
    IdentifierName = EnumValue
```

An `EnumValue` is one of:

- **a string**: one string literal, with no template, concatenation or method call, or the name of an earlier string member;
- **a number**: numeric literals, `NaN` and `Infinity`, and the names of earlier number members, combined with unary `-` and `+`, the arithmetic and bitwise operators, and parentheses (`1 << 4`, `-1`, `2 ** 10`, `Read | Write`); no BigInt, and no method call;
- **a boolean**: `true` or `false`, or the name of an earlier boolean member.

A member with no value is a number: its position, counting from 0.

`enum` is a reserved word in all code (ES2025 §12.7.2), so `enum Name {` is a `SyntaxError` today, and no program that runs today changes meaning. `export enum Name { … }` exports it.

## Meaning

`enum E { … }` declares a constant `E`, scoped to its block as `const` is, and like a `const`, it cannot be read before the declaration runs (its "temporal dead zone"). Its value is an object shaped as TC39's proposal shapes one:

- **no prototype** (a null prototype), so the object has only its members: `E.toString` is not one;
- **its members as its own properties**, in the order written, none of which can be changed or deleted, and no property can be added (the object is frozen). Member names are identifiers, never array indices, so `Object.keys` and `for…in` give them in that order;
- **a loop over its entries**: `for (const [name, value] of E)` gives `[name, value]` pairs in the order written.

Each value is worked out when compiling. A name inside a value is an earlier member of the same enum (`ReadWrite = Read | Write`), never a variable, so every value is a constant.

## Vanilla equivalent

```javascript
// The shape every enum shares: a null prototype, members that cannot be
// changed, and iteration over [name, value] entries in the order written.
function enumOf(members) {
    Object.defineProperty(members, Symbol.iterator, {
        value: function* entries() {
            for(const name of Object.keys(this))
                yield [name, this[name]];
        },
    });

    return Object.freeze(members);
}

const Direction = enumOf({
    __proto__: null,
    Up: 0,
    Down: 1,
    Left: 2,
    Right: 3,
    INVALID: -1,
});

const HTTPStatusCode = enumOf({ __proto__: null, Success: 200, NotFound: 404, ServerError: 500 });
const LogLevel = enumOf({ __proto__: null, Error: "ERROR", Warn: "WARN", Info: "INFO" });
const Flag = enumOf({ __proto__: null, Read: 1, Write: 2, Execute: 4, ReadWrite: 3 });
```

Every value is computed when compiling, so `1 << 1` is written out as `2`, and `Read | Write` as `3`. baseline would put the helper in its runtime once, rather than in each file.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **One kind per enum.** All strings, all booleans, or all numbers, where members with no value count as numbers. `enum Mixed { A = 1, B = "b" }` is refused.
- **No unvalued member after a valued one.** Once a member has a value, every member after it needs one: `enum E { A, B, C, D = 500, E }` is refused at `E`. Members with no value come first, numbered from 0.
- **Constant values only.** No template literals, no concatenation (`"a" + "b"`), no calls (`"x".toUpperCase()`, `Math.max(1, 2)`), no BigInt (`1n`), and no variable. The names allowed are `NaN`, `Infinity`, and the members declared earlier in the same enum; a later member, or the member itself, is refused.
- **Unique names.** A member name used twice is refused.
- **Unknown members.** A read of a member the enum does not declare, by name, through the enum's own name (`Direction.Upp`), is refused. A read through anything else (`const d = Direction; d.Upp`) cannot be checked, and gives `undefined`.
- **A declaration only.** `enum` is not an expression here: `const E = enum { A }` is refused. (An `enum` expression was another form, in the dropped [`enum` loops](enum-loops.md).)

`NaN` is allowed but discouraged: see the known issues.

## Known issues

- **TC39's enum.** TC39's enum proposal (Stage 1 since April 15, 2025, <https://github.com/rbuckton/proposal-enum>) uses the same syntax. This proposal follows its object and iteration, and keeps three differences, which would be extensions if TC39's becomes part of ECMAScript:

  | | This proposal | TC39's proposal |
  |---|---|---|
  | members with no value | numbered from 0 | not allowed: automatic values were removed |
  | value kinds | string, number, boolean | Number, String, Symbol, BigInt |
  | mixed kinds | refused | allowed |
  | values referring to earlier members | allowed (`ReadWrite = Read \| Write`) | allowed (`alsoThree = three`) |
  | the object | null prototype, members non-writable and non-configurable, not extensible | the same |
  | iteration | `for (const [key, value] of E)`, in the order written | the same |
  | reverse mapping (`E[0]` is `"Up"`) | none | none |

- **A null prototype, under baseline.** JScript still finds Object.prototype's members on an object with a null prototype (`docs/CONTRACT.md` D14): `'toString' in Direction` is true under baseline, where the spec gives false. `Object.keys`, `for…in` and JSON see only the members.
- **Freezing is not enforced.** Under baseline, `Object.freeze` records that the object is frozen, so `Object.isFrozen(Direction)` is true, but writes still succeed, and each member's descriptor still says it can be changed (`docs/CONTRACT.md` D27; measured 2026-12-24 with the vanilla above, in both modes). So `Direction.Up = 9` changes the member while the script runs. The compiler can refuse a write through the enum's own name (`Direction.Up = 9`), but not one through another name for it (`const d = Direction; d.Up = 9`).
- **`NaN` never matches.** It is why `NaN` is discouraged. `x === Direction.INVALID` would always be false if `INVALID` were `NaN`, even when `x` is `Direction.INVALID`, because NaN equals nothing, and a `switch` could not reach a `case Direction.INVALID:` either. Use a number that cannot be a real value, such as `-1`, or test with `Number.isNaN(x)` or `Object.is(x, Direction.INVALID)`.
- **TypeScript habits.** TypeScript numbers a member after a valued one (`D = 500, E` makes E 501) and maps numbers back to names (`Direction[0]`). This proposal does neither, so code copied from TypeScript can fail to compile, or read undefined.

## The `default` member (deferred, discouraged)

A sub-proposal: a member named `default` that any unknown member resolves to.

```javascript
enum Direction {
    Up,
    Down,
    default = -1,
}

Direction.INVALID_DIRECTION; // === Direction.default
```

It is deferred, and the preference is never to build it:

- **Cost.** Every read of the enum would have to go through a `Proxy` (or the runtime's equivalent, `docs/CONTRACT.md` D34), where a frozen object is read directly by JScript.
- **It hides mistakes.** A typo (`Direction.Upp`) reads a value instead of failing, and the wrong value spreads through code that was otherwise right.
- **The check when compiling does better.** The restriction on unknown members refuses `Direction.Upp` before the script runs, and costs nothing while it runs.

## Decisions

Decided 2026-12-24.

- **The object's shape:** TC39's (a null prototype, frozen members, a loop over the entries), with automatic numbering kept. The value kinds stay this proposal's: one kind per enum, of strings, numbers or booleans.
- **References to earlier members:** allowed.
- **Unknown members by name:** an early error.
- **`NaN`:** the examples use `-1`; `NaN` stays allowed, and is discouraged.

## Open questions

None.

## History

The first draft (2026-12-24) had an object shape of its own. The decisions of the same day took TC39's shape for the object and its iteration, and kept this proposal's automatic numbering and value kinds.

Built 2027-01-01, as planned. The parser reads `enum E { … }` as the `const` it is, working out each value as it reads it, so both engines get the same constants; the runtime makes the object (`runtime.enumOf`). Two details the plan left to building: unary `~` joined `-` and `+` among the number operators, since it is a bitwise one; and a read of a member through the enum's own name is checked once the names are resolved, so a binding that shadows the enum (`let E = {}` in a function) is not checked. A write through the enum's name (`Direction.Up = 9`), which the known issues say the compiler could refuse, is not refused: the restrictions did not list it.
