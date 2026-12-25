# Proposal: `~:` raw-string properties

**Status:** draft. **Kind:** syntax, one of baseline's own forms: the object-literal partner of `~=` (`docs/GRAMMAR.md` §6.4).

## Summary

`~:` is to an object literal what `~=` is to an assignment: the property's value is a raw string literal, in which a backslash is an ordinary character. `{ programFiles ~: 'C:\Program Files\' }` stores `C:\Program Files\`.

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

## Syntax

```
PropertyDefinition :
    …
    PropertyName ~: RawStringLiteral
```

`RawStringLiteral` is `~=`'s (`docs/GRAMMAR.md` §6.4): a single- or double-quoted literal whose characters are taken as written, ending at the first matching quote, with no line terminator inside. `~:` is one punctuator; white space may come before it (`[p] ~: '…'`), and the literal follows it.

`~` directly before `:` is never valid today, since `~` needs an operand and `:` cannot begin one (measured: `({ a ~: 1 })` is a `SyntaxError` in JScript and in Node). So the punctuator cannot change the meaning of any program that parses.

## Meaning

`{ key ~: "…" }` is `{ key: "…" }` with the literal's characters taken exactly: a backslash is a backslash, `\n` is two characters, and the literal may end in `\`. To include the quote character, use the other quote style. Everything else about the property is as for `key: value`: its place in the literal, a computed key's evaluation, enumerability.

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

const keys = {
    run ~: 'HKCU\Software\Microsoft\Windows\CurrentVersion\Run',
};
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
```

This is what baseline would emit; the lexer reads the literal raw after `~:`, as it does after `~=`.

## Restrictions

Each is an early `SyntaxError`:

- **A raw string literal only.** `{ a ~: b }` and `{ a ~: \`…\` }` are refused, as `a ~= b` is.
- **Not in a pattern.** An object literal that becomes a destructuring pattern (`({ a ~: 'x' } = o)`) has no values to make raw.
- **Plain properties only.** Not with a shorthand (`{ a ~: }`), a method, a getter or a setter, a spread, or `__proto__` (`{ __proto__ ~: '…' }`, which would set no prototype).
- **Under `"ban proposals"`**, with `~=` and the other additions.

## Known issues

- **No escapes at all.** A raw literal cannot hold a line break, a character written as `\u…`, or both quote characters. Those values need an ordinary string.
- **Two forms for one idea.** `~=` and `~:` are the only places a raw string is read. A raw literal usable anywhere (`r'…'`, as in Python) would cover both, but every new prefix on a string risks colliding with TC39's plans, while `~=` and `~:` are punctuators no valid program has.
- **`~` reads as "about".** The tilde means "raw" only in these two punctuators, and a reader new to baseline has to learn it.

## Open questions

- **One feature tag or two.** Should `~:` share `raw-assign`'s feature tag (`docs/GRAMMAR.md` §9), so one ban covers both, or get its own, `raw-property`?
- **Class fields.** Should a field take a raw value too, and with which form: `path ~= 'C:\temp\'` in a class body, where `~=` already reads as an assignment?
