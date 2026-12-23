// Reference for 38-throw-expressions: each throw expression written as a call
// of raise(), a function that throws its argument.

function raise(value) {
    throw value;
}

function attempt(run) {
    try {
        return 'returned ' + run();
    } catch(error) {
        return 'threw ' + (error instanceof Error ? error.message : error);
    }
}

function required(name = raise(new TypeError('name is required'))) {
    return name;
}

log(attempt(() => required('given')), attempt(() => required()));

const fail = () => raise(new RangeError('arrow body'));
log(attempt(fail));

let value = null;
log(attempt(() => value ?? raise('nullish')), attempt(() => 0 || raise('falsy')), attempt(() => 1 && 'kept'));
log(attempt(() => true ? 'yes' : raise('no')), attempt(() => false ? 'yes' : raise('no')));

// The operand is a UnaryExpression; parentheses take anything.
log(attempt(() => (raise((1, 2)))), attempt(() => (raise(typeof value))), attempt(() => [1, (raise('in array'))]));

// Evaluation order: what is left of it runs first, what is right never runs.
const order = [];
log(attempt(() => [order.push('a'), (raise('stop')), order.push('c')]), order.join());

// It throws through generators and async functions like a statement.
function* steps() {
    yield 1;
    yield raise('from generator');
}

const iterator = steps();
log(iterator.next().value, attempt(() => iterator.next()), iterator.next().done);

async function later(flag) {
    await null;

    return flag || raise('async');
}

later(0).then(null, (reason) => log('rejected', reason));
later('ok').then((result) => log('resolved', result));

// A statement that starts with `throw` is a throw statement.
log(attempt(() => { throw 'statement', 'second'; }));
