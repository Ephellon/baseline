// Parameters with defaults or patterns never see the body's declarations
// (§10.2.11 step 28): a name they use resolves outward, even when the body
// declares it, and compiled code renames the body's binding (D25).

var x = 'outer';

function plain(a = x) { var x = 'inner'; return a + ',' + x; }
function closure(read = () => x) { var x = 'inner'; return read() + ',' + x; }
function copied(a, b = 0) { var a; return a; }
function declared(read = () => typeof helper) { function helper() {} return read() + ',' + typeof helper; }
function pattern({ value = x }) { var x = 'inner'; const inner = () => x; return value + ',' + inner(); }
function untouched(a = 1) { var y = 'body'; return a + ',' + y; }

log(plain(), closure(), copied(5), declared(), pattern({}), untouched());

// A simple parameter list keeps one environment: the var is the parameter.
function simple(a) { var read = () => a; var a = 7; return read(); }

log(simple(1));
