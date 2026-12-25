// BigInt.prototype.constructor is BigInt (§21.2.3.1), so a BigInt's constructor is too,
// and it stays out of enumeration like the prototype's other members.
log((1n).constructor === BigInt, BigInt.prototype.constructor === BigInt, Object.hasOwn(BigInt.prototype, 'constructor'));
log((10n).constructor.name, Object.getOwnPropertyNames(BigInt.prototype).includes('constructor'), Object.keys(BigInt.prototype).length);

const seen = [];

for(const key in 5n)
    seen.push(key);

log(seen.length, (2n).constructor(7) === 7n);
