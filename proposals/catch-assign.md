# Proposal: `~=` as catch assignment

**Status:** deferred, with `~:` (2026-12-27): written down and set aside. `~=` itself has since become [`~=` for BigInt arithmetic](bigint-statements.md), and `~:` with it (2027-01-01), so this form needs another spelling when it is picked up. **Kind:** syntax, one of baseline's own forms.

## Summary

Sometimes a value should be updated only if the update works: read a setting from a file, and keep the old one if the file is missing or bad. This form writes that in one statement:

```javascript
let theme = 'default';
theme ~= readTheme(path);       // still 'default' when the file is missing or bad
```

`x ~= f()` is `x = f()`, except that when `f()` throws, `x` keeps its value and the error is dropped. It is the [`catch` operator](try-fallback.md)'s compound assignment, as `??=` is `??`'s: `x ~= f()` does what `x = f() catch x` does, with the target written once. (`~=` is the spelling as drafted; see the status.)

## Motivation

An update that may fail and should leave what was there is a `try` statement with an empty `catch`:

```javascript
try {
    settings.port = Number(shell.RegRead(@'HKCU\Software\MyTool\Port'));
} catch {}
```

With the `catch` operator it is one line, but the target is written twice, and a property target's object and key are worked out twice: `settings.port = Number(shell.RegRead(…)) catch settings.port`. As `x ??= y` saves writing `x = x ?? y`, `x ~= y` saves `x = y catch x`.

## Examples

```javascript
let theme = 'default';
theme ~= readTheme(path);

settings.port ~= Number(shell.RegRead(@'HKCU\Software\MyTool\Port'));
this.#size ~= files.GetFile(path).Size;

let lines = [];
lines ~= readAllLines(log) |> %.filter(Boolean);
```

## Syntax

```
AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]
```

`~=` is one token (`docs/GRAMMAR.md` §5.2), and any expression may follow it.

## Meaning

`target ~= value` finds the target, then works out the value.

- If the value is worked out without a throw, it is stored in the target, and it is the expression's value.
- If working out the value throws, of anything (the `catch` operator's decision 2), nothing is stored, the error is dropped, and the expression's value is the target's value, read then. `??=` likewise writes only when it must.
- Only the value's own throw is caught. A throw from storing it (a setter, a read-only property in strict code) goes on, as it does for `=`.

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

Each is an early `SyntaxError`, found before the script runs:

- **A simple target.** A name or a property, not a destructuring pattern or an optional chain, as for the compound assignments.
- **Under `"ban proposals"`**, with the `catch` operator, under one feature tag.

## Known issues

- **The spelling is taken.** `~=` marks BigInt arithmetic now ([`~=` for BigInt arithmetic](bigint-statements.md), built 2026-12-27), so this form cannot use it.
- **It reads as "about".** `~` suggests "approximately", not "if it works"; in Lua and MATLAB, `~=` is "not equal". In ESX `!=` has that meaning already, and the shape of a compound assignment, an operator before `=`, says that it assigns. A reader new to it still has to learn it.
- **The fallback is not written down.** As with the `catch` operator, a dropped error hides why the update failed, and here the fallback, the old value, does not appear at all.
- **TC39.** No TC39 proposal uses `~=`. If one does, its meaning wins (ESX wins).

## Decisions

- **Deferred, 2026-12-27:** asked whether `~=` should take this meaning, the user answered "no one is using this, shelve", and "`~:` follows": `~:` is set aside with it. The questions below wait until it is picked up.

## Open questions

1. **A spelling.** `~=` was taken for BigInt arithmetic the same day, so this form needs another one.

## History

- **Where it came from.** It is near `~=`'s first proposed use in [the `catch` operator](try-fallback.md)'s history, a declaration that eats a throw: the operator took the general form, and this was drafted as its assignment.
- **The spelling, as drafted.** When this was drafted, `~=` gave raw strings (`path ~= "C:\temp"`), and [raw string literals](raw-strings.md) were about to retire them. The draft asked whether `~=` should take this meaning next ("`~=` → new function?", 2026-12-27), and planned the switch in two steps: first a version in which `~=` with a raw string warns and still works, naming the new spelling, `path = @"C:\temp"`; then this meaning, itself warning when its right side is a string literal holding a backslash, the one shape in which a line written for the old meaning would change without an error. It was deferred, and `~=` went to [BigInt arithmetic](bigint-statements.md) instead.
- **Other uses considered for `~=`:**
  - **None**, leaving it unused once its raw strings went: the safest, and the punctuator stays free for a better idea.
  - **"Not equal"**, as in Lua and MATLAB: `!=` exists.
  - **A pattern test**, `name ~= /^COM\d$/` for `/^COM\d$/.test(name)`: it would look like an assignment and assign nothing, and `.test` reads well already.
