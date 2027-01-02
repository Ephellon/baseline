# Proposal: fallbacks for expressions that throw

**Status:** built (2026-12-27); its [statement form](#upgrade-the-statement-form) is planning (2027-01-01). `docs/GRAMMAR.md` §6.7 describes it, and `docs/PROOF.md` R-CATCH-1 how it is compiled; the fixtures are `41-catch-expressions` and the `catch-*` errors. **Kind:** syntax, one of baseline's own forms: a `catch` operator.

## Summary

Some expressions throw an error instead of giving a value: reading a file that is missing, or asking Windows for something a computer does not have. `catch` after such an expression gives a value to use instead:

```javascript
const hasStdIn = !!WScript.StdIn catch false;
```

`a catch b` is `a`'s value, or `b`'s when working out `a` throws.

## Motivation

Windows Script Host code checks a lot of things this way: whether the host has a standard input, whether a COM class is installed, whether a file reads. Without the operator, each check is a `try` statement, with a variable declared ahead of it:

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

The variable cannot be a `const`, and the fallback is written twice, or the declaration and the `try` drift apart.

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
const strict = JSON.parse(text) catch JSON.parse(repair(text));   // the second error goes on
```

## Syntax

```
ConditionalExpression[In, Yield, Await] :
    CatchExpression[?In, ?Yield, ?Await]
    CatchExpression[?In, ?Yield, ?Await] ? AssignmentExpression[+In, ?Yield, ?Await] : AssignmentExpression[?In, ?Yield, ?Await]

CatchExpression[In, Yield, Await] :
    ShortCircuitExpression[?In, ?Yield, ?Await]
    ShortCircuitExpression[?In, ?Yield, ?Await] catch CatchExpression[?In, ?Yield, ?Await]
```

`catch` after an expression is a `SyntaxError` in standard JavaScript: it is a reserved word, and a `catch` clause follows only a `try` block (measured 2026-12-27: `var a = f() catch null;` is refused by Node). So no valid program changes meaning.

`catch` binds looser than `??` and `||` and tighter than `? :`, assignment and the arrow: `x = a ?? b catch c` is `x = ((a ?? b) catch c)`, and `c ? x : y catch z` is `c ? x : (y catch z)`. It groups from the right: `a catch b catch c` is `a catch (b catch c)`.

`catch` may start a line, so a chain can put one alternative on each. No line is read two ways by it: a statement cannot begin with `catch`, and the `catch` clause of a `try` statement follows a block, never an expression.

## Meaning

`a catch b` works out `a`. If that finishes without throwing, its value is the expression's value, and `b` is never worked out. If it throws, `b` is worked out, and its value is the expression's value; if `b` throws too, that error goes on, out of the expression (decision 3). A chain tries each alternative in turn, until one finishes without throwing, as `??` tries each until one is not `null` or `undefined`. And as `null ?? void 0 ?? 123` ends with a value that is neither, a chain that must give a value ends with one that cannot throw.

Only a throw fails (decision 2). A value is a value, an `Error` included: `new Error() catch "abc"` is the `Error`, since making one throws nothing, while `(throw new Error()) catch "abc"` is `"abc"`.

The alternatives are expressions of the function they are written in: `this`, `arguments`, `await` and `yield` mean there what they mean around them. `await read() catch null` is `null` when the promise is rejected.

## Vanilla equivalent

```javascript
var hasStdIn;

try {
    hasStdIn = !!WScript.StdIn;
} catch(error) {
    hasStdIn = false;
}
```

Where the operator is part of a larger expression, baseline moves the `try` into statements before it, with a hidden variable, as it does for other forms that need statements; never a function wrapped around it, which would change `this`, `arguments`, `return`, `await` and `yield` inside the alternatives.

A chain groups from the right, so each alternative is a `try` inside the `catch` of the one before it. In standard JavaScript, with a function around the tries so the line stays one expression:

```javascript
const hasStdIn = !!WScript.StdIn catch globalThis.getStdIn() catch false;

//// //// //// ////
const hasStdIn = (() => { try { return !!WScript.StdIn; } catch { try { return globalThis.getStdIn(); } catch { return false; } } })();
```

The function is fine here, where nothing inside it reads `this`, `arguments`, `await` or `yield`; baseline still writes the tries as statements, as above. And `!!` binds tighter than `catch`, so it turns only `WScript.StdIn` into a boolean: when `getStdIn()` is used, the result is its value as it is, such as `0` or `"x"`. `!!(WScript.StdIn catch globalThis.getStdIn() catch false)` makes a boolean of whichever alternative gives the value.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **The right side is an expression, not a block.** `{ … }` there is an object literal, so `JSON.parse(text) catch {}` falls back to an empty object, and `f() catch { log(error) }` is refused.
- **Not an assignment target.** A `catch` operator cannot be the left side of an assignment or an update (`a catch b = c`), as no other operator's result can.
- **A throw expression before `catch` is in parentheses**, as before any other binary operator (`docs/GRAMMAR.md` §6.5): `throw a catch b` is refused; write `(throw a) catch b`.

## Known issues

- **Swallowing errors.** A fallback hides why the expression failed. That is the point for a check, and a risk anywhere else. The error is not offered to the fallback (decision 4): a `try` statement gives it, as it always has.
- **A keyword without its `try`.** A reader who knows `catch` only as a clause looks for the `try` it belongs to. The operator's left side is that `try`, which the `try` statement's own form already suggests.
- **TC39.** A proposal TC39 has not taken up (`proposal-try-operator`, which began as a "safe assignment operator", `?=`) would turn an expression into a result object with a `try` in front. A `catch` after the expression does not collide with a `try` before it; if TC39 ever gives `expr catch …` a meaning, that meaning wins (ESX wins), and this proposal changes or is withdrawn.

## Upgrade: the statement form

Planning: decided 2027-01-01, when the user chose it among three upgrades put to them ("Statement form"), and not built yet.

A cleanup line often needs only that a throw be dropped: deleting a temporary file that may already be gone, closing a stream that may be closed. There the fallback can be left out:

```javascript
files.DeleteFile(temp) catch;
stream.Close() catch;
a() catch b() catch;           // tries a(), then b(), and drops b()'s throw
```

- **Where:** a `catch` with nothing after it ends an expression statement: it comes right before the statement's `;`, before the `}` that closes its block, or at the end of the file, where a statement may end without one. A line break after it doesn't end it: `cleanup() catch` with `next()` on the line below is `cleanup() catch next()`, as it is today, since a `catch` operator may start a line.
- **Meaning:** the expression is worked out, and a throw from it is dropped, as `try { expression } catch {}` drops it. Only the last link of a chain may be bare.
- **Only as a statement:** `const x = f() catch;` and `g(f() catch)` are `SyntaxError`s, since a value is needed there; write `catch void null`.
- **Grammar:** `ExpressionStatement : CatchExpression catch ;`, with §12.10's rules for where a `;` may be left out.

`f() catch;` is a `SyntaxError` today, in standard code and in baseline, and so is `{ f() catch }` (measured 2027-01-01), so no valid program changes meaning.

The other two upgrades put to the user were not taken: a warning when the left side cannot throw, or is a promise no one awaits, and a filter for the kinds of error that fall back.

## Decisions

All decided 2026-12-27, and built the same day.

1. **The spelling:** the `catch` operator (asked which spelling, the user answered "`catch` operator, concur"). The other spellings are under History: for a `try` expression, the user would "prefer TC39 proposal".
2. **What fails:** a throw only, of anything ("only `throw` as failure: yes"). A value that is an `Error` is a value.
3. **When every alternative throws:** the last error goes on, thrown out of the expression and so out of the assignment it is in, not given as the value ("last error as value: no; throw from assignment"). A chain that must give a value ends with one that cannot throw, as `null ?? void 0 ?? 123` ends with a value that is not nullish.
4. **Seeing the error:** no form for it ("no; a standard `try....catch` block already does that, or the user can just wrap the expression").

## Open questions

None.

## History

**The form as first put** (2026-12-27): `~=` in a declaration, `~:` in an object literal and `~>` before an expression, each with alternatives separated by commas (`const hasStdIn ~= !!WScript.StdIn, false;`, `return ~> WScript.StdIn.ReadLine(), null;`), with the raw strings `~=` gave then moving to `.=` and `.:`. Not taken (decision 1), for these reasons:

- **The comma.** A comma already separates declarations (`const a ~= f(), b = 2`: is `b = 2` a fallback, or a second declaration?), arguments (`g(a ~= f(), b)`), object members (`{ a ~: f(), b: 1 }`) and the comma operator (`return a, null` returns `null`, so `return ~> a, null` would read two ways). Reading the fallbacks greedily would break every one of these; the other symbol offered, `:`, collides with `? :` inside an alternative and with the object literal's own colon (`{ a ~: f() : null }`).
- **`.:` after a number.** `{ 1.: 'C:\temp' }` is standard code: the key `1.` and a string holding a tab. A raw `.:` would silently lose its meaning after a numeric key, for the same reason that `1.=2` reads `1.` then `=` (`docs/GRAMMAR.md` §5.2).
- **Moving `~=`.** `~=` was built and published as raw assignment (`docs/GRAMMAR.md` §6.4); giving it another meaning would have changed the meaning of programs that used it.

[Raw string literals](raw-strings.md), decided the same day, replaced `~=`'s raw strings; [`~=` as catch assignment](catch-assign.md), a new use for `~=`, is deferred.

**A `try` expression** (offered 2026-12-27): `const e = try !!WScript.StdIn try false;`, `try` before the first alternative and between the others. It reads as "try this, then try that", and it is free in standard JavaScript (measured 2026-12-27: `var e = try a try false;` is refused by Node and by baseline). Not taken (decision 1): a `try` expression, if baseline ever accepts one, is TC39's. The reasons:

- **TC39's `try` operator.** `proposal-try-operator` spells `try expr`, with the `try` in front, which turns the expression into a result object. A `try` expression here would take the same word in the same place with another meaning; if TC39 adopts its operator, that meaning wins (ESX wins), and every `try … try …` changes. A `catch` after the expression sits where TC39's form never does.
- **The start of a statement.** There `try` is the `try` statement, so a `try` expression could not begin one: `try a try b;` would be written `(try a try b);`.
- **A value that cannot fail.** `try false` tries something that cannot throw; `catch false` reads as what happens when the left side does.

**2027-01-01:** the statement form was decided, from three upgrades the user was offered; it is planning.
