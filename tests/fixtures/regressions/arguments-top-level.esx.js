// An arrow at a Script's top level means the global `arguments` (R-ARROW-4,
// formerly part of D31): a ReferenceError while there is none. Compiled code
// read and wrote the arrow's own arguments object.
const read = () => {
    try {
        return typeof arguments + ' ' + arguments;
    } catch(error) {
        return error instanceof ReferenceError ? 'ReferenceError' : 'other: ' + error;
    }
};
const write = (value) => {
    arguments = value;
};

log('no global', read(1, 2));
log('typeof alone', (() => typeof arguments)(1));

write('written by an arrow');

log('written', globalThis.arguments, read(3));

const nested = () => () => arguments;

log('nested arrows', nested(4)(5));

function plain() {
    return [arguments.length, (() => arguments[0])()].join(' ');
}

log('inside a function', plain('own'));
