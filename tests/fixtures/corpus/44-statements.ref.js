// @module
// Reference for 44-statements.esx.js in standard JS: each use written out by hand as its
// definition's public code (modules/statements.bsl) runs it, with its checks, and with
// what its private code worked out while compiling written as literals.
function check(ok, error) {
    if(!ok)
        throw error;
}

const scores = new Map([['ada', 3], ['cy', 5], ['eve', 4], ['bob', -1], ['dee', 2]]);

for(const [name, score] of scores) {
    if(score === 5)
        continue;

    if(score < 0)
        break;

    log(name + ': ' + score);
}

for(const char of 'abc')
    log(char);

function timed(label, body) {
    check(typeof label === 'string', new TypeError('timed: label must be a string'));

    const started = Date.now();

    try {
        body();
    } finally {
        log(label + ': done', Date.now() >= started);
    }
}

timed('the work', () => {
    log('working');
});

const label = 'named';

timed(label, () => log('ran'));

timed('nested', () => {
    for(const letter of ['x', 'y'])
        log(letter);
});

{
    const sq = [1, 4, 9, 16];

    log(sq.join());
}

{
    const sq = [1, 4, 9];

    log(sq.join());
}

let attempts = 0;

for(let attempt = 1; ; ++attempt) {
    try {
        ++attempts;

        if(attempts < 3)
            throw new Error('not yet');

        log('worked after', attempts);

        break;
    } catch(error) {
        if(attempt >= 3)
            throw error;
    }
}

try {
    for(let attempt = 1; ; ++attempt) {
        try {
            throw new Error('never');

            break;
        } catch(error) {
            if(attempt >= 2)
                throw error;
        }
    }
} catch(error) {
    log('gave up:', error.message);
}

mirrors: for(const mirror of ['a', '', 'c']) {
    for(let attempt = 1; ; ++attempt) {
        try {
            if(mirror === '')
                continue mirrors;

            log('saved ' + mirror);

            break;
        } catch(error) {
            if(attempt >= 3)
                throw error;
        }
    }
}

try {
    const wrong = 5;

    timed(wrong, () => log('never'));
} catch(error) {
    log(error.name, error.message);
}

try {
    let many = 11;

    check(typeof many === 'number', new TypeError('retry: count must be a number'));
    check(many >= 1 && many <= 10, new RangeError('retry: count must be from 1 to 10'));
} catch(error) {
    log(error.name, error.message);
}

function record(value) {
    check(typeof value === 'object' && value !== null && !Array.isArray(value), new TypeError('field: record must be an object'));

    return value;
}

const config = { theme: 'light' };

log('theme', record(config).theme);
record(config).theme = 'dark';
log('theme now', config.theme, record(config).theme);
log('given', record(config).mode = 'fast', config.mode);

try {
    const none = null;

    log(record(none).theme);
} catch(error) {
    log(error.name, error.message);
}

function* around(x) {
    yield x;
    yield 'middle';
    yield x;
}

log([...around(5)].join());

{
    const one = [{ count: 1, list: [1, [2, 3]], flag: true, none: null, pattern: /a+b/gi, big: 12n, negative: -0, bytes: new Uint8Array([1, 2]), key: Symbol.iterator, shared: Symbol.for('k') }, (x) => x * 2];
    const [table, double] = one;

    log(table.count, JSON.stringify(table.list), table.flag, table.none, String(table.pattern), String(table.big), Object.is(table.negative, -0), table.bytes.join(), table.key === Symbol.iterator, table.shared === Symbol.for('k'), double(21));
}

{
    const two = [{ count: 2, list: [1, [2, 3]], flag: true, none: null, pattern: /a+b/gi, big: 12n, negative: -0, bytes: new Uint8Array([1, 2]), key: Symbol.iterator, shared: Symbol.for('k') }, (x) => x * 2];

    log(two[0].count);
}

const response = { text: () => 'plain words', json: () => ({ games: [1, 2, 3] }), arrayBuffer: () => new Uint8Array([7, 8]).buffer };
const catalog = Promise.resolve(response);
const notes = Promise.resolve(response);

((promise) => {
    check(promise instanceof Promise, new TypeError('gets: promise must be a Promise'));

    (async () => {
        const json = await promise.then(r => r.json());

        log('games', json.games.length);
    })();
})(catalog);

((promise) => {
    check(promise instanceof Promise, new TypeError('gets: promise must be a Promise'));

    (async () => {
        const text = await promise.then(r => r.text());

        log('text', text);
    })();
})(notes);

log('after the gets uses');

async function report(source) {
    {
        const promise = source;

        check(promise instanceof Promise, new TypeError('read: promise must be a Promise'));

        const bytes = new Uint8Array(await promise.then(r => r.arrayBuffer()));

        log('bytes', bytes.length, bytes[0]);
    }

    {
        const promise = source;

        check(promise instanceof Promise, new TypeError('read: promise must be a Promise'));

        const json = await promise.then(r => r.json());

        log('json games', json.games.join());
    }

    log('report done');
}

report(catalog).then(() => log('report settled'));
