// Object.getPrototypeOf answered from the inherited constructor, so an object
// made by Object.create or a __proto__ literal reported Object.prototype unless
// its prototype was its constructor's, and a null prototype reported {}.
// Compiled super in such a literal's methods then read Object.prototype
// (§10.1.1, §13.2.5.5, CONTRACT.md D14).
const base = { describe() { return 'base ' + this.id; } };
function Plain() {}

log(Object.getPrototypeOf(Object.create(base)) === base, Object.getPrototypeOf(Object.create(Plain.prototype)) === Plain.prototype);
log(Object.getPrototypeOf(Object.create(null)), Object.getPrototypeOf({ __proto__: null }), Object.getPrototypeOf({ __proto__: base }) === base, Object.getPrototypeOf({ '__proto__': base }) === base);

const chain = Object.create(Object.create(base));

log(Object.getPrototypeOf(Object.getPrototypeOf(chain)) === base, base.isPrototypeOf(chain), Reflect.getPrototypeOf(chain) !== base);

const special = {
    __proto__: base,
    id: 7,
    describe() {
        return 'special, then ' + super.describe();
    },
};

log(special.describe(), Object.keys(special).join(), Object.keys(Object.create(base)).length, JSON.stringify(Object.create(base, { shown: { value: 1, enumerable: true } })));
