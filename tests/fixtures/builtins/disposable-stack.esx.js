// DisposableStack and AsyncDisposableStack (ES2027 draft §27.3, §27.4), SuppressedError and
// AggregateError as constructors, Error.prototype.toString.

const order = [];
const resource = (name) => ({ [Symbol.dispose]() { order.push('dispose ' + name); } });

// use / adopt / defer run in reverse order; move hands the resources over.
{
    const stack = new DisposableStack();
    log(stack.use(resource('a')) !== null, stack.disposed);
    log(stack.adopt(7, (value) => order.push('adopt ' + value)));
    log(stack.defer(() => order.push('defer')), stack.use(null), stack.use(undefined));
    stack.dispose();
    log(order.join(), stack.disposed, stack.dispose());
}

order.length = 0;

{
    const first = new DisposableStack();
    first.use(resource('moved'));
    const second = first.move();
    log(first.disposed, second.disposed, order.length);
    second[Symbol.dispose]();
    log(order.join(), DisposableStack.prototype[Symbol.dispose] === DisposableStack.prototype.dispose);
}

// A disposed stack refuses everything but dispose.
const errors = [];
const done = new DisposableStack();
done.dispose();

for(const action of [() => done.use(resource('x')), () => done.adopt(1, () => {}), () => done.defer(() => {}), () => done.move()])
    try {
        action();
    } catch(error) {
        errors.push(error.constructor.name);
    }

for(const action of [() => new DisposableStack().use(5), () => new DisposableStack().use({}), () => new DisposableStack().defer(1), () => new DisposableStack().adopt(1, null), () => DisposableStack(), () => DisposableStack.prototype.dispose.call({})])
    try {
        action();
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// Errors during disposal: each later one suppresses the earlier.
{
    const stack = new DisposableStack();
    stack.defer(() => { throw new RangeError('first'); });
    stack.defer(() => { throw new TypeError('second'); });
    stack.defer(() => order.push('ran'));

    try {
        stack.dispose();
    } catch(error) {
        log(error instanceof SuppressedError, error.error.constructor.name, error.suppressed.constructor.name, order.includes('ran'));
    }
}

// Through `using`: the block's error is suppressed by the disposal error.
try {
    using stack = new DisposableStack();
    stack.defer(() => { throw new Error('disposal'); });
    throw new SyntaxError('block');
} catch(error) {
    log(error instanceof SuppressedError, error.error.message, error.suppressed.constructor.name);
}

// SuppressedError and AggregateError are constructors, with or without new.
const suppressed = new SuppressedError(1, 2, 'm');
log(suppressed instanceof SuppressedError, suppressed instanceof Error, suppressed.name, suppressed.message, Object.keys(suppressed).length);
log(SuppressedError('e', 's').suppressed, SuppressedError.prototype.name, String(SuppressedError(0, 0, 'shown')));
const aggregate = AggregateError(new Set([1, 2]), 'many', { cause: 'why' });
log(aggregate instanceof AggregateError, aggregate.errors.join(), aggregate.cause, String(aggregate), AggregateError.length, SuppressedError.length);

class Grouped extends AggregateError {
    constructor() {
        super(['x'], 'grouped');
        this.extra = true;
    }
}

const grouped = new Grouped();
log(grouped instanceof Grouped, grouped instanceof AggregateError, grouped.errors.join(), grouped.extra, String(grouped));

// A class that extends a class that extends Error runs both constructors.
class Base extends Error {
    constructor(message) {
        super(message, { cause: 'base' });
        this.level = 'base';
    }
}

class Derived extends Base {
    constructor() {
        super('derived');
        this.depth = 2;
    }
}

const derived = new Derived();
log(derived.level, derived.depth, derived.message, derived.cause, derived instanceof Base, Object.keys(derived).join());

// Error.prototype.toString (§20.5.3.4).
log(String(new TypeError('t')), String(new Error()), String(new RangeError('')), Error.prototype.toString.call({ name: '', message: 'only' }), Error.prototype.toString.call({ message: 'm' }));

// AsyncDisposableStack: disposal starts synchronously and awaits each result.
const asyncOrder = [];
let tick = Promise.resolve();

for(let index = 1; index <= 6; ++index)
    tick = tick.then(() => asyncOrder.push('t' + index));

const asyncStack = new AsyncDisposableStack();
asyncStack.use({ async [Symbol.asyncDispose]() { asyncOrder.push('async'); } });
asyncStack.use({ [Symbol.dispose]() { asyncOrder.push('sync'); return { then() { asyncOrder.push('never'); } }; } });
asyncStack.defer(() => asyncOrder.push('deferred'));
asyncStack.use(null);
asyncStack.disposeAsync().then(() => asyncOrder.push('resolved ' + asyncStack.disposed));
asyncOrder.push('after');

setTimeout(() => {
    log(asyncOrder.join());

    const failing = new AsyncDisposableStack();
    failing.defer(async () => { throw new EvalError('async'); });
    failing.defer(() => { throw new URIError('sync'); });
    failing.disposeAsync().then(null, (error) => log('rejected', error.constructor.name, error.error.constructor.name, error.suppressed.constructor.name));
    AsyncDisposableStack.prototype.disposeAsync.call(5).then(null, (error) => log('receiver', error.constructor.name));
    log(Object.prototype.toString.call(failing), Object.prototype.toString.call(new DisposableStack()));
}, 0);
