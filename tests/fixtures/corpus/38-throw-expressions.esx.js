// throw expressions (TC39 stage 2): `throw` is a UnaryExpression; what may
// follow its operand is restricted, so wider operands are parenthesized.

function attempt(run) {
    try {
        return 'returned ' + run();
    } catch(error) {
        return 'threw ' + (error instanceof Error ? error.message : error);
    }
}

function required(name = throw new TypeError('name is required')) {
    return name;
}

log(attempt(() => required('given')), attempt(() => required()));

const fail = () => throw new RangeError('arrow body');
log(attempt(fail));

let value = null;
log(attempt(() => value ?? throw 'nullish'), attempt(() => 0 || throw 'falsy'), attempt(() => 1 && 'kept'));
log(attempt(() => true ? 'yes' : throw 'no'), attempt(() => false ? 'yes' : throw 'no'));

// The operand is a UnaryExpression; parentheses take anything.
log(attempt(() => (throw (1, 2))), attempt(() => (throw typeof value)), attempt(() => [1, (throw 'in array')]));

// Evaluation order: what is left of it runs first, what is right never runs.
const order = [];
log(attempt(() => [order.push('a'), (throw 'stop'), order.push('c')]), order.join());

// It throws through generators and async functions like a statement.
function* steps() {
    yield 1;
    yield throw 'from generator';
}

const iterator = steps();
log(iterator.next().value, attempt(() => iterator.next()), iterator.next().done);

async function later(flag) {
    await null;

    return flag || throw 'async';
}

later(0).then(null, (reason) => log('rejected', reason));
later('ok').then((result) => log('resolved', result));

// A statement that starts with `throw` is a throw statement.
log(attempt(() => { throw 'statement', 'second'; }));
