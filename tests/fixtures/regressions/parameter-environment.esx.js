// @eval-only
// A body var that repeats a parameter's name is a binding of its own, which
// starts as a copy of the parameter (§10.2.11 step 28): closures in the
// parameters keep seeing the parameter. Compiled code still shares the binding
// (CONTRACT.md D25); regressions/parameter-scope covers what both engines do.

function repeated(a, read = () => a) { var a; a = 2; return [a, read()].join(); }
function pattern({ a }, read = () => a) { var a = 'body'; return [a, read()].join(); }
function nested(a = 1, read = () => a) { { var a = 3; } return [a, read()].join(); }

log(repeated(1), pattern({ a: 'param' }), nested());
