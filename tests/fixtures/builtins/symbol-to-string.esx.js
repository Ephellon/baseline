// Symbol.prototype.toString (§20.4.3.3): SymbolDescriptiveString of the Symbol,
// however the method is reached. Native code converts a Symbol with its
// internal key instead, which is how Symbol-keyed properties work (D1).
const described = Symbol('desc');
const bare = Symbol();
const method = described.toString;

log(described.toString(), bare.toString(), Symbol.iterator.toString(), Symbol.for('shared').toString());
log(method.call(described), Symbol.prototype.toString.call(described), described['toString']());
log(Symbol.prototype.toString.name, Symbol.prototype.toString.length, typeof Symbol.prototype.toString);

// Symbol keys still work, and other values' toString is untouched.
const keyed = { [described]: 1 };

log(keyed[described], Object.getOwnPropertySymbols(keyed).length, String(described), described.description);
log([1, 2].toString(), (12).toString(16), 'abc'.toString(), ({}).toString(), true.toString());

let threw = 'no';

try {
    Symbol.prototype.toString.call({});
} catch(error) {
    threw = error.constructor.name;
}

log(threw);
