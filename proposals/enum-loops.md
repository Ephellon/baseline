# Proposal: `enum` loops

**Status:** dropped (2027-01-01), in favor of an ordinary `for…of`: the runtime walks a COM collection as an iterable since `docs/CONTRACT.md` D42, so `for (const file of folder.Files)` already works, in both engines. These are notes now. **Kind:** a helper function first, then new syntax, one of baseline's own forms.

## Summary

Windows hands scripts many lists that are not JavaScript arrays: the files in a folder, the programs running, the keys of a dictionary. These are COM collections, and `for…of` cannot walk one. This proposal lets you write `enum` before such a list, and then it can:

```javascript
for (const file of enum folder.Files)
    console.log(file.Name);
```

baseline compiles the loop to the one JScript scripts write by hand, with JScript's `Enumerator`. It is built in three phases:

1. **A helper, `baseline.each(collection)`**, with no new syntax: the first step, and useful on its own.
2. **The loop**, `for (const file of enum collection)`.
3. **`enum` anywhere a list to walk goes**, for arrays and other iterables as well as collections: `[...enum folder.Files]`.

## Motivation

A COM collection is not iterable, so `for…of` over one throws `TypeError: object is not iterable` (measured 2026-12-24 under cscript with `fileSystem.Drives`). Today a script either writes JScript's own loop by hand, with an `Enumerator`, the JScript object that walks a collection:

```javascript
for(var files = new Enumerator(folder.Files); !files.atEnd(); files.moveNext()) {
    var file = files.item();
    …
}
```

or writes a generator once, a function that hands out values one at a time, and uses it everywhere:

```javascript
function* each(collection) {
    for(const items = new Enumerator(collection); !items.atEnd(); items.moveNext())
        yield items.item();
}

for(const file of each(folder.Files)) …
```

Phase 1 ships that generator, so no script has to write it. Phases 2 and 3 add a loop that needs no helper and costs no generator: the compiled loop is the hand-written one.

## Phase 1: `baseline.each`

`baseline.each(collection)` returns an iterator over a COM collection's items, made with `new Enumerator(collection)`, as the generator above does. It needs no new syntax, so it works in any file baseline runs, `"use es3"` files and `baseline.eval` included:

```javascript
for(const file of baseline.each(folder.Files))
    console.log(file.Name);

const names = [...baseline.each(folder.Files)].map((file) => file.Name);
```

An array is accepted, as `Enumerator` accepts one; a string is refused with `Enumerator`'s TypeError, "Object not a collection". In phase 3, an iterable is walked as `for…of` walks it.

## Phase 2: the loop

### Examples

```javascript
const fileSystem = new ActiveXObject('Scripting.FileSystemObject');

for(const file of enum fileSystem.GetFolder(source).Files)
    console.log(file.Name);

// The processes WMI (Windows Management Instrumentation) knows of.
for(const process of enum GetObject('winmgmts:').ExecQuery('SELECT Name FROM Win32_Process'))
    console.log(process.Name);

// A Scripting.Dictionary enumerates its keys.
for(const key of enum dictionary)
    console.log(key, dictionary.Item(key));

// Each function made in the loop keeps its own file.
const later = [];

for(const file of enum folder.Files)
    later.push(() => file.Name);
```

### Syntax

```
ForInOfStatement :
    …
    for ( ForDeclaration of enum UnaryExpression ) Statement
```

`enum` marks the collection, and the loop's variable is declared with `const` or `let`. What follows `enum` is a `UnaryExpression`: a name, a member like `folder.Files`, a call, or anything in parentheses, but not `a || b` without them. That is the same operand phase 3 gives `enum` everywhere, so no loop written in phase 2 changes meaning in phase 3: `for (const x of enum a || b)` is a `SyntaxError` in phase 2, rather than `enum (a || b)` there and `(enum a) || b` later.

`enum` is a reserved word in all code (ES2025 §12.7.2), so the form cannot be read any other way, and no program that runs today changes meaning.

### Meaning

For `for (const file of enum collection) body`:

1. Evaluate `collection` once.
2. Make `new Enumerator(collection)`. JScript's `Enumerator` refuses what is not a collection, so a string throws its TypeError, "Object not a collection".
3. While the enumerator is not at its end, set `file` to its current item, run the body, and move to the next item.
4. `file` is declared as the loop says: a `const` cannot be assigned, a `let` can. Each turn of the loop has a `file` of its own, so a function made in the body keeps the item of its own turn.
5. `break`, `continue`, labels, `return` and `throw` behave as in any `for…of`. There is no iterator to close: an `Enumerator` has no `return()`.

### Vanilla equivalent

The loop compiles to the one JScript scripts already use, with the item read in the loop's test:

