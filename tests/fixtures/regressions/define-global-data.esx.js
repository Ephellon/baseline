// Object.defineProperty threw for every descriptor on the WSH global object, a
// host object, where CONTRACT.md D3 refuses only accessors: there a data
// property is an assignment. It also let a Symbol or a BigInt through, which
// are runtime objects natively (D6), where the spec refuses any non-object.
var declared = 3;

const returned = Object.defineProperty(globalThis, 'fresh', { value: 1, writable: true, enumerable: true, configurable: true });

Object.defineProperties(globalThis, { second: { value: 2, writable: true, enumerable: true, configurable: true } });
Object.defineProperty(globalThis, 'declared', { value: 7 });

log(fresh, second, declared, typeof globalThis.fresh, returned === globalThis);

for(const target of [1, 'text', true, null, undefined, Symbol('s'), 1n])
    try {
        Object.defineProperty(target, 'x', { value: 1 });
        log(typeof target, 'no error');
    } catch(error) {
        log(typeof target, error.name);
    }
