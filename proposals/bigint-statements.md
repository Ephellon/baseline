# Proposal: `~=` for BigInt arithmetic

**Status:** draft. **Kind:** syntax, one of baseline's own forms, and the runtime's BigInt arithmetic: a new use for `~=` once [raw string literals](raw-strings.md) retire its raw strings.

## Summary

`~=` in place of `=` marks a statement that does BigInt arithmetic:

```javascript
const b ~= 24n + 45n;       // 69n
```

On the right of `~=`, the operators follow the spec for BigInts: `+`, `-`, `*`, `/`, `%`, `**`, the shifts and bitwise operators, unary `-` and `~`, `++` and `--`, the comparisons, and the tests of conditions, where `0n` is false. Everywhere else, baseline's operators stay JScript's own, and a BigInt operand throws a `TypeError`, as now (`docs/CONTRACT.md` D5). In a standard engine, `~=` would simply be `=`: the signal changes no result, it only tells baseline where to compile operators that can take BigInts.

## Motivation

baseline accepts BigInt literals, `BigInt()`, `BigInt.asIntN` and `asUintN` and the BigInt methods, but not BigInt arithmetic: `10n + 5n` throws "BigInt arithmetic is not supported" in both engines (measured 2026-12-27 under `baseline.eval`). D5 gives the reason: supporting the operators "would mean rewriting every arithmetic operator in every file, and every test of a condition". An operator sent through the runtime is a function call, and under cscript a call ran 2.3 to 2.7 times slower than JScript's own `+` (measured 2026-12-27, a million additions, three rounds).

Windows Script Host code meets numbers beyond 2^53 more than one would think: a `FILETIME` counts 100-nanosecond ticks since 1601 (about 1.3 × 10^17 today), a registry `QWORD` is 64 bits, and a file's size, a disk's free space or a hash can pass 2^53. Today such a script cannot do the arithmetic in compiled code at all. A signal on the statements that need it lets those statements pay for BigInt operators and leaves every other line as fast as it is.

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
```

(with the usual `[In, Yield, Await]` parameters.) `~=` is the punctuator it is today (`docs/GRAMMAR.md` §5.2); what may follow it changes, from a raw string literal to any expression. Its target is anything `=` takes there.

`const b ~= 24n + 45n` and `b ~= 24n + 45n` are `SyntaxError`s today in Node and in baseline (measured 2026-12-27: "Missing initializer in const declaration", and "'~=' must be followed by a string literal"). Only `p ~= "C:\temp"`, `~=`'s raw assignment, parses, and the switch below keeps it from changing meaning.

## Meaning

The statement is evaluated as it would be with `=`, except that every operator written on the right of `~=` follows the spec for BigInt operands:

- **Arithmetic:** `+`, `-`, `*`, `/`, `%` and `**` on two BigInts give a BigInt. `/` truncates toward zero; `/` and `%` by `0n` throw a `RangeError`, and so does `**` with a negative exponent. A BigInt beside a Number throws a `TypeError`, and `+` with a string joins the BigInt's digits, as everywhere.
- **Bits:** `<<`, `>>`, `&`, `|`, `^` and `~` work on BigInts as two's-complement integers of unlimited width; `>>>` on a BigInt throws a `TypeError`, as the spec says.
- **Unary and update:** `-x`, `++x`, `x--` and the compound assignments (`x += 1n`) work on BigInts.
- **Comparisons:** `<`, `<=`, `>`, `>=`, `==` and `!=` compare a BigInt with a BigInt, a Number or a string by mathematical value: `10n < 11` is `true`, and `10n == 10` is `true`.
- **Conditions:** `!`, `&&`, `||` and `? :` treat `0n` as false. (`??` needs nothing: a BigInt is never nullish.)
- **Numbers and strings** keep the results they have everywhere: these are the spec's operators for every type of operand, only slower.

"Written on the right" is lexical: an operator inside a function or arrow written there is covered too (question 2).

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
const half      ~= total / 2n;                           // truncated
const wrong     ~= 1n + 1;                               // TypeError, as the spec says
```