```javascript
for(var bl$enum1 = new Enumerator(fileSystem.GetFolder(source).Files), file; !bl$enum1.atEnd() && typeof(file = bl$enum1.item()); bl$enum1.moveNext())
    console.log(file.Name);
```

- `typeof (…)` always gives a non-empty string, so it is always true: the test sets `file` without ever stopping the loop, whatever the item is (`0`, `""` and `null` included).
- The item is read before the enumerator moves, and the move is the loop's update. `moveNext()` returns undefined, and moving first would skip the first item.
- This is the plain form, for a body where no function keeps `file`. For one where a function does, `file` lives in an object made for each turn instead of a `var`, as for any `for (const …)` loop (R-LOOP-1 in `docs/PROOF.md`).
- For a `const`, an assignment to `file` in the body compiles to the TypeError a `const` write throws.

## Phase 3: iterables, and `enum` anywhere

### Examples

```javascript
const names = [...enum folder.Files].map((file) => file.Name);
const unique = new Set(enum dictionary);
const [first] = enum folder.SubFolders;

for(const value of enum anyIterableOrCollection) …
```

### Syntax

```
UnaryExpression :
    …
    enum UnaryExpression
```

The phase 2 loop becomes one use of this expression. A statement cannot start with `enum`, as it cannot with `class` or `function`, since there an `enum` begins a declaration ([`enum` declarations](enum.md)); `(enum x)` can.

### Meaning

`enum value` evaluates `value` and gives something to walk:

- a value that has a `Symbol.iterator` method, as arrays do, is walked as `for…of` walks it;
- anything else goes to `new Enumerator(value)`, which refuses what is not a collection.

So `enum` means "walk this, whatever it is", and works wherever a list to walk is expected. A loop's compiled form gains a test at its start, which picks `for…of`'s way or the `Enumerator` loop above. Anywhere else, `enum value` compiles to `baseline.each(value)`.

## Restrictions

- **`for…of` only.** `for (const x in enum c)` is a `SyntaxError`, in every phase: an `Enumerator` gives items, and has no keys to walk. So is `for await (const x of enum c)`.
- **The loop declares its variable.** Phase 2 takes `const` or `let`. `for (var x of enum c)` and `for (x of enum c)` are refused, since they declare nothing of their own.
- **The operand must be a collection** in phases 1 and 2: something JScript's `Enumerator` accepts, a COM collection or an array (measured: `new Enumerator([1, 2])` gives 1, then 2). A string is refused when the loop runs. Phase 3 accepts any iterable too.
- **Windows Script Host only.** `Enumerator` is JScript's, so code that uses the form runs nowhere else, as code that uses `ActiveXObject` does. Its tests cannot use Node's results as the expected ones; they belong in `tests/tools/host-check.js`.

## Known issues

- **TC39's `enum`.** TC39's enum proposal (Stage 1 since April 15, 2025, <https://github.com/rbuckton/proposal-enum>) gives `enum` a meaning in declarations only, and "does not currently support `enum` expressions". This proposal is an `enum` expression, in a loop head from phase 2 and anywhere from phase 3, so it would collide with any enum expression TC39 adds later. The rule that ESX wins (see the [README](README.md)) then decides.
- **A collection that changes.** What an `Enumerator` does when the collection changes during the loop (deleting the file being visited) is up to the COM object, not the language.
- **Arrays, until phase 3.** In phases 1 and 2 an array is walked by `Enumerator`, not by the array's own iterator, so a subclass's or a patched `Symbol.iterator` is not used. Phase 3 uses the iterator.
- **The test in phase 3.** A loop over `enum value` no longer knows when it is compiled which loop it is, so it costs one test per loop, not per item.

## Decisions

Decided 2026-12-24; nothing is built yet.

- **Which form:** `for (const file of enum files)`, built in phase 2 (see History for the other form).
- **Iterables too:** yes, in phase 3, with `enum` usable anywhere a list to walk is expected (`[...enum folder.Files]`).
- **A helper:** yes, as phase 1, the first step toward the syntax.
- **`for…in`:** it means nothing, and is refused. No keys are walked.

## Open questions

None.

## History

Two forms were first put (2026-12-24): Form A, `for (enum file of files)`, with `enum` in place of `const`, and Form B, the `enum` before the collection. Form B was chosen. Form A was dropped: it could never grow into an expression, as phase 3 makes `enum`.

- **2027-01-01:** dropped, in favor of an ordinary `for…of` (the user: "normal `for...of`, now that `Enumerator` is natively handled as an `Iterator`"). `docs/CONTRACT.md` D42 made every COM collection iterable: `for…of`, spread, destructuring, `Array.from` and the other built-ins that iterate walk it with one `Enumerator`. That is what all three phases were for, with no helper and no new syntax; only phase 3's `enum` before an array had no use left.
