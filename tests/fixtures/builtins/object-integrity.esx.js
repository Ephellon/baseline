// Object.freeze / seal / preventExtensions and their tests report the level
// asked for (enforcing it is CONTRACT.md D27). Objects with a property keep the
// levels apart; an empty object would be frozen as soon as it is not extensible.

const report = (object) => [Object.isExtensible(object), Object.isSealed(object), Object.isFrozen(object)].join();

const plain = { a: 1 };
log(report(plain));
log(report(Object.preventExtensions({ a: 1 })), report(Object.seal({ a: 1 })), report(Object.freeze({ a: 1 })));

// A stronger level is never lowered by a weaker call.
const frozen = Object.freeze({ a: 1 });
Object.preventExtensions(frozen);
log(report(frozen));

// An object made from a frozen prototype is not frozen itself.
log(report(Object.create(frozen)));

// Primitives are frozen, sealed and not extensible.
log(report(1), report('text'), Object.freeze(5), Object.isFrozen(undefined));

// Functions take levels too. (V8 calls a sealed function frozen although its
// prototype stays writable, so only preventExtensions is compared here.)
function f() {}
Object.preventExtensions(f);
log(Object.isExtensible(f), Object.isExtensible(function() {}));
