# Proposal: `x = |> …`, a pipe from the target

**Status:** planning: decided, not built yet. **Kind:** syntax, one of baseline's own forms: a pipe after `=` with no head, which starts from the target's value.

## Summary

Many updates repeat their target: `name = name.trim()`, `path = normalize(path)`. baseline's pipe (`docs/GRAMMAR.md` §6.1) already sends a value into an expression, where `%` stands for it: `path |> normalize(%)` is `normalize(path)`. This form leaves the pipe's head out after `=`, and the target's own value goes in:

```javascript
path = |> normalize(%);             // path = normalize(path)
name = |> %.trim().toLowerCase();   // name = name.trim().toLowerCase()
```

`x = |> f(%)` is `x = x |> f(%)`, with `x` worked out once.

## Motivation

An update that repeats its target is common, and the shortcuts cover a shape each: `+=` and the other compound assignments one operator, and baseline's `.=` a chain of members and calls that starts at the old value (`name .= trim()`), so `path = normalize(path)` can't be written with it. [Pipe assignment](pipe-assign.md), `x |>= f(%)`, was drafted to cover every shape, and was dropped for this spelling (2027-01-01): it uses the pipe as it is, with no new punctuator, and reads as an assignment first.

## Examples

```javascript
path = |> normalize(%);
retries = |> Math.max(% - 1, 0);
text = |> %.replace(/\r\n/g, '\n') |> %.split('\n');
settings.theme = |> % ?? 'dark';
this.#cache = |> % ?? new Map();

// A long chain reads top to bottom.
report =
    |> %.filter(Boolean)
    |> %.map(format)
    |> %.join('\n');
```

## Syntax

```
AssignmentExpression[In, Yield, Await] :
    …
    LeftHandSideExpression[?Yield, ?Await] = |> PipeTargetBody[?In, ?Yield, ?Await]

PipeTargetBody[In, Yield, Await] :
    PipeBody[?In, ?Yield, ?Await]
    PipeTargetBody[?In, ?Yield, ?Await] |> PipeBody[?In, ?Yield, ?Await]
```

`PipeBody` is the pipe's (`docs/GRAMMAR.md` §6.1). `x = |> f(%)` is a `SyntaxError` today, in standard code and in baseline, since no expression starts with `|>` (measured 2027-01-01, Node and baseline, with the `|>` on the same line and on the next). So no valid program changes meaning.

## Meaning

`target = |> body` works out the target once, reads its value `v`, works out the body with the topic `%` standing for `v`, as the pipe does, and stores the result in the target. The expression's value is the stored result.

- `x = |> f(%) |> g(%)` is `x = x |> f(%) |> g(%)`: the chain belongs to the assignment.
- `o[k()] = |> %.trim()` calls `k()` once.
- `name = |> %.toLowerCase()` calls `toLowerCase` with the old value as `this`, as `.=` does.

## Vanilla equivalent

```javascript
path = normalize(path);
retries = Math.max(retries - 1, 0);

var _o = o, _k = k();
_o[_k] = _o[_k].trim();
```

This is what baseline would emit: the pipe's compiled form, `(t = head, body)` with `%` as `t` (R-PIPE-1 in `docs/PROOF.md`), with the target's object and key read into hidden variables once, as the compound assignments do (R-ASSIGN-1).

## Restrictions

Each would be an early `SyntaxError`:

- **The pipe's rules** (`docs/GRAMMAR.md` §6.1): the first body uses `%` itself, `%` may not be used inside a function nested in a body, and `%` cannot be assigned.
- **A target that has a value:** a name or a property. Not a declaration (`const x = |> …` has no value to start from), and not a destructuring pattern.
- **`=` only.** `x ??= |> …`, `x ||= |> …`, `x += |> …` and the other compound and logical assignments are refused: `x ??= |> f(%)` would pipe a value already known to be nullish.
- **No optional chain as the target:** `a?.b = |> …` is refused, as any assignment to an optional chain is (§13.15.1).
- **Under `"ban proposals"`**, with the other additions, under a feature tag of its own, `pipe-target` (`docs/GRAMMAR.md` §9).

## Known issues

- **A head that isn't there.** A reader who knows the pipe looks for the value before `|>`. It is the target, written once, to the left of `=`.
- **TC39.** The Hack pipe proposal, which baseline's pipe follows, has no such form. If it gains one, its meaning wins (ESX wins).

## Decisions

Decided 2027-01-01, the user answering the draft's four questions:

- **Operators:** `=` only, as recommended.
- **Optional chains:** refused as targets, as recommended.
- **The topic:** the first body uses `%`, as a pipe's must, as recommended: a body that ignores the old value is a plain assignment (`x = |> 5` is refused; write `x = 5`).
- **Its tag:** one of its own, `pipe-target`, in the proposals group, where the recommendation was `pipeline`. So a file can ban it apart from the pipe.

## Open questions

None.

## History

- **2026-12-27:** [pipe assignment](pipe-assign.md), `x |>= f(%)`, was drafted to replace `.=`, and not taken; `.=` stayed.
- **2027-01-01:** pipe assignment was dropped for this spelling (the user: "`|>=` → `x = |> ...`"), and the user asked for it to be drafted (the hash-out: "Draft it"). `.=` stays beside it.
- **Later the same day:** the four questions were answered, and the proposal became planning.
