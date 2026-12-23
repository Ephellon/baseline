// Assigning to a const is a TypeError when the assignment runs, not a compile error.
const c = 1;

function neverCalled() {
    c = 2;
}

try {
    c = 3;
} catch(e) {
    log(e);
}

log(c);
