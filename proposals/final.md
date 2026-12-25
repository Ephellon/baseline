# Proposal: `final` values

**Status:** planning (phase 0). **Kind:** syntax, one of baseline's own forms, with a flag of its own, `"ban stowaways"`.

## Summary

`final` before a value makes the place it is stored in permanent: `this.x = final x` defines `x` as a property that cannot be written, deleted or redefined. It works wherever a value is stored: an assignment to a member or to a name, an object literal, a class field, a declaration. It goes after `=`, `~=` or `.=`: `settings.folder ~= final 'C:\temp\'`, `greeting .= final toUpperCase()`. Since baseline cannot make JScript refuse a write, the `"ban stowaways"` flag, on by default, reports any write that lands on a `final` property.

## Motivation

`const` fixes a binding, but nothing in the language's syntax fixes a property. A script that wants `point.x` to stay put writes the descriptor out by hand:

```javascript
Object.defineProperty(this, 'x', { value: x, writable: false, configurable: false, enumerable: true });
```

which is long, easy to get wrong (leaving out `enumerable` makes the property hidden), and rare for that reason. Java's `final` fields, which a constructor sets once, are the common case: `this.x = final x`.

## Syntax

```
AssignmentExpression :
    …
    LeftHandSideExpression = final [no LineTerminator here] FinalValue
    LeftHandSideExpression ~= final [no LineTerminator here] RawStringLiteral
    LeftHandSideExpression .= final [no LineTerminator here] DotAssignTail

PropertyDefinition :
    …
    PropertyName : final [no LineTerminator here] FinalValue
    PropertyName ~: final [no LineTerminator here] RawStringLiteral

FieldDefinition :
    ClassElementName = final [no LineTerminator here] FinalValue
    ClassElementName ~= final [no LineTerminator here] RawStringLiteral

LexicalBinding, VariableDeclaration :
    BindingIdentifier = final [no LineTerminator here] FinalValue
    BindingIdentifier ~= final [no LineTerminator here] RawStringLiteral
```

`DotAssignTail` and `RawStringLiteral` are `.=`'s and `~=`'s (`docs/GRAMMAR.md` §6.3–6.4). The `~=` forms in a field and a declaration are the raw initializers of [`~:` raw strings](raw-property.md); `~:` is the same proposal's form for object literals. `final` comes right after the operator, and the raw literal after `final`.

