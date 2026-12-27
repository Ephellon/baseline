# Proposal: raw string literals

**Status:** built (2026-12-27): `docs/GRAMMAR.md` §5.6 describes it, and §6.4 `~=`'s raw strings, now deprecated; the fixtures are `40-raw-strings` and the `raw-string-*` errors. **Kind:** syntax, one of baseline's own forms: `@"…"` and `@'…'`, in place of `~=`'s raw strings (`docs/GRAMMAR.md` §6.4) and [`~:` and raw initializers](raw-property.md).

## Summary

A string literal written `@"…"` or `@'…'` takes its characters as written: a backslash is a backslash. It is a literal, so it goes wherever a string does:

```javascript
const temp = @'C:\temp\';
const folders = { programFiles: @'C:\Program Files\' };
fso.FolderExists(@"C:\Users\Public");
```

It replaces `~=` and `~:`, which each give a raw string in one position.

## Motivation

Windows paths, registry keys and regular expression sources are full of backslashes. In an ordinary string every one is written twice, and a forgotten one is a different character (`'C:\temp'` holds a tab).

`~=` makes the string raw on the right of an assignment only (`folder ~= 'C:\temp\'`). [`~:` and raw initializers](raw-property.md), decided first and never built, would have added object literals, declarations and class fields: four positions and two punctuators. Every other place a path is written still doubles its backslashes: an argument (`fso.FolderExists('C:\\temp')`), a comparison (`path === 'C:\\Windows'`), a `case`, an array element, a return value, a default parameter, a concatenation (`'C:\\Users\\' + name`). In Windows Script Host code these are most of the places.

A literal is the unit the language already has for "a string written here". Making the literal raw covers every position at once, with one rule to learn.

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

A raw literal's value is its characters between the quotes, each doubled quote read as one. Nothing is an escape: `@'\n'` is two characters, `@'\x41'` four, and the literal may end in `\`. Everything else is as for an ordinary string literal, which it is: it can be a property name (`{ @'C:\': 'system' }`), a module specifier, a `case` label, a computed key.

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

const users = final @"C:\Users\";           // final.md's const f ~= final "C:\Users\"
```

## Vanilla equivalent

Each raw literal becomes an ordinary one, with every backslash doubled and every doubled quote escaped:

```javascript
const temp = 'C:\\temp\\';
const quoted = "say \"hi\"";

if(fso.FolderExists('C:\\Windows\\Temp\\'))
    log('C:\\Windows\\Temp\\' + name);
```

This is what baseline would emit. The lexer reads the literal raw; nothing after the lexer sees a difference.

## Restrictions

Each is an early `SyntaxError`:

- **No line terminator inside**, as in `~=`'s literal (decision 3).
- **Not a directive.** The directive prologue holds ordinary string literals only, and a raw literal ends it: `@"use strict"` and `@"use module"` are expression statements, never a directive or one of baseline's flags.
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `raw-string`. `raw-assign` (`docs/GRAMMAR.md` §9) goes when `~=`'s raw strings do.

## What `~=` and `~:` become

- **`~=`** is built and published (`docs/GRAMMAR.md` §6.4). `path ~= "C:\x"` is `path = @"C:\x"`. `~=` with a raw literal stays for one published version, with a warning that names the new spelling, and then gives raw strings no more (decision 2): it is refused. A new use for it, [`~=` as catch assignment](catch-assign.md), is deferred, and another, [`~=` for BigInt arithmetic](bigint-statements.md), is a draft. Nothing in this repository uses it outside its own fixtures and documentation.
- **[`~:` and raw initializers](raw-property.md)**, decided but never built, are not planned now: `{ temp ~: 'C:\temp\' }` is `{ temp: @'C:\temp\' }`, and `const temp ~= 'C:\temp\'` is `const temp = @'C:\temp\'`.
- **[`final`](final.md)'s raw forms** need no grammar of their own: `const f ~= final "C:\Users\"` is `const f = final @"C:\Users\"`, an ordinary `final` before an ordinary literal. `final.md` says so.

## Known issues

- **`@` also starts a decorator.** The two never meet: a decorator is `@` followed by a name or by `(` (`docs/GRAMMAR.md` §6.6), never by a string, so the character after `@` decides which one it is. Next to a decorator, a string follows a name, `(` or `)`, never the `@` itself: measured 2026-12-27, baseline parses `@dec "m"() {}`, `@dec"m"() {}`, `@dec("x") m() {}` and `@(dec)"m"() {}` in a class body, and refuses `@"m"() {}` and `@ "m"() {}`. None of the four changes, and a raw literal can even be a decorator's argument (`@dec(@'C:\temp\')`). `@ "x"`, with a space, stays a `SyntaxError`. If TC39 ever lets a decorator begin with a string, that meaning wins (ESX wins), and this proposal changes.
- **Reading it.** `@` means "raw" only directly before a quote. It is C#'s spelling for the same thing, which Windows developers know from .NET.
- **No escapes at all.** A raw literal cannot hold a line break or a character written as an escape. Those values need an ordinary string, or one joined to it.
- **Other spellings considered:**
  - `` String.raw`…` ``: standard, but it cannot end in a backslash (`` String.raw`C:\temp\` `` is a `SyntaxError`, measured 2026-12-27 in Node and baseline), it reads `${` as a substitution, and it is a call, not a literal, so a property name (other than a computed one) or a module specifier cannot be one.
  - `r"…"`, as in Python: an identifier before a string is a `SyntaxError` today, but `r` is a common variable name, and `` r`…` `` would be a tagged template that looks the same.
  - `#"…"#`, as in Swift: `#` already begins private names, and the closing `#` is one more character to forget.
  - `~=` and `~:`, as decided in [`~:` and raw initializers](raw-property.md): two punctuators and four positions, with doubled backslashes everywhere else.

## Decisions

Decided 2026-12-27, the user concurring with the draft "as long as it doesn't collide with decorators" (it does not: see Known issues); implementation is deferred.

1. **`@"…"` in place of `~=` and `~:`**, and [`~:` and raw initializers](raw-property.md) not planned now.
2. **`~=`'s raw strings retire** after one published version that warns. What `~=` becomes then was asked the same day ("`~=` → new function?"): nothing for now, so it is refused. The use drafted for it, [`~=` as catch assignment](catch-assign.md), is deferred, and `~:` with it.
3. **Line breaks:** refused, as `~=` refuses them. A multi-line form can be added later without changing any literal that parses.
4. **Doubled quotes:** two quotes of the literal's own kind stand for one, as in C#.

## Open questions

None.
