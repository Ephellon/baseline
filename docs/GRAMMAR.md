# Grammar

This document defines the language baseline accepts and the language it emits (**the ES3 target**). The input is **ESX**, modern ECMAScript as pinned below, together with **the additions**: the TC39 proposals baseline supports and the few forms baseline adds of its own (§5–§6). The additions are not part of ESX, and only baseline accepts its own forms. The parser implements exactly the input grammar below: anything outside it is a `SyntaxError`, and anything inside it is either lowered or rejected with `baseline.UnsupportedError` as `CONTRACT.md` describes.

---

## 1. The pin

- **Base language: ECMA-262, 16th edition (ES2025), including Annex B**, which is in force as it is in Node and every browser:
  - In Script code: HTML-like comments (§B.1.1), and in sloppy mode the web-compatibility semantics for function declarations in blocks (§B.3.2). Legacy octal literals and escapes are part of the main grammar (§12.9.3–4), for sloppy code only.
  - In all code: the Annex B regular-expression grammar for patterns without the `u` or `v` flag.
- Features standardized after the 16th edition, the proposals baseline supports, and the forms baseline adds are listed in §5–§6, and `"ban proposals"` bans them all (§9). When the pin moves to a later edition, any of those that became standard leave that group.
- Spec citations in code and in `PROOF.md` use section numbers from the pinned edition. Every number was checked against the published edition (tc39.es/ecma262/2025/) on 2026-12-24. A feature the pin lacks cites the ECMA-262 draft and says so (`ES2027 draft §7.5.4`), or its proposal's page.

---

## 2. Notation

Productions use the spec's notation: `[Yield, Await, In, Return]` grammar parameters, `[no LineTerminator here]`, lookahead restrictions `[lookahead ∉ { … }]`, and `opt`. A production written here **adds to** the pinned grammar. Every other production is the spec's, unchanged.

---

## 3. Goal symbols

A file is parsed with one of the spec's two goal symbols:

| Goal | Chosen when | Consequences |
|---|---|---|
| `Module` | the caller passes `use: ['module']`, the file has a `"use module"` flag, or the file contains a top-level `import` or `export` declaration | strict mode throughout; top-level `this` is `undefined`; top-level `await` allowed; HTML-like comments and legacy octal rejected |
| `Script` | otherwise | sloppy unless `"use strict"`; Annex B in force |

The rule is applied without guessing. The file is read as a Script first; reaching a top-level `import` or `export` declaration, or a `"use module"` flag, restarts the read with the `Module` goal. A top-level `import` followed by `(` or `.` is an expression, not a declaration, and does not choose `Module`; nor does `import.meta`, which is an error in a Script.

---

## 4. Flag directives

Flags are ordinary `Directive`s (ECMA-262 §11.2.1 *Directive Prologues*), so a flagged file is still valid ES3 that JScript runs unchanged.

- A directive is a **flag** when its raw text is `use NAME` or `ban NAME`, where `NAME` matches `[a-z][a-z0-9-]*`. As with `"use strict"`, a directive written with an escape sequence or a line continuation is never a flag.
- Flags are read only from the **file's** directive prologue. Inside a function body, only `"use strict"` keeps its spec meaning, and a directive naming a known flag is a `SyntaxError`.
- A string statement naming a known flag **after** the prologue is a `SyntaxError` ("flags must come before the first statement"), because it would otherwise be a silent no-op. `"use strict"` and strings with unknown names stay ordinary statements there, as in standard code.
- In the file's prologue, the wrong word for a flag's name (`"ban strict"`) or the same name both used and banned is a `SyntaxError`. A `NAME` that is not a flag's (`"use house-style"`, `"use client"`) makes an ordinary directive that sets nothing, as in standard code and Node, since another tool may read its own directives. So a misspelled flag (`"ban evl"`) is not caught.
- A directive `use PATH.bsl`, whose last word ends in `.bsl`, is not a flag: it loads a library of custom statements (§6.10).
- The full list of flag names, and how flags combine with caller options, is in `CONTRACT.md`.

---

## 5. Lexical grammar: additions and decisions

### 5.1 Source text
- Line terminators are LF, CR, CRLF, U+2028 and U+2029 (§12.3). Line and column numbers count every one of them, so positions match what an editor shows.
- A leading U+FEFF is skipped. A leading `#!` line (Hashbang, §12.5) is accepted and is not part of the output.

### 5.2 Punctuators
baseline adds five punctuators to §12.8: `|>` for the pipe proposal, `@` for the decorators proposal, and `.=`, `~=` and `~:`, which are baseline's own.

```
OtherPunctuator :: … | |> | .= | ~= | ~: | @
```

None of them can appear in valid standard code, so adding them changes the meaning of no existing program. `@` starts a decorator (§6.6), except that `@` with a quote right after it starts a raw string literal (§5.6), one token. A number's own `.` is read first: `1.=2` is `1.` followed by `=`. `~` always needs an operand after it, so neither `~=` nor `~:` can appear in standard code; what follows either one is the value of a BigInt statement (§6.8).

