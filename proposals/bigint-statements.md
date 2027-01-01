# Proposal: `~=` for BigInt arithmetic

**Status:** built (2026-12-27), with `~:` for an object literal's properties since 2027-01-01. `docs/GRAMMAR.md` §6.8 describes it, `docs/CONTRACT.md` D5 its reach, and `docs/PROOF.md` R-BIGINT-2 how it is compiled; the fixtures are `42-bigint-statements` and the `bigint-*` errors, and `tests/tools/bigint-check.js` checks the arithmetic against Node's. **Kind:** syntax, one of baseline's own forms, and the runtime's BigInt arithmetic.

## Summary

A BigInt is JavaScript's type for whole numbers of any size, written with an `n` at the end: `24n`. Ordinary numbers are exact only up to 2^53 (about 9 × 10^15); a BigInt has no limit. baseline accepts BigInts, but its operators do no arithmetic on them, since JScript has none. Writing `~=` in place of `=` marks a statement that does:

```javascript
const b ~= 24n + 45n;       // 69n
const sizes = { kib ~: 2n ** 10n };
```

On the right of `~=`, in a declaration, an assignment or a class field, and of `~:`, in an object literal's property, the operators follow the spec for BigInts: `+`, `-`, `*`, `/`, `%`, `**`, the shifts and bitwise operators, unary `-` and `~`, `++` and `--`, the comparisons, and the tests of conditions, where `0n` is false. So do the operators of a function written there, wherever it is called. Everywhere else, baseline's operators stay JScript's own, a BigInt operand throws a `TypeError`, as before (`docs/CONTRACT.md` D5), and a BigInt literal beside such an operator draws a warning when compiling. In a standard engine, `~=` would simply be `=`, and `~:` would be `:`: the mark changes no result, it only tells baseline where to compile operators that can take BigInts.

## Motivation

baseline accepts BigInt literals, `BigInt()`, `BigInt.asIntN` and `asUintN` and the BigInt methods, but not BigInt arithmetic everywhere: outside `~=`, `10n + 5n` throws "BigInt arithmetic is not supported" in both engines. D5 gives the reason: supporting the operators "would mean rewriting every arithmetic operator in every file, and every test of a condition". An operator sent through the runtime is a function call, and under cscript a call ran 2.3 to 2.7 times slower than JScript's own `+` (measured 2026-12-27, a million additions, three rounds).

Windows Script Host code meets numbers beyond 2^53 more than one would think: a `FILETIME`, Windows's way to store a moment, counts 100-nanosecond ticks since 1601 (about 1.3 × 10^17 today), a registry `QWORD` is a 64-bit number, and a file's size, a disk's free space or a hash can pass 2^53. A mark on the statements that need it lets those statements pay for BigInt operators and leaves every other line as fast as it is.

## Examples

```javascript
const b ~= 24n + 45n;                                    // 69n

// A FILETIME (two 32-bit halves) as a Date.
const ticks  ~= (BigInt(high) << 32n) | BigInt(low);
const unixMs ~= (ticks - 116444736000000000n) / 10000n;  // 100 ns ticks since 1601 to ms since 1970
const date   = new Date(Number(unixMs));

let total = 0n;

for(const file of files)
    total ~= total + BigInt(file.Size);

const overflows ~= total > 2n ** 53n;                    // a boolean
const half      ~= total / 2n;                           // rounded toward zero
const wrong     ~= 1n + 1;                               // TypeError, as the spec says

// Functions written after ~= keep the BigInt operators wherever they are called.
const big ~= {
    half: (n) => n / 2n,
    sum: (list) => list.reduce((a, b) => a + b, 0n),
};

log(big.half(total));                                    // BigInt math inside any expression

class Disk {
    free ~= 0n;
    static LIMIT ~= 2n ** 64n - 1n;
}

const bad = total * 2n;                                  // a warning when compiling; a TypeError when it runs
```

## Syntax

```
LexicalBinding :
    …
    BindingIdentifier ~= AssignmentExpression
    BindingPattern ~= AssignmentExpression

VariableDeclaration :
    …
    BindingIdentifier ~= AssignmentExpression
    BindingPattern ~= AssignmentExpression

AssignmentExpression :
    …
    LeftHandSideExpression ~= AssignmentExpression

FieldDefinition :
    …
    ClassElementName ~= AssignmentExpression
```

```
PropertyDefinition :
    …
    PropertyName ~: AssignmentExpression
```

