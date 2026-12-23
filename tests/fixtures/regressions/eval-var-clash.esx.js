// @eval-only
// A sloppy direct eval may not hoist a var over a like-named lexical binding
// between it and its var environment (§19.2.1.3 step 3). A catch parameter
// (§B.3.4) and a with object do not count, and an Annex B function is simply
// left in its block (§B.3.2.3).

function attempt(code) {
    try {
        return code();
    } catch(error) {
        return error.constructor.name;
    }
}

log(attempt(() => { let x = 1; { eval('var x = 2'); } return x; }));
log(attempt(() => { { let y = 1; eval('var y = 2'); } return 'ran'; }));
log(attempt(() => { const z = 1; eval('function z() {}'); return 'ran'; }));

function topLevelLet() {
    let w = 1;

    eval('var w = 2');

    return w;
}

log(attempt(topLevelLet));

// No clash: a parameter, a var, a name outside the function, strict eval.
log(attempt(() => { var v = 1; eval('var v = 2'); return v; }));
log(attempt((p) => { eval('var p = 3'); return p; }));
let outside = 'outer';
log(attempt(() => { eval('var outside = "inner"'); return outside; }), outside);
log(attempt(() => { let s = 1; { eval('"use strict"; var s = 2'); } return s; }));

// A catch parameter is exempt.
log(attempt(() => { try { throw 1; } catch(caught) { eval('var caught = 5'); return caught; } }));

// A with object is not a lexical environment.
log(attempt(() => { const target = { t: 1 }; with(target) { eval('var t = 2'); } return target.t; }));

// Annex B: a block function whose name a lexical binding holds stays in its block.
log(attempt(() => {
    let f = 'lexical';

    {
        eval('{ function f() { return "block"; } }');
    }

    return typeof f === 'string' ? f : 'replaced';
}));

// The error is raised before the eval runs any of its code.
let sideEffect = 0;
log(attempt(() => { let q; { eval('sideEffect = 1; var q;'); } }), sideEffect);

// At the top level of a Script, a global lexical binding blocks a global var.
let globalLexical = 1;
log(attempt(() => (0, eval)('var globalLexical = 2')), globalLexical);
log(attempt(() => eval('var globalLexical = 3')), globalLexical);