A `FinalValue` is an `AssignmentExpression` that does not begin with a token that can follow an identifier today: not `(`, `[`, `` ` ``, `+`, `-`, `/`, `.` or `?.`. `final` is an ordinary identifier in ESX, in all code, and in JScript (measured 2026-12-24), so `final (x)` is a call of a function named `final`, `final [0]` reads its first element, and `final - 1` subtracts. In each position above, `final` followed by anything else, such as a name, a number, a string, `{`, `new`, `!` or `typeof`, is a `SyntaxError` today (measured: `x = final 0`), so no program that parses changes meaning.

## Meaning

`final value` stores `value` for good. For a property, that is a property that is non-writable and non-configurable, whose enumerability is its own if it has one already, and `true` if it is new. For a name, it is a binding that is never assigned again.

- **`target.key = final value`:** evaluates `target`, `key` and `value` in the order an assignment does, then defines the property: `Object.defineProperty(target, key, { value, writable: false, configurable: false, enumerable })`. It defines rather than sets, so a setter on the target or its prototypes is not called, as for a class field. A property that is already non-configurable, or a missing one on an object that is not extensible, is a TypeError, as `Object.defineProperty` throws. The expression's value is `value`.
- **`{ key: final value }`:** the property is made that way, in its place among the literal's properties.
- **`field = final value`** in a class body: the field is defined that way, on each instance, or on the class for a `static` field. baseline copies a class's statics to a subclass when the subclass is defined (`docs/CONTRACT.md` D17); a copy of a `final` static is final too.
- **`name = final value`**, for a `let` or `var` name: this assignment is the binding's last. A later write the compiler sees in the same block, with no loop around them, is an early `SyntaxError`. Any other write that runs after it, on a loop's next turn or in a closure called later, is a TypeError. At the top level of a Script, a `var`'s property of the global object is locked as well.
- **`let x = final value`, `const x = final value`:** the same as `const x = value`. It is allowed, and adds nothing.
- **`var x = final value`:** as a `var` assigned with `final` straight away: never assigned again.
- **With `.=` and `~=`:** `target .= final tail` is `target = final target.tail`, and `target ~= final "…"` is `target = final "…"` with the literal read raw. Each evaluates `target` once.

## Examples

```javascript
class Point {
    constructor(x, y) {
        this.x = final x;
        this.y = final y;
    }

    static ORIGIN = final new Point(0, 0);
}

const p = new Point(1, 2);

p.x = 5;                                   // TypeError
delete p.x;                                // TypeError
Object.keys(p);                            // ['x', 'y']: enumerable, as plain properties are

const limits = { users: final 50, rooms: 10 };

settings.version = final '1.2.0';          // locks a property of an object made elsewhere
settings.folder ~= final 'C:\temp\';       // a raw string, in a locked property

let greeting = "hello, world";

greeting .= final toUpperCase().replace(/\W+/g, '');   // "HELLOWORLD", and the last assignment to greeting
greeting = 'again';                        // SyntaxError: greeting is final

const users ~= final "C:\Users\";          // a raw string; final adds nothing to a const

var MAX_RETRIES = final 3;                 // in a Script: a locked property of the global object
```

## Vanilla equivalent

A helper does the member form; the literal and field forms define their properties in place:

```javascript
function defineFinal(object, key, value) {
    const own = Object.getOwnPropertyDescriptor(object, key);

    Object.defineProperty(object, key, { value, writable: false, configurable: false, enumerable: own ? own.enumerable : true });

    return value;
}

class Point {
    constructor(x, y) {
        defineFinal(this, 'x', x);
        defineFinal(this, 'y', y);
    }

    static {
        defineFinal(Point, 'ORIGIN', new Point(0, 0));
    }
}

const limits = { users: 50, rooms: 10 };

defineFinal(limits, 'users', 50);          // redefined in place, so the key order stays

defineFinal(settings, 'version', '1.2.0');
defineFinal(settings, 'folder', 'C:\\temp\\');

let greeting = "hello, world";

greeting = greeting.toUpperCase().replace(/\W+/g, '');
// No plain JavaScript stops a later `greeting = …`.

const users = "C:\\Users\\";

var MAX_RETRIES = 3;

Object.defineProperty(globalThis, 'MAX_RETRIES', { writable: false });
```

A `var` at the top of a Script is already non-configurable, so only `writable` needs to change. A field becomes a static block (or, for an instance field, a line in the constructor), since a field's own definition makes a configurable property, which would fail over the locked one.

For a name made final by an assignment, baseline would keep a hidden flag beside the binding: the `final` assignment sets it, and each other write to the name tests it first and throws if it is set.

## The `"ban stowaways"` flag

A stowaway is a write that rides past a `final` property unseen. In an engine that enforces property attributes, the property refuses it. JScript does not, and baseline does not enforce them either (`docs/CONTRACT.md` D27), so without help `p.x = 5` would simply change `p.x`. The flag is that help:

- **It is on by default**, in every file, as a flag of this proposal. `"use stowaways"` turns it off, for code where speed matters more: `final` properties then take writes silently, as D27 says of every property.
- **Under it, a stowaway is reported:** the runtime marks each property it makes final, and a member write, `delete` or `Object.defineProperty` that lands on a marked property throws a TypeError, in strict and sloppy code alike.
- **Only writes that can reach a final property are checked:** in a file that uses `final`, a write or `delete` whose name is one the file makes final (`x`, `ORIGIN`, `version`), and a computed one (`o[key] = v`). Every other write stays native and costs nothing, and a file with no `final` pays nothing at all.
- **Native code is not checked.** JScript's own built-ins, a COM object and another script write natively, past the marks.

## Restrictions

Each is an early `SyntaxError`:

- **A property or a binding that can take it.** The target is a member (`a.b`, `a[b]`, `this.x`), or a `let` or `var` name. A `const` is refused, as for any assignment, except in its own declaration.
- **One target.** Not in a destructuring pattern: `const { a } = final o` and `({ a: final b } = o)` are refused.
- **Not with an accessor**, a method or a shorthand property in an object literal (`{ final x }`, `{ get x() {} }` cannot be final).
- **`final` right after the operator.** `= final`, `~= final`, `.= final` and `: final`, nowhere else.
- **A write the compiler sees** to a final name after its `final` assignment is refused, as described above.

## Known issues

- **A property, not a value.** `this.list = final []` keeps the property from changing, not the array: `this.list.push(1)` works. `Object.freeze` is for the value.
- **Sloppy code, two ways.** The spec ignores a write to a non-writable property in sloppy code, silently, which hides the mistake `final` was meant to catch. Under `"ban stowaways"`, baseline throws there too: stricter than the spec, on purpose. Engines that enforce attributes still ignore it.
- **The flag's cost.** In a file that uses `final`, every computed write (`array[i] = v`) and every write to a final name gains a check, in hot loops too. `"use stowaways"` removes them, and the protection with them.
- **Final names.** A name made final by an assignment, not its declaration, costs a hidden flag and a test on each of its other writes, since only straight-line code can be checked when compiling.
- **Operands that start like a continuation.** `this.x = final (a + b)` is a call of `final`, and `final [a, b]` a member read, so such values need another start: `final a + b`, `final Array.of(a, b)`.
- **Java's other `final`s.** In Java, a `final` method cannot be overridden and a `final` class cannot be extended. This proposal covers only the field and variable meaning; readers from Java may expect the others.

## Decisions

Decided 2026-12-24; implementation is deferred.

- **Static fields:** a `final` static locks the class's property, and baseline's copy of it in a subclass is final too.
- **With `.=` and `~=`:** allowed, with `final` after the operator: `const f ~= final "C:\Users\"`, `f .= final toUpperCase().replace(/\W+/g, '')`. So `final` also takes a `let` or `var` name as its target.
- **Recording the attributes for `Object.getOwnPropertyDescriptor`:** not worth it. Instead, the `"ban stowaways"` flag, on by default, reports writes to `final` properties.

## Open questions

None.