(with the usual `[In, Yield, Await]` parameters.) A field may be `static`, as with `=`. `~=` and `~:` are one token each (`docs/GRAMMAR.md` §5.2), and any expression may follow either. The target of `~=` is anything `=` takes there; the key before `~:` is anything `:` takes, a computed one included, and `__proto__ ~: p` sets the prototype as `__proto__: p` does. An object literal with a `~:` property cannot become a destructuring pattern, whose properties name targets, not values.

`const b ~= 24n + 45n` and `b ~= 24n + 45n` are `SyntaxError`s in standard JavaScript (measured 2026-12-27 in Node: "Missing initializer in const declaration"), and so is `{ a ~: 1n }` (measured 2027-01-01: "Unexpected token '~'"), so no standard program changes meaning.

## Meaning

The statement is evaluated as it would be with `=`, except that every operator written on the right of `~=` follows the spec for BigInt operands:

- **Arithmetic:** `+`, `-`, `*`, `/`, `%` and `**` on two BigInts give a BigInt. `/` rounds toward zero (`7n / 2n` is `3n`); `/` and `%` by `0n` throw a `RangeError`, and so does `**` with a negative exponent. A BigInt beside a Number throws a `TypeError`, and `+` with a string joins the BigInt's digits, as everywhere.
- **Bits:** `<<`, `>>`, `&`, `|`, `^` and `~` work on BigInts as two's-complement integers of unlimited width (the way computers store negative whole numbers); `>>>` on a BigInt throws a `TypeError`, as the spec says.
- **Unary and update:** `-x`, `++x`, `x--` and the compound assignments (`x += 1n`) work on BigInts.
- **Comparisons:** `<`, `<=`, `>`, `>=`, `==` and `!=` compare a BigInt with a BigInt, a Number or a string by mathematical value: `10n < 11` is `true`, and `10n == 10` is `true`.
- **Conditions:** `!`, `&&`, `||` and `? :` treat `0n` as false. (`??` needs nothing: a BigInt is never `null` or `undefined`.)
- **Numbers and strings** keep the results they have everywhere: these are the spec's operators for every type of operand, only slower.

"Written on the right" is about where the code is written, and reaches into functions (decision 2): an operator inside a function, arrow or method written on the right of `~=` takes BigInts too, wherever and however often that function is called later. A function written elsewhere and only called there is not covered: its operators are compiled where it is written.

## Vanilla equivalent

In plain JavaScript, `~=` is `=`:

```javascript
const b = 24n + 45n;
const ticks = (BigInt(high) << 32n) | BigInt(low);
```

What baseline emits for JScript: each operator on the right of `~=` becomes a call into the runtime, which takes any operand and follows the spec; every other operator stays JScript's own. (`bl$.add` is the runtime's `+`, R-PRIM-2 in `docs/PROOF.md`; the other names are for illustration.)

```javascript
var b = bl$.add(bl$.bigint("24"), bl$.bigint("45"));
var ticks = bl$.bitOr(bl$.shiftLeft(BigInt(high), bl$.bigint("32")), BigInt(low));
```

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **Not a lone string literal** once `~=`'s raw strings retire (see below): `x ~= "…"` is then refused, with a message naming `x = @"…"`.
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `bigint-statements`.

## Warnings

- **A BigInt literal beside an operator outside `~=`** (decision 3). Where the operators are JScript's own, a BigInt literal, negated or not, as an operand of an arithmetic, bitwise or shift operator, a comparison (`<`, `<=`, `>`, `>=`, `==`, `!=`), unary `-` or `~` (other than the literal's own minus), `++`, `--` or a compound assignment always throws when it runs (D5): `total * 2n`, `x < 10n`, `n -= 1n`. The compiler warns at each one, naming `~=`; under `"ban proposals"`, which refuses `~=`, the warning stays, and says that BigInt arithmetic is not supported. The file still compiles, and the line still throws if it runs. No warning for `+`, which joins a BigInt to a string (`'total ' + 10n`); `===` and `!==`, which compare BigInts by value; or the logical operators, which do not throw (though `0n` is true there, D5). Nor for unary `+` and `>>>`: the spec refuses them for a BigInt everywhere, `~=` included, so naming `~=` would mislead.

## `~=` with a string

`~=` was first baseline's raw-string assignment (`path ~= "C:\temp"`, `docs/GRAMMAR.md` §6.4), deprecated for [raw string literals](raw-strings.md) on 2026-12-27 and removed on 2027-01-01 (decision 5). A right side that is a lone string literal is now a `SyntaxError`, which points to `= @"…"`; any other right side is a BigInt statement, a string joined to a BigInt included (`a ~= "total " + n`). So no line written for the old meaning ever compiles to something else without an error. `~:` never had a raw meaning, so a string alone after it is an ordinary value.

## Known issues

