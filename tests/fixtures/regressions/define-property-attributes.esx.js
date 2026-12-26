// Object.defineProperty read an enumerable the descriptor left out as false, so
// redefining an enumerable property hid it, and { enumerable: true } never
// showed a hidden one again; a descriptor with no value and no accessor made no
// property at all. ValidateAndApplyPropertyDescriptor (§10.1.6.3) keeps the
// property's own attribute for a field left out, false only for a new property,
// and a new property from such a descriptor holds undefined.
const enumerable = (object, key) => Object.getOwnPropertyDescriptor(object, key).enumerable;

const kept = { a: 1 };

Object.defineProperty(kept, 'a', { value: 2 });
log('a value redefined keeps enumerable:', enumerable(kept, 'a'), Object.keys(kept).join(), kept.a);

const shown = {};

Object.defineProperty(shown, 'b', { value: 1, configurable: true });
log('new, enumerable left out:', enumerable(shown, 'b'), Object.keys(shown).length);
Object.defineProperty(shown, 'b', { enumerable: true });
log('then made enumerable:', enumerable(shown, 'b'), Object.keys(shown).join(), shown.b);
Object.defineProperty(shown, 'b', { enumerable: false });
log('then hidden again:', enumerable(shown, 'b'), Object.keys(shown).length);

const generic = {};

Object.defineProperty(generic, 'c', {});
log('a generic descriptor makes a property:', 'c' in generic, generic.c, enumerable(generic, 'c'));

// Class members are non-enumerable, and configurable, until defined otherwise.
class Shape {
    get area() { return 1; }
    draw() {}
}

Object.defineProperty(Shape.prototype, 'area', { enumerable: true });
Object.defineProperty(Shape.prototype, 'draw', { enumerable: true });
log('class members made enumerable:', enumerable(Shape.prototype, 'area'), enumerable(Shape.prototype, 'draw'), Object.keys(Shape.prototype).join());

// A property that changes kind keeps its enumerability.
const changing = { d: 1 };

Object.defineProperty(changing, 'd', { get() { return 5; } });
log('data to accessor:', enumerable(changing, 'd'), changing.d, Object.keys(changing).join());
Object.defineProperty(changing, 'd', { value: 6 });
log('accessor to data:', enumerable(changing, 'd'), changing.d, typeof Object.getOwnPropertyDescriptor(changing, 'd').get);

// An accessor redefined with one half keeps the other.
let stored = 0;
const halves = {};

Object.defineProperty(halves, 'e', { get() { return stored; }, enumerable: true, configurable: true });
Object.defineProperty(halves, 'e', { set(value) { stored = value; } });
halves.e = 9;
log('accessor halves:', halves.e, enumerable(halves, 'e'));

// An accessor turned into data without a value holds undefined.
const emptied = {};

Object.defineProperty(emptied, 'f', { get() { return 1; }, enumerable: true, configurable: true });
Object.defineProperty(emptied, 'f', { writable: true });
log('accessor to data without a value:', emptied.f, enumerable(emptied, 'f'));

// defineProperties applies each the same way.
const many = { g: 1, h: 2 };

Object.defineProperties(many, { g: { value: 10 }, h: { enumerable: false }, i: { value: 3, enumerable: true } });
log('defineProperties:', Object.keys(many).join(), many.g, many.h, many.i);
