# Proposal: `~:` and raw initializers

**Status:** not planned. **Kind:** syntax, one of baseline's own forms: raw strings beyond `~=`'s assignments (`docs/GRAMMAR.md` §6.4).

**Replaced** on 2026-12-27 by [raw string literals](raw-strings.md), a literal usable anywhere, which retires `~=`'s raw strings too: `{ temp: @'C:\temp\' }`, `const temp = @'C:\temp\'`. This file is kept as notes.

## Summary

Two places gain the raw string literal that `~=` takes, in which a backslash is an ordinary character:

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

Every backslash is written twice, and a forgotten one is a different character (`'C:\temp'` holds a tab). `~=` solves this for one assignment at a time (`folder ~= 'C:\temp\'`), but not inside a literal. `String.raw` cannot end in a backslash, since `` \` `` escapes the closing backtick: `` String.raw`C:\temp\` `` is a `SyntaxError` (measured 2026-12-24 in Node).

`~=` is not accepted where a value is first given, either. In the grammar, the `=` of a declaration or a class field belongs to an *initializer*, which is not an assignment expression, and `~=` is defined only as an assignment (`LeftHandSideExpression ~= RawStringLiteral`). So today `const f ~= "C:\Users\"` is a `SyntaxError` ("Missing initializer in const declaration"), and so is a class field `path ~= "C:\temp\"` (measured 2026-12-24 under `baseline.eval`). A raw path has to be declared first and assigned on the next line, or not be a `const` at all.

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

`RawStringLiteral` is `~=`'s (`docs/GRAMMAR.md` §6.4): a single- or double-quoted literal whose characters are taken as written, ending at the first matching quote, with no line terminator inside. `~:` is one punctuator; white space may come before it (`[p] ~: '…'`), and the literal follows it. In a declaration and a field, `~=` is the punctuator `~=` already is.

`~` directly before `:` is never valid today, since `~` needs an operand and `:` cannot begin one (measured: `({ a ~: 1 })` is a `SyntaxError` in JScript and in Node). `~=` after a binding name in a declaration, or after a field's name, is refused today too, as measured above. So no program that parses changes meaning.

## Meaning

`{ key ~: "…" }` is `{ key: "…" }`, `const name ~= "…"` is `const name = "…"`, and a field `name ~= "…"` is `name = "…"`, each with the literal's characters taken exactly: a backslash is a backslash, `\n` is two characters, and the literal may end in `\`. To include the quote character, use the other quote style. Everything else is as for the ordinary form: a property's place in its literal, a computed key's evaluation, a declaration's scope and temporal dead zone, a field's evaluation per instance.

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

This is what baseline would emit; the lexer reads the literal raw after `~:`, and after `~=` wherever it is.

## Restrictions

Each is an early `SyntaxError`:

- **A raw string literal only.** `{ a ~: b }`, `{ a ~: \`…\` }` and `const a ~= b` are refused, as `a ~= b` is.
- **Not in a pattern.** An object literal that becomes a destructuring pattern (`({ a ~: 'x' } = o)`) has no values to make raw, and a declaration that destructures (`const { a } ~= '…'`) has no single name to give one to. A default value in a pattern or a parameter list (`function open(folder ~= 'C:\temp\')`) is not an initializer of this kind, for now.
- **Plain properties only.** Not with a shorthand (`{ a ~: }`), a method, a getter or a setter, a spread, or `__proto__` (`{ __proto__ ~: '…' }`, which would set no prototype).
- **Under `"ban proposals"`**, with `~=` and the other additions: `~:` and the raw initializers are part of `~=`'s feature tag, `raw-assign` (`docs/GRAMMAR.md` §9), so one ban covers them all.

## Known issues

- **No escapes at all.** A raw literal cannot hold a line break, a character written as `\u…`, or both quote characters. Those values need an ordinary string.
- **Two punctuators for one idea.** `~=` and `~:` are the only places a raw string is read. A raw literal usable anywhere (`r'…'`, as in Python) would cover every position, but every new prefix on a string risks colliding with TC39's plans, while `~=` and `~:` are punctuators no valid program has.
- **`~` reads as "about".** The tilde means "raw" only in these two punctuators, and a reader new to baseline has to learn it.

## Decisions

Decided 2026-12-24; not built, and not planned since 2026-12-27 (see the top).

- **The feature tag:** `~:` takes `~=`'s, `raw-assign`.
- **Class fields:** asked "do classes not use `=` ↔ `~=`?". They do write `=`, but a field's `=` is an initializer, not an assignment, which is why `~=` never covered it. This proposal adds `~=` there, and to declarations, which are the same kind of initializer and which [`final`](final.md)'s decided form `const f ~= final "C:\Users\"` needs.

## Open questions

None.
