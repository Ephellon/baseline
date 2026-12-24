// `arguments` names the nearest non-arrow function's arguments object unless a
// binding of that name is closer (§10.2.11 step 22). Compiled arrows are ES3
// functions with an arguments object of their own, and the lowering reads the
// native one for parameters after a default, so a binding named `arguments`
// gets another name in the output.

function parameter(arguments) { return typeof (() => arguments)(); }
function declaredVar() { var arguments = 5; return typeof (() => arguments)(); }
function plainInner() { var arguments = 5; return typeof (function() { return arguments; })(); }
function bareVar() { var arguments; return typeof arguments + ':' + arguments.length; }
function mapped(a) { var arguments; arguments[0] = 'changed'; return a; }

log(parameter('p'), declaredVar(), plainInner(), bareVar(1, 2), mapped('m'));

// Parameters after a default or a rest are read from the arguments object.
function defaulted(arguments, b = 2) { return arguments + ':' + b; }
function rested(arguments, ...rest) { return arguments + ':' + rest.join(); }
function fromParameters(a, read = () => arguments.length) { var arguments = 'body'; return read() + ':' + arguments; }

log(defaulted('x', 5), defaulted('y'), rested('r', 1, 2), fromParameters(1, undefined, 3));

// Arrows see the enclosing function's object, or a closer binding.
function nestedArrows() { return (() => (() => arguments[0])())(); }
function arrowTypeof() { return (() => typeof arguments)(); }
function blockLet() { { let arguments = 'block'; return (() => arguments)(); } }
function written() { var arguments = 1; (() => { arguments = 2; })(); return arguments; }
function declaredFunction() { function arguments() {} return typeof arguments; }
const arrowParameter = (arguments) => (() => arguments)();

log(nestedArrows('n'), arrowTypeof(), blockLet(), written(), declaredFunction(), arrowParameter('ap'));
