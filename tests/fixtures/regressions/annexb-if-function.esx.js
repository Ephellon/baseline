// `if (x) function f() {}` in sloppy code (§B.3.3) is the sole statement of a
// block; the analyzer declared f nowhere, so compiling it crashed and
// baseline.eval threw a ReferenceError.
log(typeof chosen, typeof skipped);

if (true) function chosen() { return 'chosen'; }
else function skipped() { return 'skipped'; }

log(chosen(), typeof skipped);

function inside(flag) {
    if (flag) function local() { return 'local'; }

    return typeof local === 'function' ? local() : typeof local;
}

log(inside(true), inside(false));

if (false) ; else function late() { return 'late'; }

log(late());
