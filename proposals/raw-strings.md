# Proposal: raw string literals

**Status:** built (2026-12-27). `docs/GRAMMAR.md` §5.6 describes it; the fixtures are `40-raw-strings` and the `raw-string-*` errors. **Kind:** syntax, one of baseline's own forms: `@"…"` and `@'…'`.

## Summary

In an ordinary JavaScript string, a backslash starts an escape: `'C:\temp'` holds a tab, since `\t` is one. A raw string, written with `@` before its opening quote, keeps every backslash as it is written:

```javascript
const temp = @'C:\temp\';
const folders = { programFiles: @'C:\Program Files\' };
fso.FolderExists(@"C:\Users\Public");
```

It is a string literal like any other, so it goes wherever a string does.

## Motivation

Windows paths, registry keys and regular expression sources are full of backslashes. In an ordinary string every one is written twice, and a forgotten one is a different character (`'C:\temp'` holds a tab). Paths are written everywhere in Windows Script Host code: an argument (`fso.FolderExists('C:\\temp')`), a comparison (`path === 'C:\\Windows'`), a `case`, an array element, a return value, a default parameter, a concatenation (`'C:\\Users\\' + name`).

A literal is the unit the language already has for "a string written here". Making the literal raw covers every position at once, with one rule to learn.

## Examples

```javascript
const temp = @'C:\temp\';

const folders = {
    [p]: @'C:\Program Files\',
    [p + '_32']: @"C:\Program Files (x86)\",
    temp: @'C:\Windows\Temp\',
};

if(fso.FolderExists(@'C:\Windows\Temp\'))
    log(@'C:\Windows\Temp\' + name);

const run = @'HKCU\Software\Microsoft\Windows\CurrentVersion\Run';
shell.RegWrite(run + @'\MyTool', command);

const number = new RegExp(@'\d+(\.\d+)?');
const quoted = @"say ""hi""";                // say "hi"

switch(root) {
    case @'C:\': …
}

class Settings {
    folder = @'C:\ProgramData\MyTool\';
}

const users = final @"C:\Users\";           // with final (final.md)
```

## Syntax

```
StringLiteral ::
    …
    RawStringLiteral

RawStringLiteral ::
    @" RawDoubleStringCharacters? "
    @' RawSingleStringCharacters? '

RawDoubleStringCharacter ::
    SourceCharacter but not one of " or LineTerminator
    ""

RawSingleStringCharacter ::
    SourceCharacter but not one of ' or LineTerminator
    ''
```

A raw literal is one token: `@` directly followed by a quote, with nothing between them. Inside it, two quotes of its own kind stand for one (`@"say ""hi"""` is `say "hi"`), as in C#'s verbatim strings, which this follows.

`@` directly before a quote is a `SyntaxError` today, in standard code and under the decorators baseline accepts (`docs/GRAMMAR.md` §6.6), where `@` is followed by a name, a member chain, a call or a parenthesized expression, never a string. Measured 2026-12-27: `var p = @"C:\temp\";` and `var p = @'C:\temp';` are refused by Node and by baseline, and so is `class A { @"x"() {} }`. So no valid program changes meaning.

## Meaning

A raw literal's value is its characters between the quotes, each doubled quote read as one. Nothing is an escape: `@'\n'` is two characters, `@'\x41'` four, and the literal may end in `\`. Everything else is as for an ordinary string literal, which it is: it can be a property name (`{ @'C:\': 'system' }`), a module's path in an `import`, a `case` label, a computed key.

## Vanilla equivalent

Each raw literal becomes an ordinary one, with every backslash doubled and every doubled quote escaped:

```javascript
const temp = 'C:\\temp\\';
const quoted = "say \"hi\"";

if(fso.FolderExists('C:\\Windows\\Temp\\'))
    log('C:\\Windows\\Temp\\' + name);
```

This is what baseline emits. The lexer, the part that reads the characters of the source, reads the literal raw; nothing after it sees a difference.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **No line break inside** (decision 3).
- **Not a directive.** The directives at the top of a file (`"use strict"`) are ordinary string literals only, and a raw literal ends them: `@"use strict"` and `@"use module"` are expression statements, never a directive or one of baseline's flags.
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `raw-string`.

