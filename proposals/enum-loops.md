# Proposal: `enum` loops

**Status:** planning (phase 0), to be built in three phases. **Kind:** a runtime helper first, then syntax, one of baseline's own forms.

## Summary

`for (const file of enum files)` walks a COM collection, such as a folder's files, a WMI query's results or a Dictionary's keys, the way `for (const file of …)` walks an array. It lowers to JScript's own `Enumerator` loop. It is built in three phases:

1. **A helper, `baseline.each(collection)`**, with no new syntax: the first step, and useful on its own.
2. **The loop**, `for (const file of enum collection)`.
3. **`enum` anywhere an iterable goes**, for iterables as well as collections: `[...enum folder.Files]`.

## Motivation

A COM collection is not iterable, so `for…of` over one throws `TypeError: object is not iterable` (measured 2026-12-24 under cscript with `fileSystem.Drives`). Today a script either writes JScript's loop by hand:

```javascript
for(var files = new Enumerator(folder.Files); !files.atEnd(); files.moveNext()) {
    var file = files.item();
    …
}
```

or writes a generator once and uses it everywhere:

```javascript
function* each(collection) {
    for(const items = new Enumerator(collection); !items.atEnd(); items.moveNext())
        yield items.item();
}

for(const file of each(folder.Files)) …
```

Phase 1 ships that generator, so no script has to write it. Phases 2 and 3 add a loop that needs no helper and costs no generator: the lowered loop is the hand-written one.

## Phase 1: `baseline.each`

`baseline.each(collection)` returns an iterator over a COM collection's items, made with `new Enumerator(collection)`, as the generator above does. It needs no syntax, so it works in any file baseline runs, `"use es3"` files and `baseline.eval` included:

```javascript
for(const file of baseline.each(folder.Files))
    console.log(file.Name);

const names = [...baseline.each(folder.Files)].map((file) => file.Name);
```

An array is accepted, as `Enumerator` accepts one; a string is refused with `Enumerator`'s TypeError, "Object not a collection". In phase 3, an iterable is iterated as `for…of` iterates it.

## Phase 2: the loop

### Syntax

```
ForInOfStatement :
    …
    for ( ForDeclaration of enum UnaryExpression ) Statement
```

`enum` marks the collection, and the binding is the declaration's own, `const` or `let`. The operand is a `UnaryExpression`, the operand phase 3 gives `enum` everywhere, so no loop written in phase 2 changes meaning in phase 3: `for (const x of enum a || b)` is a `SyntaxError` in phase 2, rather than `enum (a || b)` there and `(enum a) || b` later.

`enum` is a reserved word in all code (ES2025 §12.7.2), so the form cannot be read any other way, and no program that parses today changes meaning.

### Meaning

For `for (const file of enum collection) body`:

1. Evaluate `collection` once.
2. Make `new Enumerator(collection)`. JScript's `Enumerator` refuses what is not a collection, so a string throws its TypeError, "Object not a collection".
3. While the enumerator is not at its end, bind `file` to its current item, run the body, and move to the next item.
4. `file` is bound as the declaration says: a `const` cannot be assigned, a `let` can. Each iteration has a binding of its own, so a closure in the body keeps the item of its own iteration.
5. `break`, `continue`, labels, `return` and `throw` behave as in any `for…of`. There is no iterator to close: an `Enumerator` has no `return()`.

### Examples

```javascript
const fileSystem = new ActiveXObject('Scripting.FileSystemObject');

for(const file of enum fileSystem.GetFolder(source).Files)
    console.log(file.Name);

// The processes WMI knows of.
for(const process of enum GetObject('winmgmts:').ExecQuery('SELECT Name FROM Win32_Process'))
    console.log(process.Name);

// A Dictionary enumerates its keys.
for(const key of enum dictionary)
    console.log(key, dictionary.Item(key));

// Each closure keeps its own file.
const later = [];

for(const file of enum folder.Files)
    later.push(() => file.Name);
```

### Vanilla equivalent

The loop compiles to the one JScript scripts already use, with the item read in the loop's test:

