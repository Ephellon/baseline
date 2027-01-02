# Proposal: `native` functions

**Status:** dropped (2027-01-01), in favor of [`protected`](protected.md) functions, which report `function f() { [native code] }` as this form would have. These are notes now. **Kind:** syntax, one of baseline's own forms.

## Summary

When a script turns a function into text, to print it or show it in an error, it gets the function's whole source. A built-in function shows only its header, with `[native code]` for a body: `String(Math.max)` is `function max() { [native code] }`. Writing `native` before your own function makes it show itself the same way:

```javascript
native function clamp(min = 0, max = Infinity) {
    …
}

String(clamp);   // "function clamp(min = 0, max = Infinity) { [native code] }"
```

Nothing else about the function changes.

## Motivation

A function's source shows wherever it is turned into text: `String(f)`, `"" + f`, an error message that includes it, the console's inspector. Under baseline that text is the compiled output, not what the author wrote (`docs/CONTRACT.md` D7), which is long and says nothing useful. A library that wants its functions to read like built-ins, and be printed as tidily as `Math.max`, has no way to say so.

## Examples

```javascript
native function writeFile(name, path = null) {
    …
}

String(writeFile);            // "function writeFile(name, path = null) { [native code] }"

const console = {
    native log(...items) { … },
    native get location() { return '<console.js>'; },
};

String(console.log);          // "function log(...items) { [native code] }"
String(Object.getOwnPropertyDescriptor(console, 'location').get);
                              // "function get location() { [native code] }"

class Store {
    native static open(path) { … }
    native async save(record) { … }
    native *entries() { … }
}

String(Store.open);                     // "function open(path) { [native code] }"
String(Store.prototype.save);           // "async function save(record) { [native code] }"
String(Store.prototype.entries);        // "function* entries() { [native code] }"
String(writeFile.bind(null)); // a bound function's own text: not marked
```

## Syntax

`native` goes before everything else that describes the function, except [`protected`](protected.md) (deferred), which comes first: `protected native function f() {}`.

```
native function name ( params ) { body }
native async function name ( params ) { body }
native function* name ( params ) { body }
native async function* name ( params ) { body }

// in an object literal or a class body
native name ( params ) { body }
native get name () { body }
native set name ( value ) { body }
native async name ( params ) { body }
native * name ( params ) { body }
native static name ( params ) { body }     // class bodies
```

`native` is an ordinary name in ESX (and in JScript, measured 2026-12-24), so it is a keyword only in these positions, with no line break between it and what follows, as `async` is. `native function f() {}` on one line is a `SyntaxError` today: a name followed by `function` can't be joined into anything valid. So no program that runs today changes meaning, and `native` on a line of its own before `function f() {}` keeps its meaning: the expression `native`, then a declaration.

## Meaning

The function is made as it would be without `native`, and marked. For a marked function, `Function.prototype.toString`, which turns a function into text, gives a text modeled on the spec's form for built-in functions (NativeFunction, ES2025 §20.2.3.5), made when compiling from the function's own header:

- `function`, with the other words its header has: `async` before it for an async function, `*` after it for a generator (`async function*` for both), and `get` or `set` after it for a getter or setter. `static` is not part of a method's own text, so it is left out;
- the function's name, as its `name` property gives it;
- its parameter list as written, without comments, printed with standard spacing: one space around `=` and after each comma, none inside the parentheses;
- `{ [native code] }`.

So `native function clamp(min=0,max=Infinity /* inclusive */) { … }` reports `function clamp(min = 0, max = Infinity) { [native code] }`. The console's inspector prints it as it prints a built-in.

Nothing else changes. The function can be called, its `name` and `length` are its own, and `typeof` is `'function'`. The mark belongs to the function alone: a function that a marked function makes, returns or binds is not marked.

## Vanilla equivalent

In ESX, a table of texts and a replaced `Function.prototype.toString` do it, for every way a function is turned into text. The compiler would write each text out, as here:

```javascript
const nativeText = new WeakMap();
const sourceText = Function.prototype.toString;

function toString() {
    return nativeText.has(this) ? nativeText.get(this) : sourceText.call(this);
}

nativeText.set(toString, 'function toString() { [native code] }');    // the replacement reads as native too
Object.defineProperty(Function.prototype, 'toString', { value: toString, writable: true, configurable: true });

function clamp(min = 0, max = Infinity) {
    …
}

nativeText.set(clamp, 'function clamp(min = 0, max = Infinity) { [native code] }');
```

In plain JScript, which cannot replace what its own built-ins call, a `toString` on the function itself covers `String(f)`, `"" + f` and `f.toString()`, though not `Function.prototype.toString.call(f)`:

```javascript
function clamp(min, max) {
    …
}

clamp.toString = function() {
    return "function clamp(min = 0, max = Infinity) { [native code] }";
};
```

baseline would do the first, in its runtime: compiled code records the function's text where the function is made, and the runtime's `Function.prototype.toString` gives it for a marked one.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **`native` comes first**, after `protected` only. `async native function f() {}` and `static native m() {}` are refused.
- **Named functions only.** Not on arrow functions, and not on a function expression with no name: there is no name to report.
- **Not on classes.** `native class C {}` is refused; a class's methods can each be marked.

`protected` is not part of this proposal; [its own proposal](protected.md), deferred, gives it another meaning.

## Known issues

- **Hiding, not protecting.** The source is still in the file, and in the compiled output. Anyone who reads the script reads the function. `native` only changes what the function reports.
- **The header shows.** Parameter names and default values appear in the text, so a default that holds something the author would rather not print (a path, a key) is printed.
- **It breaks the spec on purpose.** §20.2.3.5 gives the source text for a function written in JavaScript. A marked function is one, so the form would be a deviation, a place where baseline differs from the spec, added deliberately, and `docs/CONTRACT.md` would list it.
- **Not quite the spec's built-in form.** The spec's form for built-ins has no place for `async` or `*`, so the text of a marked async function or generator (`async function save(record) { [native code] }`) is not one, and code that reads it by that form refuses it. Code that only looks for `[native code]` still finds it.
- **Code that reads source breaks.** Libraries that read a function's text, to save it or to learn more than its parameters, get nothing useful from a marked function.
- **Debugging.** A stack trace or a console line that shows `[native code]` hides where the function came from.

## Decisions

Decided 2026-12-24; nothing is built yet.

- **The word:** `native` (see History).
- **Parameters in the text:** yes. The text is the function's cleaned header: no comments, standard spacing (`native function clamp(min=0,max=Infinity) { … }` reports `function clamp(min = 0, max = Infinity) { [native code] }`).
- **Inheritance:** no. A function that a marked function makes, returns or binds is not marked.
- **`async` and `*` in the header:** kept, with the header's other words (`get`, `set`): `native async function load(path)` reports `async function load(path) { [native code] }`.

## Open questions

None.

## History

The first draft (2026-12-24) offered two words for the mark, `native` and `protected`, and `native` was chosen. In TypeScript, Java and C#, `protected` limits who may call a member; readers would expect that, and this form gives nothing like it. `native` in Java means "implemented outside the language", closer to "reads as built in". `protected` later became [a proposal of its own](protected.md), with another meaning.

- **2027-01-01:** dropped, in favor of [`protected`](protected.md) functions (the user: "`native` functions → `protected` functions (`function f() { [native code] }`)"). A protected function reports the text this proposal planned, header and `[native code]`, so the two words became one; the decisions above on the text (the parameters, cleaned; `async` and `*` kept; nothing inherited) moved with it.
