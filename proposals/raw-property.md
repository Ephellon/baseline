# Proposal: `~:` and raw initializers

**Status:** not planned: [raw string literals](raw-strings.md) do this now, anywhere a string goes (`{ temp: @'C:\temp\' }`, `const temp = @'C:\temp\'`). This file is kept as notes. `~:` itself has since become [BigInt arithmetic's](bigint-statements.md) in an object literal (2027-01-01), as `~=` did elsewhere. **Kind:** syntax, one of baseline's own forms: raw strings beyond `~=`'s assignments (`docs/GRAMMAR.md` §6.4).

## Summary

A raw string keeps every backslash as it is written, which Windows paths need. baseline's first raw strings worked only after `~=` in an assignment (`folder ~= 'C:\temp\'`). This proposal would have added two more places:

- **`~:` in an object literal.** `{ programFiles ~: 'C:\Program Files\' }` stores `C:\Program Files\`.
- **`~=` as an initializer.** `const temp ~= 'C:\temp\'` in a declaration, and `path ~= 'C:\temp\'` as a class field.

## Motivation

Windows paths, registry keys and regular expression sources are full of backslashes, and a table of them is usually an object literal:

```javascript
const p = 'PROGRAM_FILES';

let folders = {
    [p]: 'C:\\Program Files\\',
    [p + '_32']: "C:\\Program Files (x86)\\",
};
```

Every backslash is written twice, and a forgotten one is a different character (`'C:\temp'` holds a tab). `~=` solved this for one assignment at a time (`folder ~= 'C:\temp\'`), but not inside a literal. `String.raw` cannot end in a backslash, since `` \` `` escapes the closing backtick: `` String.raw`C:\temp\` `` is a `SyntaxError` (measured 2026-12-24 in Node).

`~=` was not accepted where a value is first given, either. In the grammar, the `=` of a declaration or a class field belongs to an *initializer*, which is not an assignment expression, and `~=` was defined only as an assignment (`LeftHandSideExpression ~= RawStringLiteral`). So `const f ~= "C:\Users\"` was a `SyntaxError` ("Missing initializer in const declaration"), and so was a class field `path ~= "C:\temp\"` (measured 2026-12-24 under `baseline.eval`). A raw path had to be declared first and assigned on the next line, or not be a `const` at all.

## Examples

```javascript
const p = 'PROGRAM_FILES';

let folders = {
    [p] ~: 'C:\Program Files\',
    [p + '_32'] ~: "C:\Program Files (x86)\",
    temp ~: 'C:\Windows\Temp\',
};

const patterns = {
    number ~: '\d+(\.\d+)?',
    path ~: '^[A-Z]:\\',             // two backslashes: the pattern wants an escaped one
};

new RegExp(patterns.number).test('3.14');    // true

const users ~= "C:\Users\";

class Settings {
    folder ~= 'C:\ProgramData\MyTool\';
    static run ~= 'HKCU\Software\Microsoft\Windows\CurrentVersion\Run';
}
```

## Syntax

```
PropertyDefinition :
    …
    PropertyName ~: RawStringLiteral

LexicalBinding :
    …
    BindingIdentifier ~= RawStringLiteral

VariableDeclaration :
    …
    BindingIdentifier ~= RawStringLiteral

FieldDefinition :
    …
    ClassElementName ~= RawStringLiteral
```

`RawStringLiteral` is `~=`'s (`docs/GRAMMAR.md` §6.4): a single- or double-quoted literal whose characters are taken as written, ending at the first matching quote, with no line break inside. `~:` is one punctuator; white space may come before it (`[p] ~: '…'`), and the literal follows it. In a declaration and a field, `~=` is the punctuator `~=` already was.

`~` directly before `:` is never valid, since `~` needs an operand and `:` cannot begin one (measured: `({ a ~: 1 })` is a `SyntaxError` in JScript and in Node). `~=` after a declared name, or after a field's name, was refused too, as measured above. So no program that ran then would have changed meaning.

## Meaning

`{ key ~: "…" }` is `{ key: "…" }`, `const name ~= "…"` is `const name = "…"`, and a field `name ~= "…"` is `name = "…"`, each with the literal's characters taken exactly: a backslash is a backslash, `\n` is two characters, and the literal may end in `\`. To include the quote character, use the other quote style. Everything else is as for the ordinary form: a property's place in its literal, a computed key's evaluation, a declaration's scope, a field's evaluation per instance.

## Vanilla equivalent

Each raw literal becomes an ordinary one, with every backslash doubled:

```javascript
const p = 'PROGRAM_FILES';

let folders = {
    [p]: 'C:\\Program Files\\',
    [p + '_32']: "C:\\Program Files (x86)\\",
    temp: 'C:\\Windows\\Temp\\',
};

const users = "C:\\Users\\";

class Settings {
    folder = 'C:\\ProgramData\\MyTool\\';
    static run = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
}
```

This is what baseline would have emitted; the lexer would have read the literal raw after `~:`, and after `~=` wherever it was.

## Restrictions

Each would have been an early `SyntaxError`:

- **A raw string literal only.** `{ a ~: b }`, `{ a ~: \`…\` }` and `const a ~= b` are refused, as `a ~= b` was.
- **Not in a pattern.** An object literal that becomes a destructuring pattern (`({ a ~: 'x' } = o)`) has no values to make raw, and a declaration that destructures (`const { a } ~= '…'`) has no single name to give one to. A default value in a pattern or a parameter list (`function open(folder ~= 'C:\temp\')`) is not an initializer of this kind, for now.
- **Plain properties only.** Not with a shorthand (`{ a ~: }`), a method, a getter or a setter, a spread, or `__proto__` (`{ __proto__ ~: '…' }`, which would set no prototype).
- **Under `"ban proposals"`**, with `~=` and the other additions: `~:` and the raw initializers are part of `~=`'s feature tag, `raw-assign` (`docs/GRAMMAR.md` §9), so one ban covers them all.

## Known issues

- **No escapes at all.** A raw literal cannot hold a line break, a character written as `\u…`, or both quote characters. Those values need an ordinary string.
- **Two punctuators for one idea.** `~=` and `~:` would be the only places a raw string is read. A raw literal usable anywhere would cover every position; [raw string literals](raw-strings.md) are that literal.
- **`~` reads as "about".** The tilde means "raw" only in these two punctuators, and a reader new to baseline has to learn it.

## Decisions

Decided 2026-12-24; never built, and not planned since 2026-12-27 (see History).

- **The feature tag:** `~:` takes `~=`'s, `raw-assign`.
- **Class fields:** asked "do classes not use `=` ↔ `~=`?". They do write `=`, but a field's `=` is an initializer, not an assignment, which is why `~=` never covered it. This proposal adds `~=` there, and to declarations, which are the same kind of initializer, and which [`final`](final.md)'s form `const f ~= final "C:\Users\"`, decided the same day, needed.

## Open questions

None.

## History

On 2026-12-27 [raw string literals](raw-strings.md) replaced this proposal: one literal, `@'…'`, usable wherever a string goes, which also retires `~=`'s raw strings. `final` dropped its `~=` form with it, and writes `const f = final @"C:\Users\"`.
