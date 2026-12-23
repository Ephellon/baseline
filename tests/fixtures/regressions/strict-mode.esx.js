"use strict";

// JScript ignores "use strict", so baseline must reproduce its effects itself.
function whoIsThis() {
    return this;
}

log(whoIsThis());

try {
    undeclaredName = 1;
} catch(e) {
    log(e);
}

function args(a) {
    a = 2;

    return arguments[0];
}

log(args(1));
