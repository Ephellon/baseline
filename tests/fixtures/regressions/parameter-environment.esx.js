// A body var that repeats a parameter's name is a binding of its own, which
// starts as a copy of the parameter (§10.2.11 step 28): closures in the
// parameters keep seeing the parameter. A body function of that name starts
// as the function. regressions/parameter-scope covers names the parameters
// take from outside.

function repeated(a, read = () => a) { var a; a = 2; return [a, read()].join(); }
function pattern({ a }, read = () => a) { var a = 'body'; return [a, read()].join(); }
function nested(a = 1, read = () => a) { { var a = 3; } return [a, read()].join(); }

log(repeated(1), pattern({ a: 'param' }), nested());

// The parameters' closures write the parameter, not the body's copy.
function written(a, set = value => { a = value; }, read = () => a) { var a; set(3); return [a, read()].join(); }
function looped(key, read = () => key) { for(var key in { x: 1 }); return [key, read()].join(); }
function declared(a = 1, read = () => typeof a) { function a() {} return [typeof a, read()].join(); }
function both(a = 'p', read = () => a) { var a; function a() {} return [typeof a, read()].join(); }

log(written(1), looped('param'), declared(), both());

// Arrows, methods and generators split the same way.
const arrow = (a, read = () => a) => { var a = 'arrow'; return [a, read()].join(); };
const holder = { method(a, read = () => a) { var a = 'method'; return [a, read()].join(); } };

function* generator(a, read = () => a) {
    var a = 'yielded';

    yield a;
    yield read();
}

log(arrow('p'), holder.method('p'), [...generator('p')].join());

// A body function wins over the parameter's value, which compiled code binds
// after JScript hoists the declaration.
function defaulted(a = 1) { function a() {} return typeof a; }
function destructured({ a }) { function a() {} return typeof a; }
function leading(a, b = 2) { function a() {} return typeof a; }

log(defaulted(), destructured({ a: 1 }), leading(1));

// A parameter nothing in the parameters refers to stays one binding with the var.
function copied(a, b = 0) { var a; return a; }

log(copied(5));
