// A sloppy Script's own top-level function named `arguments` is the global
// object's property from the start, which its arrows call (R-GLOBAL-2).
const early = typeof arguments;

function arguments(value) {
    return 'declared ' + value;
}

const call = () => arguments('by an arrow');

log(early, call(), arguments('at the top'), arguments.name, globalThis.arguments === arguments);
