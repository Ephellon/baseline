// Stress: a job scheduler on promises, with the async corners a scheduler rarely
// needs. Thenables that resolve twice or throw after resolving, an async
// generator that delegates to another, for await over plain values and promises,
// break out of for await (which calls the iterator's return), await in a
// computed key, a template and a for-of head, finally after return, Promise.any's
// AggregateError, and where microtasks fall against a timer.
const order = [];
const note = (what) => order.push(what);

const twice = { then(resolve) { resolve('first'); resolve('second'); } };
const late = { then(resolve, reject) { resolve('kept'); throw new Error('ignored'); } };
const tick = (value) => Promise.resolve().then(() => value);

class Scheduler {
    jobs = [];
    ran = 0;

    add = async (name, work) => {
        this.jobs.push(name);
        return work();
    };

    async *drain() {
        while(this.jobs.length) {
            this.ran++;
            yield this.jobs.shift();
        }

        return 'empty';
    }
}

async function* everything(scheduler) {
    yield 'start';
    const result = yield* scheduler.drain();

    yield 'drain said ' + result;
}

async function finallyAfterReturn() {
    try {
        return 'returned';
    } finally {
        await tick();
        note('finally ran');
    }
}

async function main() {
    log('thenables', await twice, await late, await { then: (r) => r(await_inside()) });

    const scheduler = new Scheduler();
    const results = await Promise.all([
        scheduler.add('a', () => 1),
        scheduler.add('b', () => tick(2)),
        scheduler.add('c', async () => { await null; return 3; }),
        4,
    ]);

    log('all', results.join(), scheduler.jobs.join());

    const seen = [];

    for await (const step of everything(scheduler))
        seen.push(step);

    log('delegated', seen.join(' > '), scheduler.ran);

    // for await over a plain array: each element, promise or not, is awaited.
    const mixed = [];

    for await (const value of [tick('p'), 'plain', Promise.resolve('r')])
        mixed.push(value);

    log('for await sync', mixed.join());

    let returned = false;
    const endless = {
        [Symbol.asyncIterator]() {
            let n = 0;

            return {
                next: () => Promise.resolve({ value: n++, done: false }),
                return: async () => (returned = true, { done: true }),
            };
        },
    };

    let last;

    find: for await (const n of endless) {
        for(const m of [n])
            if(m === 3) {
                last = m;
                break find;
            }
    }

    log('break for await', last, returned);

    const key = await tick('dynamic');
    const record = { [await tick('k') + 1]: `${await tick('v')}-${await tick(1)}`, [key]: true };

    log('await in literals', JSON.stringify(record));

    const total = [];

    for(const n of await tick([1, 2, 3]))
        total.push(n * await tick(10));

    log('await in for-of', total.join());
    log('finally after return', await finallyAfterReturn(), order.join());

    const outcomes = await Promise.allSettled([tick('ok'), Promise.reject(new RangeError('bad')), twice]);

    log('settled', outcomes.map((o) => o.status[0] + ':' + (o.value ?? o.reason.name)).join());

    try {
        await Promise.any([Promise.reject(1), Promise.reject(new Error('two'))]);
    } catch(error) {
        log('any', error.name, error.errors.length, error.errors[0], error.errors[1].message);
    }

    log('race', await Promise.race([tick('slow'), 'fast', Promise.resolve('resolved')]));

    try {
        await tick().then(() => { throw new TypeError('from then'); });
    } catch {
        log('caught without a binding');
    }
}

function await_inside() {
    return 'named like await';
}

// Microtasks run before the timer; the timer's own microtask before its next.
setTimeout(() => {
    note('timer');
    queueMicrotask(() => note('timer microtask'));
    setTimeout(() => log('order', order.join(' | ')), 0);
}, 0);
queueMicrotask(() => note('microtask'));
Promise.resolve().then(() => note('then'));
note('sync');

main().then(() => note('main done'), (error) => log('main failed', error.name, error.message));
