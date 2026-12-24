// @module
// The inspector on errors, regular expressions, dates, functions, namespaces, the
// describer registry and a value's own [INSPECT] method.
import { inspect, describers, INSPECT } from '../../../console/inspect.esx.js';

/*
 * withoutStack
 * An error with its stack removed, so every engine describes it the same way.
 */
function withoutStack(error) {
    delete error.stack;

    return error;
}

log(inspect(withoutStack(new Error('boom'))));
log(inspect(withoutStack(new TypeError('bad type'))));
log(inspect(withoutStack(new Error('outer', { cause: withoutStack(new RangeError('inner')) }))));
log(inspect(withoutStack(new TypeError('typed', { cause: 'text cause' }))));
log(inspect({ nested: withoutStack(new Error('nested')) }));

const extra = withoutStack(new Error('with code'));

extra.code = 'E_CODE';
log(inspect(extra));
log(inspect([/a+b/gi, /a very long pattern that goes on and on/]));
log(inspect([new Date(0), new Date(NaN)]));

// A promise's state is readable only through baseline's runtime; elsewhere it is <unknown>.
const rejected = Promise.reject(withoutStack(new Error('no')));

rejected.catch(() => {});
log(inspect([Promise.resolve({ ok: 1 }), new Promise(() => {}), rejected]));
log(inspect({ deep: { deeper: { deepest: Promise.resolve(1) } } }));

/*
 * add
 * Adds two numbers.
 */
function add(a, b) {
    return a + b;
}

add.helper = 1;
log(inspect(add));
log(inspect([add, (x) => x, function() {}]));
log(inspect({ method() {} }));
log(inspect(JSON).replace(/\(.*?\)/g, '(…)'));

class Tagged {
    get [Symbol.toStringTag]() {
        return 'Special';
    }
}

log(inspect(new Tagged()));
log(inspect({ [INSPECT](context) { return 'custom ' + context.inspect([1]); } }));

describers.push({
    test:       (value) => value instanceof Tagged
    , describe: (value, context) => 'described ' + context.depth
});
log(inspect([new Tagged()]));
describers.pop();
