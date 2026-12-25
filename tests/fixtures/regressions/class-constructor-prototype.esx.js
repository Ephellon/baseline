// Object.getPrototypeOf on a class with a superclass answered Function.prototype,
// so a static private member could not be reached through the superclass of a
// class a mixin made (§15.7.14 step 8, CONTRACT.md D14). isPrototypeOf is
// JScript's own and still walks the native chain, so it is not checked here.
class A { static #count = 1; static countOf(cls) { return cls.#count; } }
class B extends A {}
class C extends B {}
class D extends null {}

log(Object.getPrototypeOf(B) === A, Object.getPrototypeOf(C) === B, Object.getPrototypeOf(A) === Function.prototype, Object.getPrototypeOf(D) === Function.prototype);
log(Reflect.getPrototypeOf(C) === B, Object.getPrototypeOf(new C()) === C.prototype, Object.getPrototypeOf(C.prototype) === B.prototype);

const mixin = (Base) => class Mixed extends Base { static tag = 'mixed'; };
class E extends mixin(A) {}

log(Object.getPrototypeOf(E).name, Object.getPrototypeOf(Object.getPrototypeOf(E)) === A, E.countOf(Object.getPrototypeOf(Object.getPrototypeOf(E))), E.tag);

try {
    E.countOf(E);
} catch(error) {
    log('subclass', error.name);
}
