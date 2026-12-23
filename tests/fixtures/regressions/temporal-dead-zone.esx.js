// Reading a let binding before its declaration runs is a ReferenceError,
// even when an outer variable has the same name.
var t = 'outer';

try {
    log(t);
    let t = 'inner';
} catch(e) {
    log(e);
}

function early() {
    return later;
}

try {
    early();
} catch(e) {
    log(e);
}

let later = 'ready';

log(early());
