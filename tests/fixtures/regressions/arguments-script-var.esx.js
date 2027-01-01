// A sloppy Script's own top-level `arguments` is one binding, which its top-level
// code and its arrows read and write alike, a property of the global object
// (R-GLOBAL-2, formerly D31). Compiled arrows read their own arguments object.
var arguments = 5;

const read  = () => arguments
    , write = (value) => { arguments = value; }
    , bump  = () => arguments++;

log('declared', arguments, read(1), typeof arguments, (() => typeof arguments)(2), 'arguments' in globalThis);

write('written by an arrow');

log('written', arguments, read(3), globalThis.arguments);

arguments = 10;
bump(4);
arguments += 2;

log('updated', arguments, read(5), delete arguments, typeof arguments);

[arguments] = [20];

log('destructured', read(6));

for(arguments in { key: 1 })
    log('for-in', read(7));

function plain() {
    return [arguments.length, (() => arguments[0])()].join(' ');
}

log('inside a function', plain('own', 'two'));
