# Proposal: `~=` as catch assignment

**Status:** deferred, with `~:` (2026-12-27). **Kind:** syntax, one of baseline's own forms: a new use for `~=` once [raw string literals](raw-strings.md) retire its raw strings.

**See also:** [`~=` for BigInt arithmetic](bigint-statements.md), a draft of the same day that would take `~=` for another use; this one would then need another spelling.

## Summary

`x ~= f()` is `x = f()`, except that when `f()` throws, `x` keeps its value and the error is dropped. It is the [`catch` operator](try-fallback.md)'s compound assignment, as `??=` is `??`'s: `x ~= f()` does what `x = f() catch x` does, with the target written once.

```javascript
let theme = 'default';
theme ~= readTheme(path);       // still 'default' when the file is missing or bad
```

## Motivation

An update that may fail and should leave what was there is a `try` statement with an empty `catch`:

```javascript
try {
    settings.port = Number(shell.RegRead(@'HKCU\Software\MyTool\Port'));
} catch {}
```

With the `catch` operator it is one line, but the target is written twice, and a member target's object and key are evaluated twice: `settings.port = Number(shell.RegRead(…)) catch settings.port`. As `x ??= y` saves writing `x = x ?? y`, `x ~= y` saves `x = y catch x`.

It is also near `~=`'s first proposed use, a declaration that eats a throw (under Alternatives considered in [the `catch` operator](try-fallback.md)): the operator took the general form, and this is its assignment.

## Syntax

```
AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]
```

`~=` is the punctuator it is today (`docs/GRAMMAR.md` §5.2); only what may follow it changes, from a raw string literal to any expression.

## Meaning

`target ~= value` evaluates the target reference, then the value.

- If the value completes normally, it is stored in the target, and it is the expression's value.
- If evaluating the value throws, of anything (the `catch` operator's decision 2), nothing is stored, the error is dropped, and the expression's value is the target's value, read then. `??=` likewise writes only when it must.
- Only the value's evaluation is caught. A throw from storing it (a setter, a read-only property in strict code) goes on, as it does for `=`.

## Examples

```javascript
let theme = 'default';
theme ~= readTheme(path);

settings.port ~= Number(shell.RegRead(@'HKCU\Software\MyTool\Port'));
this.#size ~= files.GetFile(path).Size;

let lines = [];
lines ~= readAllLines(log) |> %.filter(Boolean);
```

## Vanilla equivalent

```javascript
var theme = 'default';

try {
    theme = readTheme(path);
} catch(error) {
    /* theme keeps its value */
}

var _o = settings, _v, _ok = true;

try {
    _v = Number(shell.RegRead("HKCU\\Software\\MyTool\\Port"));
} catch(error) {
    _ok = false;
}

if(_ok)
    _o.port = _v;
```

The store stays outside the `try`, so only the value's throw is caught.

## Restrictions

Each is an early `SyntaxError`:

- **A simple target.** An identifier or a member expression, not a pattern or an optional chain, as for the compound assignments.
- **Under `"ban proposals"`**, with the `catch` operator, under one feature tag.

## The switch from raw strings

Today `~=` takes a raw string literal: `path ~= "C:\temp"` stores `C:\temp`. A line written for that meaning, left as it is, would compile under this one with an ordinary string, whose `\t` is a tab: a change with no error. So the switch comes in two steps:

1. **A version in which `~=` with a raw literal warns** and still works ([raw string literals](raw-strings.md), decision 2), naming the new spelling, `path = @"C:\temp"`.
2. **Then this meaning.** It too warns when its right side is a string literal holding a backslash, the one shape in which a line written for the old meaning changes without an error.

## Known issues

- **It reads as "about".** `~` suggests "approximately", not "if it works"; in Lua and MATLAB, `~=` is "not equal". In ESX `!=` has that meaning already, and the shape of a compound assignment, an operator before `=`, says that it assigns. A reader new to it still has to learn it.
- **The fallback is not written down.** As with the `catch` operator, a dropped error hides why the update failed, and here the fallback, the old value, does not appear at all.
- **Other uses considered for `~=`:**
  - **None**, leaving it unused once its raw strings go: the safest, and the punctuator stays free for a better idea.
  - **"Not equal"**, as in Lua and MATLAB: `!=` exists.
  - **A pattern test**, `name ~= /^COM\d$/` for `/^COM\d$/.test(name)`: it would look like an assignment and assign nothing, and `.test` reads well already.
- **TC39.** No TC39 proposal uses `~=`. If one does, its meaning wins (ESX wins).

## Decisions

- **Deferred, 2026-12-27:** asked whether `~=` should take this meaning, the user answered "no one is using this, shelve", and "`~:` follows": `~:` is set aside with it. Until this is picked up, `~=` has no use once its raw strings retire, and is refused. The questions below wait until then.

## Open questions

1. **Give `~=` this meaning** (asked "`~=` → new function?", 2026-12-27)? This draft recommends it, over leaving `~=` unused.
2. **The switch:** the two steps above, or a version that refuses `~=` in between, which leaves no warning to miss but takes one version longer?