## Vanilla equivalent

In plain JavaScript, `~=` is `=`:

```javascript
const b = 24n + 45n;
const ticks = (BigInt(high) << 32n) | BigInt(low);
```

What baseline would emit for JScript: each operator on the right of `~=` becomes a call into the runtime, which takes any operand and follows the spec; every other operator stays native. (`bl$.add` is the runtime's `+` today, R-PRIM-2 in `docs/PROOF.md`; the other names are for illustration.)

```javascript
var b = bl$.add(bl$.bigint("24"), bl$.bigint("45"));
var ticks = bl$.bitOr(bl$.shiftLeft(BigInt(high), bl$.bigint("32")), BigInt(low));
```

## Restrictions

Each is an early `SyntaxError`:

- **Not a lone string literal.** `x ~= "…"` was `~=`'s raw string: once that retires, it is refused, with a message naming `x = @"…"` (see below).
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `bigint-statements`.

## The switch from raw strings

Today `~=` takes only a raw string literal. Under this proposal, a right side that is anything else has the new meaning at once: no program has one today. A right side that is a lone string literal keeps the raw meaning, with a warning, for the one published version [raw string literals](raw-strings.md) give it (its decision 2), and is then refused. So no line written for the old meaning ever compiles to something else without an error.

## Known issues

- **Only where marked.** A BigInt made with `~=` is an ordinary BigInt after it: `const c = b + 1n` on the next line throws, as D5 says. Every statement that does BigInt math needs the signal. The compiler can see a BigInt literal beside an arithmetic operator outside `~=` (`b + 1n`, `x * 2n`), which always throws there, and could warn (question 3).
- **Conditions outside.** `if(total)` outside `~=` treats `0n` as true (D5), and `total != 0n` there throws. `total !== 0n` works everywhere, since `===` and `!==` compare BigInts by value; or `const any ~= total != 0n`.
- **Speed.** Every operator on the right of `~=` is a call, Numbers' too: a statement is best kept to its BigInt math.
- **The runtime's part.** The runtime keeps a BigInt as its decimal digits, with conversions to other radices and the modular reduction of `asIntN` and `asUintN`, but no arithmetic. This proposal adds addition, subtraction, multiplication, division with remainder, exponentiation, the shifts and the bitwise operators (on two's complement, as `asIntN` works now) and comparison, once, in the runtime both engines share, so `baseline.eval` gives the same results.
- **Reading it.** `~` suggests "about", the opposite of exact integers, and in Lua and MATLAB `~=` is "not equal". A reader new to baseline has to learn that here it marks BigInt math.
- **Other uses of `~=`.** [`~=` as catch assignment](catch-assign.md), deferred, wanted the same punctuator. If this proposal takes `~=`, that one needs another spelling when it is picked up.
- **TC39.** BigInt is standard, and no TC39 proposal uses `~=`. If one does, its meaning wins (ESX wins).

## Alternatives considered

- **Every operator, everywhere:** the spec's behavior without a signal, and D5's reason for not doing it: every file would pay a call at every operator and every condition.
- **A file flag**, a `"use …"` word at the top of a file (`docs/GRAMMAR.md` §4) that makes every operator in the file take BigInts: simpler to write, but a file with one BigInt line pays at every operator. It could come later, beside `~=`, for files that are mostly BigInt math.
- **Knowing the types:** the compiler cannot tell that a name holds a BigInt without types, and literals alone (`x + 1n`) cover too little.
- **Methods** (`a.add(b)`): not standard, so the code would not run in any other engine.

## Decisions

None yet.

## Open questions

1. **Where:** declarations and assignments, as drafted, or class fields too (`total ~= 0n` in a class body), and an expression form for arguments and `return` (`f(~(a + b))` would be the bitwise `~`, so it needs another spelling)?
2. **Nested functions:** are the operators inside a function written on the right covered, as drafted (what is written after `~=` takes BigInts), or only the statement's own?
3. **A BigInt literal beside an operator outside `~=`:** a warning, as suggested above, an error, since it always throws, or nothing?
