// A tagged template's strings and their raw strings are frozen (§13.2.8.4
// steps 13-15); Object.isFrozen said they were not. The level is reported,
// not enforced (CONTRACT.md D27).
const tag = (strings) => strings;
const site = () => tag`a${1}b`;
const strings = site();

log(Object.isFrozen(strings), Object.isFrozen(strings.raw), Object.isSealed(strings), Object.isExtensible(strings.raw), site() === strings);
log(Object.getOwnPropertyDescriptor(strings, 'raw').enumerable, Object.keys(strings).join(), strings.raw.join('|'), Array.isArray(strings.raw));
