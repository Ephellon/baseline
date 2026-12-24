// A label on a loop names the loop itself, however the loop is lowered, so
// `continue` and `break` reach it from nested loops; and every label of a
// chain on one loop is in its label set (§8.3.3, §14.13.4).
const seen = [];

outer: for(const x of [1, 2, 3]) {
    for(const y of ['a', 'b']) {
        if(y === 'b')
            continue outer;

        seen.push(x + y);
    }
}

log('for-of:', seen.join());
seen.length = 0;

keys: for(const key in { a: 1, b: 2, c: 3 }) {
    for(var n = 0; n < 2; ++n) {
        if(key === 'b')
            continue keys;

        if(n === 1)
            break;

        seen.push(key);
    }
}

log('for-in:', seen.join());
seen.length = 0;

pairs: for(const [x, y] of [[1, 2], [3, 4], [5, 6]]) {
    if(x === 3)
        continue pairs;

    if(x === 5)
        break pairs;

    seen.push(x + y);
}

log('destructuring:', seen.join());
seen.length = 0;

first: second: for(let i = 0; i < 4; ++i) {
    seen.push(() => i);

    if(i === 1)
        continue first;

    if(i === 2)
        continue second;

    if(i === 3)
        break first;
}

log('two labels:', seen.map((f) => f()).join());
seen.length = 0;

counting: while(seen.length < 3) {
    seen.push('w');

    do {
        continue counting;
    } while(false);
}

log('while:', seen.join());
seen.length = 0;

// A for-of left early closes its iterator.
const closing = {
    [Symbol.iterator]() {
        let n = 0;

        return {
            next: () => ({ value: n++, done: n > 5 }),
            return: () => { seen.push('closed'); return {}; }
        };
    }
};

each: for(const n of closing) {
    for(const m of [n]) {
        if(m === 1)
            continue each;

        if(m === 3)
            break each;

        seen.push(m);
    }
}

log('closing:', seen.join());
seen.length = 0;

function* labelledGenerator() {
    rows: for(const row of [[1, 2], [3, 4]]) {
        for(const cell of row) {
            if(cell === 2)
                continue rows;

            yield cell;
        }
    }
}

log('generator:', [...labelledGenerator()].join());

async function labelledAsync() {
    const got = [];

    items: for await(const item of [Promise.resolve(1), 2, Promise.resolve(3)]) {
        for(const n of [item, item * 10]) {
            if(n === 20)
                continue items;

            got.push(n);
        }
    }

    return got.join();
}

labelledAsync().then((text) => log('for-await:', text));
