# Proposal: `protected`

**Status:** deferred: written down and set aside. **Kind:** syntax, one of baseline's own forms.

## Summary

`protected` keeps a class, a function or a method from being replaced or passed around: its name can never be assigned something else, and the value cannot be copied anywhere else.

```javascript
protected function log(...messages) { … }

log('started');      // fine
log = () => {};      // SyntaxError: log is protected
const write = log;   // SyntaxError: log cannot be copied
```

It goes before every other word that describes the declaration: `protected async function* log(...messages) { … }`. Turned into text, a protected function reads as a built-in one does: `String(log)` is `"async function* log(...messages) { [native code] }"`.

## Motivation

- **Swapped functions.** A function that other code relies on, such as a logger, a check, or a polyfill's starting point, is a plain variable, and any later line can assign over it (`log = () => {}`), on purpose or by a typo.
- **Detached methods.** `const speak = animal.speak; speak()` loses `this`, one of the commonest mistakes in JavaScript. Refusing the copy refuses the mistake.
- **Replaced classes.** A class declaration's name can be assigned, so `class Animal {}` followed by `Animal = Other` is valid, and every later `new Animal()` builds something else.

## Examples

```javascript
protected async function* log(...messages) {
    …
}

log = () => {};                 // SyntaxError: log is protected
const write = log;              // SyntaxError: log is protected, and cannot be copied
log('started');                 // fine
String(log);                    // "async function* log(...messages) { [native code] }"

protected class Animal {
    protected speak() { return '…'; }
}

class Snake extends Animal {}   // fine: extending is a use

const snake = new Snake();

snake.speak();                  // fine
const speak = snake.speak;      // SyntaxError: speak is protected, and cannot be detached
Animal = class {};              // SyntaxError: Animal is protected
```

## Syntax

```
FunctionDeclaration :
    protected [no LineTerminator here] … function BindingIdentifier ( FormalParameters ) { FunctionBody }

ClassDeclaration :
    protected [no LineTerminator here] … class BindingIdentifier ClassTail

MethodDefinition :
    protected [no LineTerminator here] …   (any method, getter or setter, in a class body or an object literal)
```

Here `…` stands for the other words the declaration may have, in their usual order, and `[no LineTerminator here]` means they follow on the same line. `protected` comes before all of them.

`protected` is a reserved word in strict code (ES2025 §12.7.2), so there it cannot be read any other way. In sloppy code (code without `"use strict"`), and in JScript in all code (measured 2026-12-24), it is an ordinary name, and it is a keyword only in these positions, with no line break after it, as `async` is: `protected function f() {}` on one line is a `SyntaxError` today. In a class body, `protected` on a line of its own stays a field named `protected`.

## Meaning

- **No assignment to the name.** A protected function's or class's name is constant, as a `const` is: assigning to it is an early `SyntaxError` where the compiler sees it, and a TypeError while the script runs. It is still hoisted, made available from the top of its scope, as the declaration it is.
- **No writes to a protected method.** The method's property cannot be written or deleted, so `this.log = other`, `Logger.prototype.log = other` and `delete` fail: early `SyntaxError`s where the compiler sees them (a write through `this` in the class, or through the class's name), TypeErrors in strict code while it runs.
- **No copies.** The value is used only where it is used up: called (`log(…)`, `this.log(…)`); for a class, also built with `new`, extended, tested with `instanceof`, and read for its static members. Storing it anywhere else is an early `SyntaxError`: assigning it to a variable or a property, passing it as an argument, returning or yielding it, spreading it, or putting it in an array or object literal. A method is copied by reading it without calling it: `const speak = animal.speak` is refused, `animal.speak()` is not.

## Vanilla equivalent

The half that works while the script runs is a constant name and a locked property; the copies are refused only when compiling, so they have no equivalent:

```javascript
// A protected class: a constant binding.
const Animal = class Animal {
    speak() { return '…'; }
};

// A protected method: a property that cannot be written or deleted.
Object.defineProperty(Animal.prototype, 'speak', { writable: false, configurable: false });

// A protected function. A const would lose the declaration's hoisting, so
// baseline would keep the declaration and refuse the writes it sees; at the top
// of a Script, where the function is a property of the global object, the
// property is locked too.
function log(...messages) {
    …
}

Object.defineProperty(globalThis, 'log', { writable: false, configurable: false });
```

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **`protected` comes first**, before `async`, `static`, `get` and `set`.
- **Declarations and methods only.** Not on arrow functions, function expressions or class expressions, whose values are copies from the start: they are stored wherever they are written.
- **No line break** after `protected`.

## Known issues

- **The word.** In TypeScript, Java and C#, `protected` means that only the class and its subclasses may use a member. This proposal means something else, constant and uncopyable, and readers from those languages will expect the other.
- **Copies are everywhere.** A callback is a copy (`items.forEach(log)`), and so is an event handler (`button.onclick = handler`), a method passed to `.then`, and a class handed to a factory. Refusing every one makes a protected function awkward to use; allowing some makes the promise weaker (see the open questions).
- **Unseen code.** The compiler sees one file. Another script, `eval`, a computed name (`globalThis['log'] = …`) and an importing module that was compiled alone are out of its reach.
- **Not enforced while running under baseline.** Locked properties are not enforced (`docs/CONTRACT.md` D27), so the locks in the vanilla above do nothing under JScript, and only the checks made when compiling hold.

## From `native` and `abstract`

Two proposals were dropped in favor of this one (2027-01-01):

- **[`native`](native.md) functions.** A protected function, method, getter or setter reports the text `native` planned when it is turned into text (`String(f)`, `"" + f`, `f.toString()`, the console's inspector): `function`, with `async` before it and `*` after it where the header has them, and `get` or `set` after it; the name; the parameters as written, without comments, with standard spacing; and `{ [native code] }`. So `protected function clamp(min=0,max=Infinity) { … }` reports `function clamp(min = 0, max = Infinity) { [native code] }`. A function that a protected function makes, returns or binds is not protected. The header shows, so a default that holds something private is printed; and §20.2.3.5 gives a function written in JavaScript its source text, so this is a deviation on purpose, which `docs/CONTRACT.md` would list.
- **[`abstract`](abstract.md) classes.** A class that other classes build on, and that must not be replaced, is a protected class.

## Open questions

The proposal is deferred; these are for when it is picked up.

- **`new` of a protected class.** Does a protected class also refuse `new` of itself, as the dropped [`abstract`](abstract.md) guard did (`new.target` the class itself is a TypeError), or only its replacement?
- **Classes' text.** Does a protected class report `class Animal { [native code] }`, as its methods report theirs?
- **Callbacks.** Is passing a protected function as an argument a copy? Refusing it keeps the promise and costs most uses; allowing it opens every function that receives one.
- **`call`, `apply` and `bind`.** `log.call(other, …)` reads the function without calling it directly. Is that a use or a copy? `bind` makes a new function, which is a copy in all but name.
- **Modules.** Should an imported protected name stay protected in the importing module? That needs the exporting module's declarations when compiling the importer.
- **Static members.** Does `protected` on a class also lock its static methods, or only its name?

## History

- **2027-01-01:** [`native`](native.md) and [`abstract`](abstract.md) were dropped in favor of this proposal: a protected function reads `[native code]` as `native` would have, and a protected class stands where an abstract one would have. The examples lost their `native` and `abstract`.