- **Only where marked.** A BigInt made with `~=` is an ordinary BigInt after it: `const c = b * a` on the next line throws, as D5 says. Every statement that does BigInt math needs the mark. The compiler warns at the cases it can see, a BigInt literal beside an operator (decision 3), but not at one whose operands are both names: `b * a` says nothing until it throws.
- **Conditions outside.** `if(total)` outside `~=` treats `0n` as true (D5), and `total != 0n` there throws. `total !== 0n` works everywhere, since `===` and `!==` compare BigInts by value; or `const any ~= total != 0n`.
- **Speed.** Every operator on the right of `~=` is a call, Numbers' too: a statement is best kept to its BigInt math.
- **The runtime's part.** The runtime keeps a BigInt as its decimal digits. This proposal added addition, subtraction, multiplication, division with remainder, exponentiation, the shifts and the bitwise operators (on two's complement, as `asIntN` works) and comparison, once, in the runtime both engines share, so `baseline.eval` gives the same results.
- **Reading it.** `~` suggests "about", the opposite of exact integers, and in Lua and MATLAB `~=` is "not equal". A reader new to baseline has to learn that here it marks BigInt math.
- **Other uses of `~=`.** [`~=` as catch assignment](catch-assign.md), deferred, wanted the same punctuator; it needs another spelling when it is picked up.
- **TC39.** BigInt is standard, and no TC39 proposal uses `~=`. If one does, its meaning wins (ESX wins).

## Decisions

Decided 2026-12-27, as the user's idea ("It can be a `BigInt` statement signal, e.g. `const b ~= 24n + 45n;`") was drafted:

1. **Where:** declarations, assignments and class fields ("class fields too").
2. **Functions written there:** covered ("Inherited scope: yes"): a function written on the right of `~=` takes BigInts in its operators wherever it is called.
3. **A BigInt literal beside an operator outside `~=`:** a warning, as listed under Warnings ("Change to warn"): a file with such a line still compiles, as it did before.

Decided 2027-01-01:

4. **`~:` in an object literal:** the user, on the symbols' place: "`~=` (and `~:`) should have been handled already as the new BigInt operator(s)". `~:` gives a property its value as `:` does, with `~=`'s arithmetic on its right; the warning for a BigInt literal outside the form names both.
5. **`~=`'s raw strings removed:** the user, on code left from them: "some code still references `~=` as belonging to string literals: `Lexer.prototype.readRawString`". The deprecated form is refused now, as raw string literals' decision 2 planned, and the lexer no longer reads a raw string after `~=`.

## Open questions

None. The one left when it was built, an expression form, was set aside: "Looks good, go ahead with build" (2026-12-27), on this draft's recommendation of none.

## Set aside

1. **An expression form,** for arguments and `return`? Asked, the user wondered whether a BigInt literal would do (`f(123n)`). A literal needs no mark: `f(123n)` works, since only BigInt operators need one. What a form would add is operators inside an expression, `f(a * 2n)` or `return total / 2n`, and `~(…)` is already the bitwise `~`, so it would need a spelling of its own. With decision 2, a function written after `~=` carries BigInt math into any expression (`big.half(total)`), and a `~=` declaration before the call covers the rest (`const twice ~= a * 2n; f(twice)`). This draft recommended no expression form for now.

## History

- **The punctuator.** `~=` came free for this use once [raw string literals](raw-strings.md) replaced its raw strings (2026-12-27); before that, `~=` took only a raw string, and `b ~= 24n + 45n` was refused ("'~=' must be followed by a string literal").
- **Decision 3.** The user first chose an error for a BigInt literal beside an operator outside `~=` ("Error"), then, the same day, a warning ("Change to warn").
- **`~:`.** Built with the rest, it would have been one more form; it was left out on 2026-12-27 because `~:` was then filed as a raw-string initializer ([`raw-property.md`](raw-property.md), not planned), and added on 2027-01-01 (decision 4), when the raw strings after `~=` were removed too (decision 5).
- **Alternatives considered:**
  - **Every operator, everywhere:** the spec's behavior without a mark, and D5's reason for not doing it: every file would pay a call at every operator and every condition.
  - **A file flag**, a `"use …"` word at the top of a file (`docs/GRAMMAR.md` §4) that makes every operator in the file take BigInts: simpler to write, but a file with one BigInt line pays at every operator. It could come later, beside `~=`, for files that are mostly BigInt math.
  - **Knowing the types:** the compiler cannot tell that a name holds a BigInt without types, and literals alone (`x + 1n`) cover too little.
  - **Methods** (`a.add(b)`): not standard, so the code would not run in any other engine.
