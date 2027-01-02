// @module
// Custom statements (GRAMMAR.md §6.10), from modules/statements.bsl, which the directive
// loads from beside this file. 44-statements.ref.js is the reference: each use written
// out by hand as its definition's public code runs it. A use is built in place or as a
// function call; a slot is checked while compiling when the caller wrote constants, and
// when the use runs otherwise; a do: loop takes the body's break and continue, and any
// other loop of the definition's leaves them to the caller's loops.
"use ./modules/statements.bsl";

const scores = new Map([['ada', 3], ['cy', 5], ['eve', 4], ['bob', -1], ['dee', 2]]);

pairs(name, score of scores) {
    if(score === 5)
        continue;

    if(score < 0)
        break;

    log(name + ': ' + score);
}

each(char : 'abc')
    log(char);

timed('the work') {
    log('working');
}

const label = 'named';

timed(label)
    log('ran');

timed('nested') {
    each(letter : ['x', 'y'])
        log(letter);
}

squares(sq of 4)
    log(sq.join());

squares(sq of 2 + 1)
    log(sq.join());

let attempts = 0;

retry(3 times) {
    ++attempts;

    if(attempts < 3)
        throw new Error('not yet');

    log('worked after', attempts);
}

try {
    retry(2 times)
        throw new Error('never');
} catch(error) {
    log('gave up:', error.message);
}

for(const mirror of ['a', '', 'c']) {
    retry(3 times) {
        if(mirror === '')
            continue;

        log('saved ' + mirror);
    }
}

// The checks of values the caller didn't write as constants, when the uses run.
try {
    const wrong = 5;

    timed(wrong)
        log('never');
} catch(error) {
    log(error.name, error.message);
}

try {
    let many = 11;

    retry(many times) {}
} catch(error) {
    log(error.name, error.message);
}

const config = { theme: 'light' };

log('theme', field(theme of config));
field(theme of config) = 'dark';
log('theme now', config.theme, field(theme of config));
log('given', field(mode of config) = 'fast', config.mode);

try {
    const none = null;

    log(field(theme of none));
} catch(error) {
    log(error.name, error.message);
}

function* around(x) {
    twice(x) {
        yield 'middle';
    }
}

log([...around(5)].join());

kept(one) {
    const [table, double] = one;

    log(table.count, JSON.stringify(table.list), table.flag, table.none, String(table.pattern), String(table.big), Object.is(table.negative, -0), table.bytes.join(), table.key === Symbol.iterator, table.shared === Symbol.for('k'), double(21));
}

kept(two)
    log(two[0].count);

// Async uses: at the top level, called without waiting; in an async function, awaited.
const response = { text: () => 'plain words', json: () => ({ games: [1, 2, 3] }), arrayBuffer: () => new Uint8Array([7, 8]).buffer };
const catalog = Promise.resolve(response);
const notes = Promise.resolve(response);

gets(json of catalog) {
    log('games', json.games.length);
}

gets(text of notes)
    log('text', text);

log('after the gets uses');

async function report(source) {
    read(bytes of source) {
        log('bytes', bytes.length, bytes[0]);
    }

    read(json of source)
        log('json games', json.games.join());

    log('report done');
}

report(catalog).then(() => log('report settled'));
