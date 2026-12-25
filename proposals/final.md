# Proposal: `final` values

**Status:** draft. **Kind:** syntax, one of baseline's own forms.

## Summary

`final` before a value makes the property it is stored in permanent: `this.x = final x` defines `x` as a property that cannot be written, deleted or redefined. It works wherever a value is stored in a property: an assignment to a member, an object literal, a class field. On a declaration it means `const`, which already exists, so there it adds nothing, except for a `var` at the top of a Script, whose global property it locks.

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

PropertyDefinition :
    …
    PropertyName : final [no LineTerminator here] FinalValue

FieldDefinition :
    ClassElementName = final [no LineTerminator here] FinalValue

LexicalBinding, VariableDeclaration :
    BindingIdentifier = final [no LineTerminator here] FinalValue
```

A `FinalValue` is an `AssignmentExpression` that does not begin with a token that can follow an identifier today: not `(`, `[`, `` ` ``, `+`, `-`, `/`, `.` or `?.`. `final` is an ordinary identifier in ESX, in all code, and in JScript (measured 2026-12-24), so `final (x)` is a call of a function named `final`, `final [0]` reads its first element, and `final - 1` subtracts. In each position above, `final` followed by anything else, such as a name, a number, a string, `{`, `new`, `!` or `typeof`, is a `SyntaxError` today (measured: `x = final 0`), so no program that parses changes meaning.

## Meaning

`final value` stores `value` as a property that is non-writable and non-configurable. Its enumerability is the property's own if it has one already, and `true` if it is new.

- **`target.key = final value`:** evaluates `target`, `key` and `value` in the order an assignment does, then defines the property: `Object.defineProperty(target, key, { value, writable: false, configurable: false, enumerable })`. It defines rather than sets, so a setter on the target or its prototypes is not called, as for a class field. A property that is already non-configurable, or a missing one on an object that is not extensible, is a TypeError, as `Object.defineProperty` throws. The expression's value is `value`.
- **`{ key: final value }`:** the property is made that way, in its place among the literal's properties.
- **`field = final value`** in a class body: the field is defined that way, on each instance, or on the class for a `static` field.
- **`let x = final value`, `const x = final value`:** the same as `const x = value`. It is allowed, and adds nothing.
- **`var x = final value`:** the binding cannot be assigned again, as a `const`'s cannot. At the top level of a Script, where `x` is a property of the global object, that property becomes non-writable.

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

p.x = 5;                                   // TypeError in strict code (a class body is); ignored in sloppy code
delete p.x;                                // the same
Object.keys(p);                            // ['x', 'y']: enumerable, as plain properties are

const limits = { users: final 50, rooms: 10 };

settings.version = final '1.2.0';          // locks a property of an object made elsewhere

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

var MAX_RETRIES = 3;

Object.defineProperty(globalThis, 'MAX_RETRIES', { writable: false });
```

A `var` at the top of a Script is already non-configurable, so only `writable` needs to change. A field becomes a static block (or, for an instance field, a line in the constructor), since a field's own definition makes a configurable property, which would fail over the locked one.

## Restrictions

Each is an early `SyntaxError`:

- **A property, or a declaration.** The target of `= final` is a member (`a.b`, `a[b]`, `this.x`) or a declared name. `x = final 1` on a name that is not being declared is refused: there is no property to lock, and making an existing binding constant halfway through its life is what `const` is for.
- **One target.** Not in a destructuring pattern: `const { a } = final o` and `({ a: final b } = o)` are refused.
- **Not with an accessor**, a method or a shorthand property in an object literal (`{ final x }`, `{ get x() {} }` cannot be final).
- **A write the compiler sees** to a `final` binding (`var x = final 1; x = 2`) is refused, as for `const`.

## Known issues

- **A property, not a value.** `this.list = final []` keeps the property from changing, not the array: `this.list.push(1)` works. `Object.freeze` is for the value.
- **Sloppy code fails quietly.** A write to a non-writable property throws only in strict code. In sloppy code it does nothing, which hides the mistake `final` was meant to catch. Class bodies and Modules are always strict.
- **Not enforced under baseline.** JScript has no property attributes, and baseline does not enforce `writable` or `configurable` (`docs/CONTRACT.md` D27), so a `final` property can still be written and deleted when compiled for JScript. The runtime could record the attributes, as it records `Object.freeze`'s level, so that `Object.getOwnPropertyDescriptor` reports them, but writes would still succeed. Only the compile-time checks hold.
- **Operands that start like a continuation.** `this.x = final (a + b)` is a call of `final`, and `final [a, b]` a member read, so such values need another start: `final a + b`, `final Array.of(a, b)`.
- **Java's other `final`s.** In Java, a `final` method cannot be overridden and a `final` class cannot be extended. This proposal covers only the field meaning; readers from Java may expect the others.

## Open questions

- **Static fields.** Should a `static` field's `final` lock the class's property, as proposed, given that baseline copies statics to subclasses when they are defined (`docs/CONTRACT.md` D17), where the copies would be ordinary properties?
- **With `.=` and `~=`.** Should `o.path ~= final "C:\temp\"` and `o.name .= final trim()` be allowed, and in which order do the words go?
- **Recording the attributes under baseline.** Worth it for what `Object.getOwnPropertyDescriptor` would report, when writes still succeed?