```javascript
for(var bl$enum1 = new Enumerator(fileSystem.GetFolder(source).Files), file; !bl$enum1.atEnd() && typeof(file = bl$enum1.item()); bl$enum1.moveNext())
    console.log(file.Name);
```

- `typeof (…)` always gives a non-empty string, so it is always true: the test sets `file` without ever stopping the loop, whatever the item is (`0`, `""` and `null` included).
- The item is read before the enumerator moves, and the move is the loop's update. `moveNext()` returns undefined, and moving first would skip the first item.
- This is the plain form, for a body with no closure that keeps `file`. For one that does, the binding lives in a per-iteration environment object instead of a `var`, as for any `for (const …)` loop (R-LOOP-1 in `docs/PROOF.md`).
- For a `const`, an assignment to `file` in the body compiles to the TypeError a `const` write throws.

## Phase 3: iterables, and `enum` anywhere

### Syntax

```
UnaryExpression :
    …
    enum UnaryExpression
```

The phase 2 loop becomes one use of this expression. An expression statement cannot start with `enum`, as it cannot with `class` or `function`, since there an `enum` begins a declaration ([`enum` declarations](enum.md)); `(enum x)` can.

### Meaning

`enum value` evaluates `value` and gives something to iterate:

- a value with a `Symbol.iterator` method is iterated as `for…of` iterates it, arrays included;
- anything else goes to `new Enumerator(value)`, which refuses what is not a collection.

So `enum` means "iterate this, whatever it is", and works wherever an iterable is expected:

```javascript
const names = [...enum folder.Files].map((file) => file.Name);
const unique = new Set(enum dictionary);
const [first] = enum folder.SubFolders;

for(const value of enum anyIterableOrCollection) …
```

A loop's lowering gains a test at its start, which picks `for…of`'s iteration or the `Enumerator` loop above. Anywhere else, `enum value` lowers to `baseline.each(value)`.

## Restrictions

- **`for…of` only, in phase 2.** `for (const x in enum c)` is a `SyntaxError` (see the open questions), and so is `for await (const x of enum c)`.
- **A declaration's binding.** Phase 2 takes `const` or `let`. `for (var x of enum c)` and `for (x of enum c)` are refused, since they bind nothing of their own.
- **The operand must be a collection** in phases 1 and 2: something JScript's `Enumerator` accepts, a COM collection or an array (measured: `new Enumerator([1, 2])` gives 1, then 2). A string is refused at run time. Phase 3 accepts any iterable too.
- **Windows Script Host only.** `Enumerator` is JScript's, so code that uses the form runs nowhere else, as code that uses `ActiveXObject` does. Its fixtures cannot have Node as their reference; they belong in `tests/tools/host-check.js`.

## Known issues

- **TC39's `enum`.** TC39's enum proposal (Stage 1 since April 15, 2025, <https://github.com/rbuckton/proposal-enum>) gives `enum` a meaning in declarations only, and "does not currently support `enum` expressions". This proposal is an `enum` expression, in a loop head from phase 2 and anywhere from phase 3, so it would collide with any enum expression TC39 adds later. The rule that ESX wins (see the [README](README.md)) then decides.
- **The live collection.** What an `Enumerator` does when the collection changes during the loop (deleting the file being visited) is the COM object's business, not the language's.
- **Arrays, until phase 3.** In phases 1 and 2 an array is walked by `Enumerator`, not by the array's iterator, so a subclass's or a patched `Symbol.iterator` is not used. Phase 3 uses the iterator.
- **The test in phase 3.** A loop over `enum value` no longer knows at compile time which loop it is, so it costs one test per loop, not per item.

## Decisions

Decided 2026-12-24; implementation is deferred.

- **Form A or Form B:** Form B, built in phase 2. Form A, `for (enum file of files)` with `enum` in place of `const`, is dropped: it could never grow into an expression.
- **Iterables too:** yes, in phase 3, with `enum` usable anywhere an iterable is expected (`[...enum folder.Files]`).
- **A runtime helper:** yes, as phase 1, the first step toward the syntax.

## Open questions

- **`for…in`.** Should `for (const k in enum c)` mean anything? An `Enumerator` gives items, not keys, so the natural reading ("the keys of this collection") has no source. An earlier draft let it walk an enum declared in place.
