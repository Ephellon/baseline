# Proposal: fallbacks for expressions that throw

**Status:** draft; its spelling is decided. **Kind:** syntax, one of baseline's own forms: a `catch` operator.

## Summary

An expression that may throw, with what to use instead when it does, in one expression:

```javascript
const hasStdIn = !!WScript.StdIn catch false;
```

`a catch b` is `a`'s value, or `b`'s when evaluating `a` throws.

## Motivation

Windows Script Host code probes a lot: whether the host has a standard input, whether a COM class is registered, whether a file reads. Each probe is a `try` statement and a variable declared ahead of it:

```javascript
let hasStdIn = false;
try { hasStdIn = !!WScript.StdIn } catch { hasStdIn = false }

function readLine(prompt) {
    // …
    try {
        return WScript.StdIn.ReadLine();
    } catch {
        return null;
    }
}
```

The variable cannot be a `const`, and the fallback is written twice or the declaration and the `try` drift apart.

## Syntax

```
ConditionalExpression[In, Yield, Await] :
    CatchExpression[?In, ?Yield, ?Await]
    CatchExpression[?In, ?Yield, ?Await] ? AssignmentExpression[+In, ?Yield, ?Await] : AssignmentExpression[?In, ?Yield, ?Await]

CatchExpression[In, Yield, Await] :
    ShortCircuitExpression[?In, ?Yield, ?Await]
    ShortCircuitExpression[?In, ?Yield, ?Await] catch CatchExpression[?In, ?Yield, ?Await]
```

`catch` after an expression is a `SyntaxError` today: it is a reserved word, and a `catch` clause follows only a `try` block (measured 2026-12-27: `var a = f() catch null;` is refused by Node and by baseline). So no valid program changes meaning.

`catch` binds looser than `??` and `||` and tighter than `? :`, assignment and the arrow: `x = a ?? b catch c` is `x = ((a ?? b) catch c)`, and `c ? x : y catch z` is `c ? x : (y catch z)`. It is right-associative: `a catch b catch c` is `a catch (b catch c)`.

`catch` may start a line, so a chain can put one alternative on each. No line is read two ways by it: a statement cannot begin with `catch`, and the `catch` clause of a `try` statement follows a block, never an expression.

## Meaning

`a catch b` evaluates `a`. If that completes normally, its value is the expression's value, and `b` is not evaluated. If it throws, `b` is evaluated, and its value is the expression's value; if `b` throws too, that error goes on (question 2). A chain tries each alternative in turn, until one completes without throwing, as `??` tries each until one is not nullish.

The alternatives are expressions of the function they are written in: `this`, `arguments`, `await` and `yield` mean there what they mean around them. `await read() catch null` is `null` when the promise rejects.

## Examples

```javascript
const hasStdOut = !!WScript.StdOut catch false;
const hasStdIn  = !!WScript.StdIn catch false;

function readLine(prompt) {
    // …
    return WScript.StdIn.ReadLine() catch null;
}

const shell = new ActiveXObject("WScript.Shell")
    catch new ActiveXObject("Shell.Application")
    catch null;
const settings = { theme: readTheme(path) catch 'default' };
const data = JSON.parse(text) catch {};
const page = await fetchPage(url) catch null;
```

## Vanilla equivalent

```javascript
var hasStdIn;

try {
    hasStdIn = !!WScript.StdIn;
} catch(error) {
    hasStdIn = false;
}
```

In an expression position baseline would hoist the `try` into statements before it, with a temporary, as it does for other forms that need statements; never a function wrapper, which would change `this`, `arguments`, `return`, `await` and `yield` inside the alternatives.

## Restrictions

- The right side of `catch` is an expression, not a block. `{ … }` there is an object literal, so `JSON.parse(text) catch {}` falls back to an empty object, and `f() catch { log(error) }` is a `SyntaxError`.
- A `catch` operator cannot be the left side of an assignment or an update (`a catch b = c`), as no other operator's result can.

## Known issues

- **What counts as failing.** A throw, of anything. A value that is an `Error` is a value like any other (a function that builds errors to log or return is not skipped), and a throw of something that is not an `Error` (`throw 'busy'`) fails all the same (question 1).
- **Swallowing errors.** A fallback hides why the expression failed. That is the point for a probe, and a risk anywhere else; question 3 is a way to see the error.
- **A keyword without its `try`.** A reader who knows `catch` only as a clause looks for the `try` it belongs to. The operator's left side is that `try`, which the `try` statement's own form already suggests.
- **TC39.** A proposal TC39 has not taken up (`proposal-try-operator`, which began as a "safe assignment operator", `?=`) would turn an expression into a result object with a prefix `try`. A postfix `catch` does not collide with a prefix `try`; if TC39 ever gives `expr catch …` a meaning, that meaning wins (ESX wins), and this proposal changes or is withdrawn.

## Alternatives considered

**The form as first put** (2026-12-27): `~=` in a declaration, `~:` in an object literal and `~>` before an expression, each with alternatives separated by commas (`const hasStdIn ~= !!WScript.StdIn, false;`, `return ~> WScript.StdIn.ReadLine(), null;`), with the raw strings `~=` gives today moving to `.=` and `.:`. Not taken (decision 1), for these reasons:

- **The comma.** A comma already separates declarations (`const a ~= f(), b = 2`: is `b = 2` a fallback, or a second declaration?), arguments (`g(a ~= f(), b)`), object members (`{ a ~: f(), b: 1 }`) and the comma operator (`return a, null` returns `null`, so `return ~> a, null` would read two ways). Parsing the fallbacks greedily would break every one of these; the alternative symbol `:` collides with `? :` inside an alternative and with the object literal's own colon (`{ a ~: f() : null }`).
- **`.:` after a number.** `{ 1.: 'C:\temp' }` is standard code today: the key `1.` and a string holding a tab. A raw `.:` would silently lose its meaning after a numeric key, for the same reason that `1.=2` reads `1.` then `=` (`docs/GRAMMAR.md` §5.2).
- **Moving `~=`.** `~=` is built and published as raw assignment (`docs/GRAMMAR.md` §6.4); repurposing it would change the meaning of programs that use it.

## Decisions

- **The spelling, 2026-12-27:** the `catch` operator (question 1 of the first draft; asked which spelling, the user answered "`catch` operator, concur"). `~=`, `.=` and the planned `~:` keep their meanings as far as this proposal goes. [Raw string literals](raw-strings.md) and [pipe assignment](pipe-assign.md), drafted the same day, would replace `~=` and `.=` for reasons of their own.

## Open questions

1. **Throws only, or `Error` values too?** This draft recommends throws only, as written above.
2. **When every alternative throws:** does the last error go on, as written above, or is it the expression's value (`valueOrError`, as first put)? A value never throws, which suits probes; the error going on keeps a final fallback honest. This draft recommends the error going on, with a last alternative that cannot throw (`catch null`) when a value is wanted.
3. **Seeing the error:** should a fallback be able to take it, and how is that spelled? `f() catch (error) => recover(error)` reads well, but would make an arrow after `catch` mean something other than a function value, as it does everywhere else.
