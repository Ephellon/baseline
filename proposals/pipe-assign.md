# Proposal: pipe assignment `|>=`

**Status:** draft. **Kind:** syntax, one of baseline's own forms: `target |>= body`, which would replace `.=` (`docs/GRAMMAR.md` §6.3).

## Summary

`x |>= f(%)` is `x = x |> f(%)`, with `x` evaluated once: the pipe (`docs/GRAMMAR.md` §6.1) with its target as the head, and its result stored back.

```javascript
name |>= %.trim().toLowerCase();    // name .= trim().toLowerCase()
path |>= normalize(%);              // which .= cannot write
```

It does what `.=` does, and also what `.=` cannot: a call that takes the old value as an argument, an operator, a chain of pipes.

## Motivation

An update that repeats its target is common: `name = name.trim()`, `path = normalize(path)`, `retries = Math.max(retries - 1, 0)`. The compound assignments (`+=`, `??=`) cover one operator each. `.=` covers one shape, a member and call chain that starts at the old value: its tail ends where the chain ends, so `a .= b + 1` is a `SyntaxError`, and `path = normalize(path)` cannot be written with it at all.

The pipe already has the general shape: its topic `%` stands for the value, wherever the body uses it. An assignment form of the pipe covers every update that repeats its target, and it is a second spelling of a form ESX already has, with the same topic rules, rather than a new shape to learn.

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

`target |>= body` evaluates the target reference once, reads its value `v`, evaluates the body with the topic bound to `v`, as the pipe does, and stores the result in the target. The expression's value is the stored result.

- `x |>= f(%) |> g(%)` is `x = x |> f(%) |> g(%)`: the chain belongs to the assignment, as it does in `x = a |> f(%)`.
- `o[k()] |>= %.trim()` calls `k()` once.
- `name |>= %.toLowerCase()` calls `toLowerCase` with the old value as `this`, as `.=` does.

## Examples

```javascript
name |>= %.trim().toLowerCase();
path |>= normalize(%);
retries |>= Math.max(% - 1, 0);
text |>= %.replace(/\r\n/g, '\n') |> %.split('\n');
lines |>= %.filter(Boolean);
this.#cache |>= % ?? new Map();
```

## Vanilla equivalent

```javascript
name = name.trim().toLowerCase();
path = normalize(path);
retries = Math.max(retries - 1, 0);

var _o = o, _k = k();
_o[_k] = _o[_k].trim();
```

This is what baseline would emit: the pipe's lowering, `(t = head, body)` with `%` as `t` (R-PIPE-1 in `docs/PROOF.md`), with the target's object and key read into temporaries once, as the compound assignments do (R-ASSIGN-1).

## Restrictions

Each is an early `SyntaxError`:

- **The pipe's rules** (`docs/GRAMMAR.md` §6.1): the first body must use `%` itself, `%` may not be used inside a function nested in a body, and `%` cannot be assigned. An arrow, an assignment or a `yield` as a body is parenthesized.
- **A simple target.** An identifier or a member expression, not a pattern or an optional chain, as for `.=` and the compound assignments.
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `pipe-assign`, which would replace `dot-assign` (`docs/GRAMMAR.md` §9).

## What `.=` becomes

- **`.=`** is built and published (`docs/GRAMMAR.md` §6.3). `target .= tail` is `target |>= %.tail`. This draft recommends keeping `.=` for one published version, with a warning that names the new spelling, then refusing it (question 3). Nothing in this repository uses it outside its own fixtures and documentation.
- **`.=`'s lexing case goes with it.** `1.=2` reads `1.` then `=` (`docs/GRAMMAR.md` §5.2), a rule `|>=` does not need.
- **[`final`](final.md)'s `.= final tail`** would become `|>= final body`: `f |>= final %.toUpperCase()`.

## Known issues

- **Longer for a method call.** `name |>= %.toLowerCase()` is three characters longer than `name .= toLowerCase()`. That is the cost of one form for every shape of update; question 2 asks whether to keep `.=` beside it.
- **`%` beside `%=`.** `x |>= % % 2` is the topic modulo 2, and `x %= 2` stays a compound assignment: the parser tells the topic from the operator by position, as it does in any pipe (`docs/GRAMMAR.md` §5.2).
- **TC39.** The Hack pipe proposal, which baseline's pipe follows, has no assignment form. If it gains one, its meaning wins (ESX wins); if the pipe's topic token changes, `|>=` follows it.

## Decisions

None yet.

## Open questions

1. **`|>=` in place of `.=`?** This draft recommends it.
2. **Keep `.=` as a shorthand** for `|>= %.`? This draft recommends not: two spellings for one update, and a lexing rule kept for the shorter one.
3. **`.=`'s retirement:** a warning for one published version and then a `SyntaxError`, or a `SyntaxError` at once? This draft recommends the warning first, as for `~=` in [raw string literals](raw-strings.md).