`%` serves both as the modulo operator and as the pipe topic (§6.1). The lexer always emits `%`; the parser decides from position. Where an operator is expected, `%` is modulo and `%=` is compound assignment. Where an operand is expected, `%` is a `TopicReference`.

### 5.3 Numeric literals
All of §12.9.3 applies unchanged, including the numeric-separator rules: a `_` must sit between two digits, so `1__0`, `1_`, `_1` (an identifier) and `0_1` (under `ban proposals`) are not separated numbers. baseline adds two literal forms of its own, in the `proposals` group.

**Radix-36 literals** (`base36`):

```
NumericLiteral    :: … | Radix36IntegerLiteral | Radix36IntegerLiteral BigIntRadix36Suffix
Radix36IntegerLiteral :: 0_ Radix36Digits
Radix36Digits     :: Radix36Digit | Radix36Digits NumericLiteralSeparator? Radix36Digit
Radix36Digit      :: one of 0-9 a-z A-Z
BigIntRadix36Suffix :: _n   [lookahead ∉ IdentifierPartChar]
```

- Digits are case-insensitive; `0_baseline` is base-36 `baseline`.
- `n` is itself a base-36 digit, so the BigInt suffix is `_n`, and only at the very end: `0_base_n` is the BigInt base-36 `base`, and `0_basen` is the Number base-36 `basen`.
- The value is the mathematical integer rounded to the nearest Number (ties to even), exactly as §12.9.3.3 rounds decimal literals. A BigInt suffix keeps the exact integer.

**Radix fractions** (`radix-fractions`):

```
NumericLiteral :: … | NonDecimalIntegerLiteral . RadixDigits | Radix36IntegerLiteral . RadixDigits
```

- `0x1.8`, `0o0.4`, `0b0.1` and `0_z.i` have a fractional part in the literal's own radix; `RadixDigits` uses that radix's digits and separators.
- There is no exponent part: `e` is a hexadecimal and base-36 digit.
- The value is the exact rational value rounded to the nearest Number (ties to even). A BigInt suffix on a radix fraction is a `SyntaxError`.

### 5.4 Regular expression literals
The literal body is lexed by §12.9.5. The pattern is then **parsed** by §22.2.1 with the literal's flags, using the Annex B grammar (§B.1.2) when neither `u` nor `v` is present. The early errors of §22.2.1.1 apply. Whether a pattern can be expressed in the ES3 target is decided in `CONTRACT.md`, not here.

### 5.5 Comments
Comments follow §12.4, plus Annex B HTML-like comments in Script code. A comment's content never changes how a program parses. In particular, JScript's conditional-compilation comments (`/*@cc_on … @*/`, `//@…`) are ordinary comments in ESX.

### 5.6 Raw string literals (`raw-string`, in the `proposals` group)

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

- **Meaning:** the characters between the quotes, as written. A backslash is an ordinary character, and two quotes of the literal's own kind stand for one: `@"C:\Users\"` is `C:\Users\`, `@'\n'` is two characters, and `@'it''s'` is `it's`.
- A raw literal is a string literal wherever one may stand: an expression, a property name, a module specifier, a `case`. It is never a directive: in a prologue it is an expression statement, which ends the prologue, so `@"use strict"` sets nothing.
- `@` with a quote right after it is one token. A decorator (§6.6) is `@` followed by a name or `(`, never a quote, so the two never meet; `@ "x"`, with a space, is a `SyntaxError`.
- No line terminator may come inside: `Unterminated raw string`.

This was [the proposal of raw string literals](../proposals/raw-strings.md), decided 2026-12-27. It took the place of `~=`'s raw strings, since removed (§6.4).

---

## 6. Syntactic grammar: additions

### 6.1 Pipe operator (`pipeline`, in the `proposals` group)

```
AssignmentExpression[In, Yield, Await] :
    …
    PipeExpression[?In, ?Yield, ?Await]

PipeExpression[In, Yield, Await] :
    PipeHead[?In, ?Yield, ?Await] |> PipeBody[?In, ?Yield, ?Await]

PipeHead[In, Yield, Await] :
    ConditionalExpression[?In, ?Yield, ?Await]
    PipeExpression[?In, ?Yield, ?Await]

PipeBody[In, Yield, Await] :
    ConditionalExpression[?In, ?Yield, ?Await]

PrimaryExpression[Yield, Await] :
    …
    TopicReference

TopicReference :
    %
```

- `|>` binds as loosely as assignment and is left-associative: `a |> f(%) |> g(%)` is `(a |> f(%)) |> g(%)`, and `c ? x : y |> f(%)` is `(c ? x : y) |> f(%)`.
- A pipe body is a `ConditionalExpression`. An arrow, assignment, `yield` or pipe used as a body must be parenthesized.
- **Meaning:** evaluate the head once, bind the topic to its value, then evaluate the body.
- **Early errors:**
  - A `TopicReference` outside every pipe body.
  - A pipe body with no `TopicReference` of its own.
  - A `TopicReference` inside a function, arrow function, method or class body nested in the pipe body. This is stricter than the proposal needs, and may be relaxed.
  - Assigning to, updating, or `delete`-ing a `TopicReference`.
- Inside a nested pipe's body, `%` refers to that inner pipe's topic.

This follows the [TC39 Hack-pipes proposal](https://github.com/tc39/proposal-pipeline-operator), except that the rule above about nested functions is stricter.

### 6.2 `using` declarations (`using`, in the `proposals` group)

The productions are those of the TC39 Explicit Resource Management proposal: `UsingDeclaration` and `AwaitUsingDeclaration` as forms of `LexicalDeclaration`, plus their `for` / `for`-`of` head forms ([the proposal's text](https://tc39.es/proposal-explicit-resource-management/) has them in full). In outline:

```
using [no LineTerminator here] x = expression, y = expression ;
await [no LineTerminator here] using [no LineTerminator here] x = expression ;
for(using x of iterable) …
for(await using x of iterable) …
for(using x = expression; condition; update) …
```

- Bindings are identifiers only (no destructuring), and every binding has an initializer.
- **Early errors** (as in the proposal):
  - `using` at the top level of a Script.
  - `using` directly in a `case` or `default` clause.
  - `using` in a `for`-`in` head.
  - `await using` outside an async function or Module.
- `using` stays an ordinary identifier everywhere else: `using(x)`, `using.x`, `var using`, and a `using` followed by a line break.
- **Meaning:** dispose each binding in reverse order when its block exits, normally or abruptly, as the Explicit Resource Management proposal specifies (`DisposeResources`, with `SuppressedError` when disposal throws).

### 6.3 Member assignment `.=` (`dot-assign`, in the `proposals` group)

```
AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] .= DotAssignTail[?Yield, ?Await]

