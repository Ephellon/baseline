# Proposal: fallbacks for expressions that throw

**Status:** draft. **Kind:** syntax, one of baseline's own forms.

## Summary

An expression that may throw, with what to use instead when it does, in one expression:

```javascript
const hasStdIn ~= !!WScript.StdIn, false;
```

As first put, `~=` (and `~:` in object literals, `~>` before an expression) would take this meaning, and the raw strings `~=` gives today would move to `.=` and `.:`. This file weighs that form and an alternative, a `catch` operator (`!!WScript.StdIn catch false`), which has none of its parsing problems; which one, if either, is the first open question.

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

The form as first put:

```
LexicalBinding : BindingIdentifier ~= Fallbacks        // const v ~= a, b, c;
PropertyDefinition : PropertyName ~: Fallbacks         // { v ~: a, b }
UnaryExpression : ~> Fallbacks                         // return ~> a, b;
Fallbacks : AssignmentExpression { , AssignmentExpression }
```

The alternative:

```
CatchExpression[In, Yield, Await] :
    ShortCircuitExpression[?In, ?Yield, ?Await]
    ShortCircuitExpression[?In, ?Yield, ?Await] catch CatchExpression[?In, ?Yield, ?Await]
```

`catch` after an expression is a `SyntaxError` today (it is a reserved word, and a `catch` clause follows only a `try` block), so no valid program changes meaning. It binds looser than `??` and `||` and tighter than `? :`, assignment and the arrow: `x = a ?? b catch c` is `x = ((a ?? b) catch c)`.

## Meaning

Each alternative is evaluated in turn, until one completes without throwing; its value is the expression's value. A later alternative is evaluated only when the ones before it threw (short-circuit, as `??`). When the last one throws too, what happens is open (question 3): the expression's value is the last error, or the error goes on.

## Examples

```javascript
const hasStdOut = !!WScript.StdOut catch false;
const hasStdIn  = !!WScript.StdIn catch false;

function readLine(prompt) {
    // …
    return WScript.StdIn.ReadLine() catch null;
}

const shell = new ActiveXObject("WScript.Shell") catch new ActiveXObject("Shell.Application") catch null;
const settings = { theme: readTheme(path) catch 'default' };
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

- The right side of `catch` is an expression, not a block; `f() catch { … }` is a `SyntaxError` (a block there would be read as an object literal).
- `catch` may not start a line where the expression before it could end the statement (`[no LineTerminator here]`), so a misplaced `catch` clause never joins the line above.

## Known issues

- **The comma (the form as first put).** A comma already separates declarations (`const a ~= f(), b = 2` would be ambiguous: is `b = 2` a fallback, or a second declaration?), arguments (`g(a ~= f(), b)`), object members (`{ a ~: f(), b: 1 }`) and the comma operator (`return a, null` returns `null`, so `return ~> a, null` would read two ways). Parsing the fallbacks greedily would break every one of these; the alternative symbol `:` collides with `? :` inside an alternative and with the object literal's own colon (`{ a ~: f() : null }`).
- **`.:` after a number.** `{ 1.: 'C:\temp' }` is standard code today: the key `1.` and a string holding a tab. A raw `.:` would silently lose its meaning after a numeric key, for the same reason that `1.=2` reads `1.` then `=` (`docs/GRAMMAR.md` §5). `~:` has no such case.
- **Moving `~=`.** `~=` is built and published as raw assignment (`docs/GRAMMAR.md` §6.4); repurposing it changes the meaning of programs that use it. Nothing in this repository does outside its fixtures, but programs elsewhere may.
- **What counts as failing.** The form as first put also skipped an alternative whose value is an `Error` instance. That makes an `Error` impossible to use as a value (a function that builds errors to log or return would be skipped), and leaves out a throw of something that is not an `Error` (`throw 'busy'`). A throw, of anything, is the simpler line.
- **Swallowing errors.** A fallback hides why the expression failed. That is the point for a probe, and a risk anywhere else; question 4 is a way to see the error.
- **TC39.** A proposal TC39 has not taken up (`proposal-try-operator`, which began as a "safe assignment operator", `?=`) would turn an expression into a result object with a prefix `try`. A postfix `catch` does not collide with a prefix `try`; if TC39 ever gives `expr catch …` a meaning, that meaning wins (ESX wins), and this proposal changes or is withdrawn.

## Decisions

None yet.

## Open questions

1. **Which spelling:** the form as first put (`~=`, `~:`, `~>`, with raw strings moving to `.=` and `.:`), or the `catch` operator, which leaves `~=`, `.=` and the planned `~:` as they are? This draft recommends the `catch` operator, for the known issues above.
2. **Throws only, or `Error` values too?** This draft recommends throws only.
3. **When every alternative throws:** is the value the last error (`valueOrError`, as first put), or does the error go on? A value never throws, which suits probes; the error going on keeps a final fallback honest. This draft leans to the error going on, with a last alternative that cannot throw (`catch null`) when a value is wanted.
4. **Seeing the error:** should a fallback be able to take it, as `f() catch (error) => recover(error)`?
