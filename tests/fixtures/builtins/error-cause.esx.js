// Error and the NativeErrors (§20.5.1.1, §20.5.6.1.1) take (message, options):
// the message is set when it is not undefined, and the cause when the options
// have one (InstallErrorCause, §20.5.8.1). Errors the engine throws and errors
// a program makes share the prototypes.
const cause = new RangeError('inner');
const error = new Error('outer', { cause });

log(error.message, error.cause === cause, error instanceof Error, error.constructor === Error, String(error));
log('cause' in new Error('x'), 'cause' in new Error('x', {}), 'cause' in new Error('x', { cause: undefined }), new Error('x', 5).message);

const kinds = [TypeError, RangeError, SyntaxError, ReferenceError, EvalError, URIError];

log(kinds.map((Kind) => {
    const made = new Kind('m', { cause: 7 });

    return [made.name, made.message, made.cause, made instanceof Kind, made instanceof Error, made.constructor === Kind].join('/');
}).join(' '));

// Called without new, the constructor still makes the object.
log(Error('called').message, TypeError('t', { cause: 1 }).cause, Error('c') instanceof Error, RangeError() instanceof RangeError);

// No message: none of its own, so it inherits the empty one.
log(new Error().message === '', Object.hasOwn(new Error(), 'message'), Object.hasOwn(new Error('m'), 'message'), Object.hasOwn(new Error(undefined), 'message'));
log(Error.length, TypeError.length, Error.name, URIError.name, Error.prototype.constructor === Error);
log(Object.getPrototypeOf(TypeError.prototype) === Error.prototype, Object.getPrototypeOf(RangeError) === Error, Object.getPrototypeOf(AggregateError) === Error, Object.getPrototypeOf(Error.prototype) === Object.prototype);

let thrown;

try {
    null.x;
} catch(caught) {
    thrown = caught;
}

log(thrown instanceof TypeError, thrown instanceof Error, thrown.constructor === TypeError);

class MyError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = 'MyError';
    }
}

const mine = new MyError('mine', { cause: 'why' });

log(mine.message, mine.cause, mine instanceof MyError, mine instanceof Error, String(mine));
log(new AggregateError([1], 'all', { cause: 2 }).cause);
