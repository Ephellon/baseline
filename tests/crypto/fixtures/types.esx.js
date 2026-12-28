// @wsh-only
// What only the crypto folder has, or has as the standards say where Node differs:
// QuotaExceededError as its own interface (Web IDL §2.8.3), and Web IDL's TypeError
// for an argument that is not an ArrayBufferView. Node throws a DOMException named
// "QuotaExceededError", and a TypeMismatchError for a plain array.

function attempt(label, run) {
    try {
        console.log(label, '->', run());
    } catch(error) {
        console.log(label, '->', error.name, error.code, error instanceof DOMException, error instanceof QuotaExceededError);
    }
}

attempt('a plain array', () => crypto.getRandomValues([1, 2, 3]));
attempt('a number', () => crypto.getRandomValues(5));
attempt('nothing', () => crypto.getRandomValues());

try {
    crypto.getRandomValues(new Uint16Array(32769));
} catch(error) {
    console.log('over the quota:', error.name, error.code, error.quota, error.requested, error instanceof QuotaExceededError, error instanceof DOMException);
}

const made = new QuotaExceededError('Too much', { quota: 10, requested: 12 });

console.log('made:', made.name, made.message, made.code, made.quota, made.requested, String(made));

const bare = new QuotaExceededError();

console.log('bare:', JSON.stringify(bare.message), bare.quota, bare.requested);

attempt('quota below 0', () => new QuotaExceededError('', { quota: -1 }));
attempt('requested below 0', () => new QuotaExceededError('', { requested: -1 }));
attempt('requested below quota', () => new QuotaExceededError('', { quota: 5, requested: 4 }));
attempt('quota not finite', () => new QuotaExceededError('', { quota: Infinity }));
attempt('options not an object', () => new QuotaExceededError('', 5));
attempt('a Symbol message', () => new DOMException(Symbol('x')));

console.log('class string:', Object.prototype.toString.call(made), 'subtle:', Object.prototype.toString.call(crypto.subtle));