## `~=` and `~:`

- **`~=` with a string**, the older way to write a raw string (`path ~= "C:\x"`, `docs/GRAMMAR.md` §6.4), was deprecated, with a warning that named the new spelling (`path = @"C:\x"`), and is refused since 2027-01-01 (decision 2). `~=` is [BigInt arithmetic](bigint-statements.md) now, with `~:` beside it for an object literal's properties.
- **[`~:` and raw initializers](raw-property.md)** are not planned: `{ temp ~: 'C:\temp\' }` is `{ temp: @'C:\temp\' }`, and `const temp ~= 'C:\temp\'` is `const temp = @'C:\temp\'`.
- **[`final`](final.md)** needs no raw form of its own: `const f = final @"C:\Users\"` is an ordinary `final` before an ordinary literal.

## Known issues

- **`@` also starts a decorator.** The two never meet: a decorator is `@` followed by a name or by `(` (`docs/GRAMMAR.md` §6.6), never by a string, so the character after `@` decides which one it is. Next to a decorator, a string follows a name, `(` or `)`, never the `@` itself: measured 2026-12-27, baseline parses `@dec "m"() {}`, `@dec"m"() {}`, `@dec("x") m() {}` and `@(dec)"m"() {}` in a class body, and refuses `@"m"() {}` and `@ "m"() {}`. None of the four changes, and a raw literal can even be a decorator's argument (`@dec(@'C:\temp\')`). `@ "x"`, with a space, stays a `SyntaxError`. If TC39 ever lets a decorator begin with a string, that meaning wins (ESX wins), and this proposal changes.
- **Reading it.** `@` means "raw" only directly before a quote. It is C#'s spelling for the same thing, which Windows developers know from .NET.
- **No escapes at all.** A raw literal cannot hold a line break or a character written as an escape. Those values need an ordinary string, or one joined to it.

## Decisions

Decided 2026-12-27, the user concurring with the draft "as long as it doesn't collide with decorators" (it does not: see Known issues).

1. **`@"…"`** for raw strings, and [`~:` and raw initializers](raw-property.md) not planned.
2. **`~=`'s raw strings retire** after one published version that warns. Asked the same day what `~=` becomes then ("`~=` → new function?"): it became [`~=` for BigInt arithmetic](bigint-statements.md), built the same day; the use first drafted for it, [`~=` as catch assignment](catch-assign.md), is deferred, and `~:` with it. They retired on 2027-01-01, when `~:` became BigInt arithmetic's too (the user: "some code still references `~=` as belonging to string literals").
3. **Line breaks:** refused, as `~=` refuses them. A multi-line form can be added later without changing any literal that parses.
4. **Doubled quotes:** two quotes of the literal's own kind stand for one, as in C#.

## Open questions

None.

## History

Raw strings came first through `~=`, which makes the string raw on the right of an assignment only (`folder ~= 'C:\temp\'`). [`~:` and raw initializers](raw-property.md), decided first and never built, would have added object literals, declarations and class fields: four positions and two new punctuators, with doubled backslashes still everywhere else. This proposal replaced both with one literal (2026-12-27).

Other spellings considered:

- `` String.raw`…` ``: standard, but it cannot end in a backslash (`` String.raw`C:\temp\` `` is a `SyntaxError`, measured 2026-12-27 in Node and baseline), it reads `${` as a substitution, and it is a call, not a literal, so a property name (other than a computed one) or a module's path cannot be one.
- `r"…"`, as in Python: a name before a string is a `SyntaxError` today, but `r` is a common variable name, and `` r`…` `` would be a tagged template that looks the same.
- `#"…"#`, as in Swift: `#` already begins private names, and the closing `#` is one more character to forget.
- `~=` and `~:`, as decided in [`~:` and raw initializers](raw-property.md): two punctuators and four positions, with doubled backslashes everywhere else.