DotAssignTail[Yield, Await] :
    IdentifierName
    PrivateIdentifier
    DotAssignTail[?Yield, ?Await] Arguments[?Yield, ?Await]
    DotAssignTail[?Yield, ?Await] [ Expression[+In, ?Yield, ?Await] ]
    DotAssignTail[?Yield, ?Await] . IdentifierName
    DotAssignTail[?Yield, ?Await] . PrivateIdentifier
    DotAssignTail[?Yield, ?Await] OptionalChain[?Yield, ?Await]
```

- **Meaning:** `target .= tail` evaluates the target reference once, reads its value `v`, evaluates `v.tail` as a member and call chain starting from `v`, and stores the result back into the target. The expression's value is the stored result.
  - `firstName .= toLowerCase()` is `firstName = firstName.toLowerCase()`; the call's `this` is the old value.
  - `o[k()] .= trim().length` calls `k()` once.
- The target must be a simple assignment target: an identifier or a member expression, not a pattern or an optional chain.
- The tail ends where the chain ends. `a .= b + 1` is a `SyntaxError`, because an assignment cannot be the left operand of `+`; write `a = a.b + 1`.

### 6.4 Raw-string assignment `~=` (removed)

`target ~= "…"` was baseline's first raw string. It was deprecated on 2026-12-27, for [raw string literals](#56-raw-string-literals-raw-string-in-the-proposals-group), and removed on 2027-01-01: `~=` now takes BigInt arithmetic only (§6.8). A string literal alone after it is a `SyntaxError`, so a line written for the old meaning never runs as something else. Write `target = @"…"` (§5.6).

### 6.5 Throw expressions (`throw-expressions`, in the `proposals` group)

From the TC39 proposal (stage 2), whose primary text is https://tc39.es/proposal-throw-expressions/ (Stage 2 Draft, January 19, 2024):

```
UnaryExpression[Yield, Await] :
    …
    throw UnaryExpression[?Yield, ?Await] [lookahead ∉ ThrowExpressionInvalidPunctuator]

ThrowExpressionInvalidPunctuator :: one of
    , < > <= >= == != === !== + - * / % ** << >> >>> & | ^ && || ?? = += -= *= /= %= **= <<= >>= >>>= &= |= ^= &&= ||= ??= ?

