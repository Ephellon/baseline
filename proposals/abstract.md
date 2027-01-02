# Proposal: `abstract` classes

**Status:** dropped (2027-01-01), in favor of [`protected`](protected.md). These are notes now, kept so the idea and its reasons are not lost. **Kind:** syntax, one of baseline's own forms.

## Summary

Some classes exist only to be extended: an `Animal` that `Snake` and `Dog` build on, which is never made itself. Writing `abstract` before such a class makes `new Animal()` throw a TypeError, while `new Snake()`, for `class Snake extends Animal`, works as usual:

```javascript
abstract class Animal { … }

class Snake extends Animal { … }

new Snake('Sid');    // works
new Animal('Al');    // TypeError: Animal is abstract
```

## Motivation

A base class that only exists to be extended is common, and today it guards itself by hand, in its constructor:

```javascript
class Animal {
    constructor(name) {
        if(new.target === Animal)
            throw new TypeError('Animal is abstract');

        this.name = name;
    }
}
```

(`new.target` is the class `new` was called on: `Animal` for `new Animal()`, and `Snake` for `new Snake()`, even inside `Animal`'s constructor.) The guard is easy to forget, easy to get wrong after a rename (the name is written twice), and says nothing to a reader of the class's first line.

## Examples

```javascript
abstract class Animal {
    constructor(name) {
        this.name = name;
    }

    describe() {
        return `${this.name} says ${this.sound()}`;
    }
}

class Snake extends Animal {
    sound() {
        return 'hiss';
    }
}

new Snake('Sid').describe();    // 'Sid says hiss'
new Animal('Al');               // TypeError: Animal is abstract

abstract class Pet extends Animal {}

new Pet('Rex');                 // TypeError: Pet is abstract
```

## Syntax

```
ClassDeclaration :
    abstract [no LineTerminator here] class BindingIdentifier ClassTail
    …

ClassExpression :
    abstract [no LineTerminator here] class BindingIdentifier? ClassTail
    …
```

`[no LineTerminator here]` means `class` follows on the same line. `export abstract class …` and `export default abstract class …` export one.

`abstract` is an ordinary name in ESX, in all code, and in JScript (measured 2026-12-24). `abstract class X {}` on one line is a `SyntaxError` today, since a name followed by `class` can't be joined into anything valid, so no program that runs today changes meaning. `abstract` on one line and `class X {}` on the next keeps its meaning: the expression `abstract`, then a declaration.

## Meaning

An abstract class is made as it would be without `abstract`, and its constructor refuses to run for the class itself: when `new.target` is the abstract class, it throws a TypeError before running anything else, field initializers included. Called through `super()` from a subclass, `new.target` is the subclass, so it runs as usual.

Everything else is unchanged: static members can be read and called, `instanceof` works, and a subclass may itself be abstract.

## Vanilla equivalent

The guard above, first in the constructor. In plain JavaScript a base class's field initializers run before its constructor's body, so the hand-written guard runs after them, which shows only if an initializer has an effect; baseline would emit the check before them.

```javascript
class Animal {
    constructor(name) {
        if(new.target === Animal)
            throw new TypeError('Animal is abstract');

        this.name = name;
    }

    describe() {
        return `${this.name} says ${this.sound()}`;
    }
}
```

A class with no constructor gets one that passes its arguments on (`constructor(...args) { super(...args); }` for a subclass), with the guard first. Under baseline, `new.target` reaches through `super()` in compiled code as in `baseline.eval` (`new-target-super`), so the guard sees the subclass.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **Classes only.** Not on functions, methods or fields.
- **No line break** between `abstract` and `class`.
- **`new` of the class's own name, where the compiler sees it,** inside or outside the class: `new Animal()` in the same scope as `abstract class Animal` is refused when compiling, not only when it runs.

## Known issues

- **TypeScript means something else.** In TypeScript, `abstract class` is checked by the type checker and then removed: the JavaScript it emits is an ordinary class, which `new` builds without complaint. This proposal checks while the script runs. Code that compiles under TypeScript never builds an abstract class, so it keeps working; code that relied on the removal to build one anyway breaks.
- **No abstract members.** TypeScript also has `abstract speak(): void`, a method a subclass must write. Without types there is nothing to check it against until it is called, so this proposal leaves members out (see the open questions).
- **`Reflect.construct`.** `Reflect.construct(Animal, [], Snake)` has `new.target` Snake, so it builds an Animal-shaped object, as it would with the hand-written guard. That is the spec's rule for `new.target`, not a hole in this one.

## Open questions

The proposal is dropped; these are kept with it.

- **Abstract members.** Should `abstract speak();` declare a method a subclass must define, checked when the subclass is defined (a TypeError if it has none)?
- **The message.** `Animal is abstract`, or one that names the subclass to write?

## History

- **2027-01-01:** dropped, in favor of [`protected`](protected.md) (the user: "`abstract` → `protected`"). A class that must not be made or replaced is a protected class; whether a protected class also refuses `new` of itself, as this guard did, is an open question of that proposal's.
