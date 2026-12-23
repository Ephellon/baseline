// @eval-only
// Parameters with defaults or patterns have an environment of their own, and
// the body's vars a second one inside it (§10.2.11 step 28): a default never
// sees a body var, and a var that repeats a parameter's name starts as a copy.
// Compiled code still shares one environment (CONTRACT.md D25).

var x = 'outer';

function plain(a = x) { var x = 'inner'; return a; }
function closure(read = () => x) { var x = 'inner'; return read(); }
function repeated(a, read = () => a) { var a; a = 2; return [a, read()].join(); }
function copied(a, b = 0) { var a; return a; }
function pattern({ a }, read = () => a) { var a = 'body'; return [a, read()].join(); }
function nested(a = 1, read = () => a) { { var a = 3; } return [a, read()].join(); }
function declared(read = () => typeof helper) { function helper() {} return read() + ',' + typeof helper; }

log(plain(), closure(), repeated(1), copied(5), pattern({ a: 'param' }), nested(), declared());

// A simple parameter list keeps one environment: the var is the parameter.
function simple(a) { var read = () => a; var a = 7; return read(); }

log(simple(1));
