# Proposal: pipe assignment `|>=`

**Status:** dropped (2027-01-01), in favor of [`x = |> …`](pipe-target.md); `.=` stays. This file is kept as notes. **Kind:** syntax, one of baseline's own forms: `target |>= body`.

## Summary

Many updates repeat their target: `name = name.trim()`, `path = normalize(path)`. baseline already has two shortcuts for them. Its pipe (`docs/GRAMMAR.md` §6.1) sends a value into an expression, where `%` stands for it: `path |> normalize(%)` is `normalize(path)`. Its `.=` (`docs/GRAMMAR.md` §6.3) calls a method of a variable and stores the result: `name .= trim()` is `name = name.trim()`. This proposal would have joined the two, a pipe that stores its result back:

```javascript
name |>= %.trim().toLowerCase();    // name .= trim().toLowerCase()
path |>= normalize(%);              // which .= cannot write
```

`x |>= f(%)` is `x = x |> f(%)`, with `x` worked out once. It does what `.=` does, and also what `.=` cannot: a call that takes the old value as an argument, an operator, a chain of pipes.

## Motivation

An update that repeats its target is common: `name = name.trim()`, `path = normalize(path)`, `retries = Math.max(retries - 1, 0)`. The compound assignments (`+=`, `??=`) cover one operator each. `.=` covers one shape, a member and call chain that starts at the old value: its tail ends where the chain ends, so `a .= b + 1` is a `SyntaxError`, and `path = normalize(path)` cannot be written with it at all.

The pipe already has the general shape: its topic `%` stands for the value, wherever the body uses it. An assignment form of the pipe covers every update that repeats its target, and it is a second spelling of a form ESX already has, with the same topic rules, rather than a new shape to learn.

## Examples

```javascript
name |>= %.trim().toLowerCase();
path |>= normalize(%);
retries |>= Math.max(% - 1, 0);
text |>= %.replace(/\r\n/g, '\n') |> %.split('\n');
lines |>= %.filter(Boolean);
this.#cache |>= % ?? new Map();
```

## Syntax

```
AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] |>= PipeAssignBody[?In, ?Yield, ?Await]

PipeAssignBody[In, Yield, Await] :
    PipeBody[?In, ?Yield, ?Await]
    PipeAssignBody[?In, ?Yield, ?Await] |> PipeBody[?In, ?Yield, ?Await]
```

`|>=` is one punctuator, and `PipeBody` is the pipe's (`docs/GRAMMAR.md` §6.1), a `ConditionalExpression`. `a |>= b` is a `SyntaxError` today: in standard code `|` cannot be followed by `>=`, and under baseline's pipe a body cannot begin with `=` (measured 2026-12-27: `a |>= % + 1` is refused by Node and by baseline). So no valid program changes meaning.

## Meaning

`target |>= body` finds the target once, reads its value `v`, works out the body with the topic `%` standing for `v`, as the pipe does, and stores the result in the target. The expression's value is the stored result.

- `x |>= f(%) |> g(%)` is `x = x |> f(%) |> g(%)`: the chain belongs to the assignment, as it does in `x = a |> f(%)`.
- `o[k()] |>= %.trim()` calls `k()` once.
- `name |>= %.toLowerCase()` calls `toLowerCase` with the old value as `this`, as `.=` does.

## Vanilla equivalent

```javascript
name = name.trim().toLowerCase();
path = normalize(path);
retries = Math.max(retries - 1, 0);

var _o = o, _k = k();
_o[_k] = _o[_k].trim();
```

This is what baseline would emit: the pipe's compiled form, `(t = head, body)` with `%` as `t` (R-PIPE-1 in `docs/PROOF.md`), with the target's object and key read into hidden variables once, as the compound assignments do (R-ASSIGN-1).

## Restrictions

Each would be an early `SyntaxError`:

- **The pipe's rules** (`docs/GRAMMAR.md` §6.1): the first body must use `%` itself, `%` may not be used inside a function nested in a body, and `%` cannot be assigned. An arrow, an assignment or a `yield` as a body goes in parentheses.
- **A simple target.** A name or a property, not a destructuring pattern or an optional chain, as for `.=` and the compound assignments.
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `pipe-assign`.

## Known issues

- **Longer for a method call.** `name |>= %.toLowerCase()` is three characters longer than `name .= toLowerCase()`. That is the cost of one form for every shape of update.
- **`%` beside `%=`.** `x |>= % % 2` is the topic modulo 2, and `x %= 2` stays a compound assignment: the parser tells the topic from the operator by position, as it does in any pipe (`docs/GRAMMAR.md` §5.2).
- **TC39.** The Hack pipe proposal, which baseline's pipe follows, has no assignment form. If it gains one, its meaning wins (ESX wins); if the pipe's topic token changes, `|>=` follows it.

## Decisions

- **Not taken, 2026-12-27:** asked whether `|>=` should replace `.=`, the user answered "no; looks worse, and is more difficult to read". `.=` stays as it is, and so do [`final`](final.md)'s `.= final` forms.

## Open questions

None.

## History

`|>=` was drafted (2026-12-27) to replace `.=`, which is built and published (`docs/GRAMMAR.md` §6.3). The draft planned:

- **`.=`'s end.** `target .= tail` is `target |>= %.tail`. The draft recommended keeping `.=` for one published version, with a warning that names the new spelling, then refusing it, and asked whether to keep `.=` beside `|>=` instead. Its feature tag, `dot-assign` (`docs/GRAMMAR.md` §9), would have given way to `pipe-assign`.
- **`.=`'s lexing case would go with it.** `1.=2` reads `1.` then `=` (`docs/GRAMMAR.md` §5.2), a rule `|>=` does not need.
- **[`final`](final.md)'s `.= final tail`** would have become `|>= final body`: `f |>= final %.toUpperCase()`.

It was not taken, and `.=` stays.

- **2027-01-01:** dropped, in favor of `x = |> …` (the user: "`|>=` → `x = |> ...`"), a pipe after `=` that starts from the target's value, spelled with the pipe itself rather than a new punctuator. It was drafted the same day, as [its own proposal](pipe-target.md).
