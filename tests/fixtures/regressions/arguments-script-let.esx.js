// A sloppy Script's own top-level `let arguments` is in its temporal dead zone
// until it is declared, for its arrows too, then one binding for all (R-GLOBAL-2).
const read = () => {
    try {
        return arguments;
    } catch(error) {
        return error instanceof ReferenceError ? 'ReferenceError' : 'other: ' + error;
    }
};

log('before', read(1));

let arguments = 'declared';

log('after', read(2), arguments);

arguments = 'written';

log('written', read(3), (() => typeof arguments)(4));