ExpressionStatement[Yield, Await] :
    [lookahead ∉ { {, function, async function, class, let [, throw }] Expression[+In, ?Yield, ?Await] ;
```

- `in` and `instanceof` may not follow the operand either. The proposal's README forbids every binary operator there, but its punctuator set omits the two keyword operators; baseline takes the README's rule, so `throw a in b` must be written `(throw a) in b` or `throw (a in b)`.
- **Meaning:** evaluate the operand and throw its value, as a `throw` statement does. A statement that starts with `throw` is always a `ThrowStatement`.

### 6.6 Decorators and auto-accessors (`decorators`, in the `proposals` group)

The TC39 Decorators proposal (stage 2.7) with Decorator Metadata (stage 2.7). **Source:** the proposals' READMEs, https://github.com/tc39/proposal-decorators#readme and https://github.com/tc39/proposal-decorator-metadata#readme, which describe the current design. Their pages on https://tc39.es/ are out of date: on 2026-12-23 https://tc39.es/proposal-decorators/ still served the 2019 draft (element descriptors and hooks) and https://tc39.es/proposal-decorator-metadata/ an empty template. Where the READMEs are silent, baseline takes the order TypeScript 5 implements.

```
DecoratorList : Decorator | DecoratorList Decorator
Decorator :
    @ DecoratorMemberExpression
    @ DecoratorMemberExpression Arguments
    @ ( Expression[+In] )
DecoratorMemberExpression :
    IdentifierReference
    DecoratorMemberExpression . IdentifierName
ClassDeclaration / ClassExpression : DecoratorList? class …    (also before `export`, or after it)
ClassElement : DecoratorList? MethodDefinition | DecoratorList? static MethodDefinition | DecoratorList? FieldDefinition ; | …
FieldDefinition : … | accessor [no LineTerminator here] ClassElementName Initializer?
```

- A constructor or a static block cannot be decorated (`SyntaxError`). `accessor` followed by a line break is a field named `accessor`.
- **Evaluation:** class decorator expressions before the heritage; each element's decorator expressions before its computed key, in body order.
- **Application** (at the start of the class's static elements): static methods, getters, setters and auto-accessors; then non-static ones; then static fields; then non-static fields (each group in body order); then the class decorators. An element's decorators apply last to first, each with a fresh context `{ kind, name, static, private, access: { has, get, set }, metadata, addInitializer }`; a private element's name is `"#name"`.
- **Results:** a method, getter or setter decorator returns a replacement function or `undefined`; a field decorator an initializer `(value) => value'` or `undefined`, the outermost decorator's running first; an accessor decorator `{ get, set, init }` (each a function or absent) or `undefined`; a class decorator a replacement class or `undefined`. Anything else, `null` included, is a `TypeError`.
- **Initializers** added with `addInitializer`: a non-static method's run at construction before the fields; a static method's right after decoration, before the static fields; a field's or auto-accessor's right after it is defined; the class's after the static fields and blocks, with `this` the final class. Inside the class body the class's own name is the final class; static fields are defined on the original.
- **Metadata:** one object per decorated class, inheriting the superclass's `Symbol.metadata`, shared by every decorator of the class and set as the final class's `Symbol.metadata`.
- `accessor x = v` is a getter and setter (on the prototype, or the class when static) over private storage initialized like a field.

### 6.7 The catch operator (`catch-expressions`, in the `proposals` group)

```
ConditionalExpression[In, Yield, Await] :
    CatchExpression[?In, ?Yield, ?Await]
    CatchExpression[?In, ?Yield, ?Await] ? AssignmentExpression[+In, ?Yield, ?Await] : AssignmentExpression[?In, ?Yield, ?Await]

CatchExpression[In, Yield, Await] :
    ShortCircuitExpression[?In, ?Yield, ?Await]
    ShortCircuitExpression[?In, ?Yield, ?Await] catch CatchExpression[?In, ?Yield, ?Await]
```

- **Meaning:** `a catch b` evaluates `a`. If that throws, of anything, `b` is evaluated instead, and its value is the expression's; a throw from `b` goes on. A value that is an `Error` is a value like any other. The alternatives are expressions of the code around them: `this`, `arguments`, `super`, `await` and `yield` mean there what they mean around them.
- `catch` binds looser than `??` and `||` and tighter than `? :`: `a ?? b catch c` is `(a ?? b) catch c`, and `a catch b ? c : d` is `(a catch b) ? c : d`. It is right-associative: `a catch b catch c` tries each in turn.
- `catch` may start a line, so a chain can put one alternative on each: no statement begins with `catch`, and a `try` statement's `catch` clause follows a block, never an expression.
- `{ … }` after `catch` is an object literal: `JSON.parse(text) catch {}` falls back to an empty object.
- **Early errors:** an arrow function right after `catch` (write it in parentheses); a throw expression right before `catch` (`(throw a) catch b`, as before any binary operator, §6.5); a catch expression as an assignment target.

This was [the proposal of fallbacks for expressions that throw](../proposals/try-fallback.md), decided 2026-12-27.

### 6.8 BigInt arithmetic after `~=` and `~:` (`bigint-statements`, in the `proposals` group)

```
LexicalBinding[In, Yield, Await] :
    …
    BindingIdentifier[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]
    BindingPattern[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]

VariableDeclaration[In, Yield, Await] :
    …
    BindingIdentifier[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]
    BindingPattern[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]

AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] ~= AssignmentExpression[?In, ?Yield, ?Await]

FieldDefinition[Yield, Await] :
    …
    ClassElementName[?Yield, ?Await] ~= AssignmentExpression[+In, ?Yield, ?Await]

PropertyDefinition[Yield, Await] :
    …
    PropertyName[?Yield, ?Await] ~: AssignmentExpression[+In, ?Yield, ?Await]
```

- **Meaning:** as `=` (and `~:` as `:`), except that every operator written on the right of `~=` or `~:`, inside the functions written there too, follows the spec for BigInt operands: `+`, `-`, `*`, `/`, `%`, `**`, the shifts, `&`, `|`, `^`, unary `-` and `~`, `++`, `--`, the compound assignments, `<`, `<=`, `>`, `>=`, `==` and `!=`; and the tests of conditions (`!`, `&&`, `||`, `? :`, `if`, `while`, `do`, `for`, `&&=`, `||=`), where `0n` is false. Numbers and strings keep the results they have everywhere. Everywhere else, the operators stay JScript's own, and BigInt arithmetic throws (`CONTRACT.md` D5). In a standard engine, `~=` would be `=`, and `~:` would be `:`.
- A function written on the right of `~=` or `~:` keeps its BigInt operators wherever it is called (`const big ~= { half: (n) => n / 2n }`, `{ half ~: (n) => n / 2n }`); a function written elsewhere does not gain them by being called there.
- `~:` gives an object literal's property its value, as `:` does: its key may be computed (`{ [name] ~: a * b }`), and `__proto__ ~: p` sets the prototype.
- **Early errors:** a string literal alone after `~=` (`s ~= "abc"`, `const s ~= "abc"`): `~=` once read it as a raw string (§6.4), so the line is refused rather than read as an ordinary string. Write `= "…"`, or `= @"…"` for a raw string (§5.6). After `~:`, a string alone is an ordinary value. An object literal with a `~:` property cannot become a destructuring pattern (`({ a ~: b } = o)`), and a binding pattern takes no `~:`.
- **Warning** (`CONTRACT.md` §3): outside `~=` and `~:`, a BigInt literal, or one negated in place, beside an operator that throws for it there (`total * 2n`, `x < 10n`, `n -= 1n`, `~5n`): `-`, `*`, `/`, `%`, `**`, `<<`, `>>`, `&`, `|`, `^`, the relational operators, `==`, `!=`, unary `-` and `~`, and their compound assignments. Not `+`, which joins a BigInt to a string; not `===`, `!==` or the logical operators, which work; and not unary `+` or `>>>`, which the spec refuses for a BigInt everywhere.

This was [the proposal of `~=` for BigInt arithmetic](../proposals/bigint-statements.md), decided 2026-12-27; `~:` joined it on 2027-01-01.

### 6.9 Enum declarations (`enum`, in the `proposals` group)

TC39's enum proposal (stage 1), with baseline's automatic numbering and its value kinds. **Source:** the proposal's README, <https://github.com/rbuckton/proposal-enum>.

```
Declaration[Yield, Await] :
    …
    EnumDeclaration[?Yield, ?Await]

EnumDeclaration[Yield, Await] :
    enum BindingIdentifier[?Yield, ?Await] { EnumMemberList? }

EnumMemberList :
    EnumMember
    EnumMemberList , EnumMember ,?

EnumMember :
    IdentifierName
    IdentifierName = AssignmentExpression[+In, ?Yield, ?Await]
```

`enum` is a reserved word in all code (ES2025 §12.7.2), so `enum Name {` is a `SyntaxError` in standard code, and no valid program changes meaning. `export enum Name { … }` exports it.

- **Its value** is worked out when the file is parsed, and must be a constant of one of three kinds: a **string**, one string literal (a raw one too) or the name of an earlier string member; a **boolean**, `true`, `false` or an earlier boolean member; or a **number**, numeric literals, `NaN`, `Infinity` and earlier number members, with unary `-`, `+` and `~`, the binary arithmetic and bitwise operators (`+ - * / % ** << >> >>> & | ^`) and parentheses. A name in a value is an earlier member of the same enum, never a variable.
- **A member with no value** is a number: its position, from 0. Members with no value come first.
- **Meaning:** `enum E { … }` declares the constant `E`, scoped to its block as `const` is, with its temporal dead zone. Its value is an object with a null prototype, its members as its own properties in the order written, a `Symbol.iterator` method that gives `[name, value]` pairs in that order, and frozen (`runtime.enumOf`; `CONTRACT.md` D14 and D27 say what baseline enforces of the last two).
- **Early errors:** members of two kinds; a member with no value after one with a value; a value that is not a constant (a template, a call, a BigInt, a variable, a string joined by `+`, a later member or the member itself); a member name used twice; and a read of a member the enum does not declare, by name, through the enum's own binding (`Direction.Upp`), found once the names are resolved. A read through anything else (`const d = Direction; d.Upp`) is not checked, and gives `undefined`. `enum` is a declaration only: not an expression, and not the body of an `if` or a loop.

This was [the proposal of `enum` declarations](../proposals/enum.md), decided 2026-12-24 and built 2027-01-01.

### 6.10 Custom statements (`statements`, in the `proposals` group)

Statements a library defines, which baseline writes out as ordinary code while it parses the file. **Source:** [the proposal](../proposals/statements.md), which has the grammar of a definition, its examples, and what each part means; this section is what a file that uses them sees.

```
StatementLibrary :
    "use PATH.bsl"                     a directive of the file's prologue (§4)

CustomStatement :
    IdentifierName ( FilledHeader ) Statement

CustomExpression :
    IdentifierName ( FilledHeader )    a get use; a set use is the left side of =
```

A `FilledHeader` is the definition's header with each slot filled: a slot of words takes one of its words, a `void` slot takes a name, and any other slot an expression. The words and punctuators between the slots are written as the header has them.

- **Loading:** `"use PATH.bsl"` in the file's directive prologue reads the library through `baseline.loader`, relative to the file's `path` (`CONTRACT.md` §4), before the rest of the file is read, so the parser knows each statement before its first use. A file can name several libraries, one directive each. A `.bsl` file holds only definitions, `native NAME(Header) { … }`, in the proposal's grammar. Outside the prologue, the string is an ordinary statement and loads nothing.
- **A loaded statement's name** is only the statement in that file: every statement that starts with it is a use, and it can't be declared there.
- **Meaning:** each use is written out while the file is parsed, before names are resolved, so both engines run the same code, and the finished tree has no node of its own for it (§8). A use is built in place, as a block, with a label where the body's `break` or `continue` reaches the caller's loop or the definition's `return` leaves the block; or as a call of an arrow function, for `implements function`, for an async interface where the use can't `await`, for a set use, and for a get use that isn't only `return` of one expression. A get use that is only that is written as one expression, whose temporaries the function around it declares. An `interface*` is delegated to with `yield*`, or written in place in the generator around the use.
- **Private code** runs in baseline's interpreter, once for each use, while the file is parsed, and the definition's state once for each file. Names the definition declares become `__` and 21 characters from a hash of the definition, the use and the name, so each compile writes the same ones; a name slot becomes the caller's word; and a private value in public code is written out as a literal.
- **Checks:** a slot's type and values are checked while compiling when the caller wrote literals, or literals combined (`2 + 1`, `[1, 2]`), and otherwise when the use runs, before the interface's code: a `TypeError`, or a `RangeError` for a value outside the slot's values or range, thrown at the use.
- **Early errors:** the proposal's Restrictions. At the use: a library beside `"use es3"` or `"ban proposals"`, or one that can't be read; two libraries that define one name; a declaration of a loaded statement's name; a header filled otherwise than as defined, a word that isn't one of a slot's, or anything but a name in a `void` slot; a value worked out while compiling that fails its slot; `return` in the body; a `break` or `continue` with nowhere to go, or that would leave a body built as a function; an `interface*` used outside a generator; a `throw` in private code, whose message the error carries; and a private value public code can't be given as a literal. In the library: a slot that takes an expression followed by something an expression can go on with, a bracket in a header, two slots with one name, a range on anything but a number, `void` in a union or with values, a class outside `object<…>`, a name baseline's grammar already reads, an interface that drops the body, `public` inside a private interface, and `do:` anywhere but on a loop of public code that holds `do;`. `native NAME` in an ordinary file is a `SyntaxError`, since definitions are read only from libraries (the proposal's phase 2 adds them to ESX files).
- **Warnings** (`CONTRACT.md` §3): private code's `console.warn` and `console.error`, at the use; and an async interface used in a function that isn't async, whose code after the use runs before the use's body.

This is [the proposal of custom statements](../proposals/statements.md), decided 2027-01-01, whose phase 1 was built the same day.

### 6.11 Not accepted
- Any proposal not listed in this section.

---

## 7. Early errors

The parser implements every *Static Semantics: Early Errors* clause of the pinned edition, plus those of the additions above. These categories come up most often. `tests/fixtures/errors/` has negative fixtures for several of them, and `tests/tools/parse-check.js` compares baseline's verdict with Node's on several hundred inputs:

| Category | Examples that must be `SyntaxError` | Spec |
|---|---|---|
| Mixing `??` with `&&` / `\|\|` unparenthesized | `a ?? b \|\| c`, `a && b ?? c` | §13.13 |
| Unary operand of `**` | `-x ** 2`, `typeof x ** 2` | §13.6 |
| Invalid assignment targets | `a + b = c`, `++f()`, `[a + b] = c` | §13.15.1, §13.4.1 |
| Duplicate lexical declarations | `let a; let a;`, `let a; var a;` | §14.2.1 |
| Strict-mode restrictions | `with`, `delete x`, `eval = 1`, octal literals, duplicate parameters | §13.5.1.1, §12.9.3.1 |
| Misplaced `break` / `continue` / `return`, undefined labels | `break nowhere;` | §14.8–§14.10 |
| `yield` / `await` in the wrong context | `await x` in a non-async function in a Module | §15.5.1, §15.8.1 |
| Class rules | two constructors, `super()` outside a derived constructor, duplicate private names, `#x` undeclared | §15.7.1 |
| Regular-expression pattern errors | `/(?<a>.)\k<b>/`, `/[z-a]/` | §22.2.1.1 |
| The additions (§5–§6) | pipe topic rules, `using` placement, numeric-literal forms, a raw string across lines, `.=` / `~=` targets and right sides, a string alone after `~=`, a `~:` property in a pattern, an arrow or a throw expression beside `catch`, misplaced flags and a flag's wrong word, a custom statement's restrictions | §4, §5.3, §5.6, §6 above |

Automatic semicolon insertion follows §12.10 exactly, including every `[no LineTerminator here]` restriction (`return`, `throw`, postfix `++`/`--`, `=>`, `async`, `yield`, `using`).

---

## 8. Syntax tree

Nodes follow the [`@babel/parser` AST specification](https://github.com/babel/babel/blob/main/packages/babel-parser/ast/spec.md), with these differences:

- **Positions:** every node carries `start` and `end` offsets plus `line` and `column` (1-based), counted by §5.1's rules. There is no `loc` object.
- **No `extra` bag:** raw literal text is stored as `raw` on literal nodes, and a parenthesized expression has `parenthesized: true`.
- **Directives:** prologue strings stay `ExpressionStatement`s, with a `directive` field holding the raw text (ESTree style).
- **Static members:** `isStatic` instead of `static`, which ES3 reserves.
- **`import()`:** an `ImportExpression { source, options }` node.
- **Pipe:** `BinaryExpression` with `operator: '|>'`, and `TopicReference` nodes, as Babel models Hack pipes.
- **`.=`:** `AssignmentExpression` with `operator: '.='`. Its `right` is the member/call chain, whose innermost object is a `DotAssignBase` placeholder for the target's value.
- **Raw strings:** a `StringLiteral` marked `rawString: true`, whose `raw` is the source text, `@` included (§5.6).
- **`~=`:** an `AssignmentExpression` with `operator: '='`, a declarator's `init` or a field's `value`, whose operator and test nodes on the right, down through the functions written there, are marked `bigint: true` (§6.8).
- **`~:`:** an `ObjectProperty` marked `bigintValue: true`, whose value's nodes are marked as `~=`'s are (§6.8).
- **`catch`:** a `CatchExpression { expression, fallback }` node (§6.7).
- **`enum`:** a `VariableDeclaration` with `kind: 'const'`, whose one declarator's `init` is an `EnumExpression { names, values, members }`: the member names in order, their values as worked out, and each member's `{ kind, value }` by `"$" + name` (§6.9).
- **Custom statements:** a use is parsed as a `CustomStatement` node (its definition, its filled slots, how it is built, and its body), or a `CustomExpression` for a get or set use, and written out as the ordinary nodes of its definition's public code before the tree is returned, so a finished tree has neither (§6.10).
- **Call targets:** like Node, `f() = 1`, `f()++` and `for (f() in o)` parse. The call node is marked `callTarget: true`, and evaluating the assignment calls `f` and then throws a `ReferenceError`. The exception is JScript's own: when `=` or a compound operator assigns to `object.m(args)` (or `object[k](args)`, without spread) and `object` is a host (COM) object, the assignment puts that parameterized property, as JScript does (`dictionary.Item(key) = value`, `host-call-assignment`): the object, key and arguments are evaluated, then the right side, then the put; a compound operator first reads the property by calling it. Logical assignment to a call stays a SyntaxError (§13.15.1).
- **`using`:** `VariableDeclaration` with `kind: 'using'` or `kind: 'await using'`.
- **Radix literals:** `NumericLiteral` / `BigIntLiteral`, with `value` already computed. A `BigIntLiteral`'s value is its decimal digit string.
- **Regular expressions:** a `RegExpLiteral` carries `info`, the pattern's tree and the features it uses (`PatternParser` in `baseline.js`).
- **Flags and features:** the `Program` node carries `flags: { use: {…}, ban: {…} }` from §4, and `features`, the set of tags the file uses. The parser checks each ban at the token that introduces the feature, so a banned feature is rejected at its own position.

---

## 9. Feature tags

Each syntax feature has a tag. Tags are not flags: they are banned in groups (`CONTRACT.md` §4). `"use es3"` bans every tag; `"ban bloat"` bans the tags marked *bloat* (generators, async functions and decorators, whose lowering rewrites a whole function body or class); `"ban proposals"` bans every addition (§5–§6): the tags whose edition is *proposal* or *baseline*. ES5 features are tagged too, because the ES3 target lacks them.

| Tag | Edition | Covers |
|---|---|---|
| `accessors` | ES5 | `get` / `set` in object literals and classes |
| `keyword-properties` | ES5 | reserved words as property names (`o.class`, `{ default: 1 }`) |
| `trailing-commas` | ES5 / ES2017 | trailing commas in object literals, parameter lists and calls |
| `let-const` | ES2015 | `let`, `const`, block-scoped functions and classes |
| `arrows` | ES2015 | arrow functions |
| `classes` | ES2015 | class declarations and expressions, `super`, `new.target` |
| `templates` | ES2015 | template literals, tagged templates |
| `destructuring` | ES2015 | array and object patterns |
| `defaults` | ES2015 | default parameter values |
| `rest` | ES2015 | rest parameters and rest elements |
| `spread` | ES2015 | spread in calls, `new`, and array literals |
| `object-shorthand` | ES2015 | shorthand properties, computed keys, method shorthand |
| `for-of` | ES2015 | `for`-`of` loops |
| `generators` | ES2015, *bloat* | generator functions, `yield`, `yield*` |
| `modules` | ES2015 / ES2020 | `import` / `export` declarations, `import()`, `import.meta` |
| `binary-octal` | ES2015 | `0b` / `0o` literals |
| `unicode-escapes` | ES2015 | `\u{…}` in strings, templates and identifiers |
| `regex-es2015` | ES2015 | regex flags `u` and `y` |
| `exponent` | ES2016 | `**`, `**=` |
| `async` | ES2017 / ES2018, *bloat* | async functions and arrows, `await`, async generators, `for await` |
| `object-spread` | ES2018 | object rest and spread |
| `regex-es2018` | ES2018 | flag `s`, named groups, lookbehind, `\p{…}` |
| `optional-catch` | ES2019 | `catch` without a binding |
| `optional-chaining` | ES2020 | `?.` |
| `nullish` | ES2020 | `??` |
| `bigint` | ES2020 | BigInt literals |
| `logical-assignment` | ES2021 | `&&=`, `\|\|=`, `??=` |
| `numeric-separators` | ES2021 | `_` in numeric literals |
| `class-fields` | ES2022 | public and private fields and methods, static blocks, `#x in o` |
| `top-level-await` | ES2022 | `await` at Module top level |
| `regex-es2022` | ES2022 | flag `d` |
| `regex-es2024` | ES2024 | flag `v` |
| `regex-es2025` | ES2025 | pattern modifiers `(?i:…)`, duplicate named groups |
| `import-attributes` | ES2025 | `with { type: 'json' }` |
| `pipeline` | *proposal* | `\|>` and `%` (§6.1) |
| `using` | *proposal* | `using`, `await using` (§6.2) |
| `base36` | *baseline* | `0_…` literals (§5.3) |
| `radix-fractions` | *baseline* | fractional `0x` / `0o` / `0b` / `0_` literals (§5.3) |
| `dot-assign` | *baseline* | `.=` (§6.3) |
| `raw-string` | *baseline* | `@"…"` and `@'…'` (§5.6) |
| `catch-expressions` | *baseline* | `expression catch fallback` (§6.7) |
| `bigint-statements` | *baseline* | `~=` and `~:` before BigInt arithmetic (§6.8) |
| `throw-expressions` | *proposal* | `throw` as an expression (§6.5) |
| `decorators` | *proposal*, *bloat* | `@decorators` and `accessor` (§6.6) |
| `enum` | *proposal* | `enum` declarations (§6.9) |
| `statements` | *baseline* | custom statements, from a `"use PATH.bsl"` library (§6.10) |

---

## 10. The ES3 target

The printer emits only the ES3 grammar (ECMA-262, 3rd edition, Annex A), and within it avoids every construct JScript runs differently from the spec. Each hazard below was measured by `tests/probes/jscript-quirks.js` (JScript engine version string `11.0.16384`, under `cscript`):

| Never emitted | Why (JScript behavior) | Emitted instead |
|---|---|---|
| Named function expressions | the name leaks into the enclosing scope, and two function objects exist (`nfe-leak`, `nfe-identity`) | anonymous function assigned to a declared name |
| Function declarations inside blocks | hoisted even when the block never runs (`block-function-hoist`) | `var` + function expression at the right point |
| Reused `catch` parameter names | the parameter leaks into the enclosing function (`catch-param-leak`) | a fresh name from the name service |
| Trailing commas and trailing elisions | `[1, 2,]` has length 3, `[,]` has length 2, `{ a: 1, }` is a syntax error | no trailing comma; holes spelled out explicitly |
| Reserved words as property names | `o.class` and `{ class: 1 }` are syntax errors (`keyword-property-*`) | `o['class']`, `{ 'class': 1 }` |
| `\v` | read as the letter `v` (`vertical-tab-escape`) | `\x0B` |
| Comments starting with `@` | conditional compilation runs code inside `/*@…@*/` and `//@…` (`conditional-compilation-*`) | `/* @…`, `// @…`; the magic comments `//@ sourceURL=` and `//@ sourceMappingURL=` become `//# …` instead, the only form generators may emit (ECMA-426 §11.1.2.1.1), whose marker must follow `//` with no space |
| String indexing `s[i]` | `undefined` (`string-index`) | `s.charAt(i)` where the string-ness is known |
| `/[/]/`-style unescaped `/` in a class | accepted by this engine, but not by the ES3 grammar | `/[\/]/` |

ES3 already allows raw U+2028 and U+2029 inside string literals in this engine (`u2028-in-string`). The printer escapes them anyway, so the output stays valid under ES3 as written. It also escapes a lone surrogate, which a file written as UTF-8 cannot hold; a surrogate pair stays as it is.
