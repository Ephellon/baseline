// @eval-only
// What only baseline.eval runs (CONTRACT.md §5): `with` statements, which look
// names up on an object first (§9.1.1.2), and direct eval, which runs in the
// caller's scope (§19.2.1.1).
const point = { x: 1, y: 2, sum() { return this.x + this.y; } };
let y = "outer y";

with(point) {
    log(x, y, sum());
    x = 10;
}

log(point.x, y);

with({}) {
    log(y);
}

function scoped() {
    var local = "local";

    eval("var created = local + ' and created'");

    return created;
}

log(scoped());

function strictEval() {
    "use strict";

    eval("var inner = 1");

    return typeof inner;
}

log(strictEval());

let counter = 0;

eval("counter += 5");
log(counter, eval("counter * 2"), eval(42), (0, eval)("typeof counter"));

try {
    eval("let block = 1; block = undefinedName;");
} catch(error) {
    log("eval error", error.name);
}
