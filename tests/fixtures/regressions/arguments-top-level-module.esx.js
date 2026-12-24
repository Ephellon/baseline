// @module
// An arrow at a Module's top level means the global `arguments`: a
// ReferenceError while there is none (R-ARROW-4, formerly part of D31). Compiled code
// read the arrow's own arguments object.
const read = () => {
    try {
        return typeof arguments + ' ' + arguments;
    } catch(error) {
        return error instanceof ReferenceError ? 'ReferenceError' : 'other: ' + error;
    }
};

log('no global', read(1, 2));

globalThis.arguments = 'set on the global object';

log('a global property', read(1, 2));

delete globalThis.arguments;

log('deleted', read(3));
