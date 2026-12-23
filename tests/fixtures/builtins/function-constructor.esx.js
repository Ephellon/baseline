// Function (§20.2.1.1): the body is ESX, compiled (or interpreted) when Function
// is called; the function closes over the global scope and is named anonymous.

var globalValue = 'global';

const add = new Function('a', 'b', 'return a + b');
log(add(2, 3), add.name, add.length, typeof add, add instanceof Function, add.constructor === Function);

// ESX syntax in parameters and body.
const modern = Function('first = 10, ...rest', '{ value } = {}', 'const [x, y] = rest; return `${first}:${x}:${y}:${value}`;');
log(modern(undefined, 1, 2), modern(5, 6, 7, { value: 8 }), modern.length);

const arrows = new Function('list', 'return list.map((item) => item ** 2).filter((item) => item > 1);');
log(arrows([1, 2, 3]).join());

const generator = Function('return function* () { yield 1; yield 2; };')();
log([...generator()].join());

// Parameters joined with commas, the body last; no arguments make an empty function.
log(Function('a,b', 'c', 'return a + b + c')(1, 2, 3), Function()(), Function('return arguments.length')(1, 2));

// Global scope only: no access to the caller's locals.
function makeInScope() {
    const globalValue = 'local';

    return new Function('return typeof globalValue === "string" ? globalValue : "missing"');
}

log(makeInScope()());
log(Function('return typeof anonymous')(), Function('return this === globalThis')());

// Strictness comes from the body's own directive.
log(Function('"use strict"; return this')() === undefined, Function('return this')() === globalThis);

// The parts must each be valid alone (step 21).
const errors = [];

for(const parts of [['/*', '*/ ) {'], ['a) { return 1; }, function(b', 'return 2'], ['', '}); (function() {'], ['a', 'return a +'], ['a, a', '"use strict"; return a'], ['', 'return await 1'], ['x = super.y', 'return x']])
    try {
        Function(...parts);
        errors.push('accepted');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// ToString of each argument, in order, before any parsing.
const order = [];
const part = (text) => ({ toString() { order.push(text); return text; } });
log(Function(part('p'), part('q'), part('return p * q'))(6, 7), order.join());

// Called through call / apply, and as a value.
log(Function.call(null, 'n', 'return n + 1')(1), Function.apply(null, ['m', 'return m * 3'])(2));
const F = Function;
log(new F('return 9')(), Function.prototype.constructor === Function, Function.name, Function.length);
