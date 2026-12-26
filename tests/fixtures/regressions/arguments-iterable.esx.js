// A sloppy function's arguments object is iterable in compiled code too: spread,
// for-of, destructuring and the built-ins that iterate take its values in order,
// and it stays linked to the parameters (D41).
function spread() { return [...arguments].join(); }
function loop() {
    const out = [];

    for(const value of arguments)
        out.push(value);

    return out.join();
}
function pattern() {
    const [first, ...rest] = arguments;

    return first + ':' + rest.join();
}
function builtins() { return [Array.from(arguments).join(), new Set(arguments).size, Math.max(...arguments)].join(' '); }
function linked(a) {
    arguments[0] = 'changed';

    return a + ':' + [...arguments].join();
}
function inner() { return ((...args) => [...arguments, ...args].join())(9); }

function shortened() {
    arguments.length = 1;

    return [...arguments].join();
}
function guarded() {
    Object.defineProperty(arguments, 1, { get() { return 'from a getter'; } });

    return [...arguments].join('|');
}
function sparse() {
    delete arguments[0];

    return [...arguments].map(String).join();
}

log(spread(1, 2, 3), loop('a', 'b'), pattern(1, 2, 3), builtins(3, 1, 3), linked('a', 'b'), inner(7, 8));
log(spread(), loop(), pattern());
log(shortened('a', 'b'), guarded('a', 'b', 'c'), sparse('a', 'b'));
