// The Promise members and timers other fixtures leave out: catch, finally,
// withResolvers, try, allSettled, any, race; setInterval and the clear
// functions; an async generator's throw(); disposing of an async iterator; and
// AsyncDisposableStack's adopt and move. Each step awaits the last, so the
// order of the lines is part of the result.

async function* counter() {
    try {
        yield 1;
        yield 2;
    } catch(error) {
        yield 'caught ' + error;
    } finally {
        log('counter finally');
    }
}

async function main() {
    // catch and finally; finally passes the outcome through unless it throws.
    log(await Promise.reject(new Error('no')).catch((error) => 'caught ' + error.message));
    log(await Promise.resolve(1).finally(() => 'ignored'), await Promise.reject(2).finally(() => {}).catch((value) => 'still ' + value), await Promise.resolve(3).finally(() => { throw 'replaced'; }).catch((value) => value));

    const { promise, resolve, reject } = Promise.withResolvers();

    resolve('resolved');
    reject('ignored');
    log(await promise, typeof reject);
    log(await Promise.try(() => 'sync value'), await Promise.try(() => { throw 'sync throw'; }).catch((value) => 'rejected ' + value), await Promise.try((a, b) => a + b, 2, 3), await Promise.try(async () => 'async'));

    // The combinators.
    const settled = await Promise.allSettled([1, Promise.reject('r'), new Promise((done) => setTimeout(done, 5, 't'))]);

    log(settled.map((result) => result.status + ':' + (result.status === 'fulfilled' ? result.value : result.reason)).join(), (await Promise.allSettled([])).length);
    log(await Promise.any([Promise.reject(1), new Promise((done) => setTimeout(done, 10, 'slow')), Promise.resolve('fast')]));

    try {
        await Promise.any([Promise.reject('a'), Promise.reject('b')]);
    } catch(error) {
        log(error.constructor.name, error.errors.join());
    }

    try {
        await Promise.any([]);
    } catch(error) {
        log(error instanceof AggregateError, error.errors.length);
    }

    // The late timer starts only once the early one has fired: two pending
    // timers can fire out of order in Node when its loop stalls past both.
    const early = new Promise((done) => setTimeout(done, 5, 'early'))
        , late  = early.then(() => new Promise((done) => setTimeout(done, 0, 'late')));

    log(await Promise.race([late, early]), await Promise.race([3, Promise.resolve(4)]));
    log(await Promise.race([Promise.reject('first'), Promise.resolve('second')]).catch((value) => 'rejected ' + value));

    // setInterval repeats with its arguments until cleared; either clear
    // function cancels either kind of timer.
    let ticks = '', fired = '';

    await new Promise((done) => {
        const id = setInterval((mark) => {
            ticks += mark;

            if(ticks.length === 3) {
                clearInterval(id);
                done();
            }
        }, 1, 'i');
    });

    clearTimeout(setTimeout(() => { fired += 'timeout'; }, 1));
    clearInterval(setTimeout(() => { fired += 'crossed'; }, 1));
    clearTimeout(setInterval(() => { fired += 'interval'; }, 1));
    clearTimeout(undefined);
    clearInterval(123456);
    await new Promise((done) => setTimeout(done, 15));
    log(ticks, fired === '');

    // An async generator's throw(), started and not.
    const running = counter();

    log((await running.next()).value, (await running.throw('boom')).value, (await running.next()).done);

    try {
        await counter().throw('early');
    } catch(error) {
        log('rejected', error);
    }

    // Leaving an `await using` block disposes of the generator, which returns.
    {
        await using live = counter();

        log((await live.next()).value);
    }

    log(await counter()[Symbol.asyncDispose]());

    // adopt and move.
    {
        await using stack = new AsyncDisposableStack();

        stack.adopt('resource', async (value) => log('adopted', value));
        stack.defer(() => log('deferred'));
    }

    const original = new AsyncDisposableStack();

    original.adopt(1, (value) => log('moved', value));

    const moved = original.move();

    log(original.disposed, moved.disposed);
    await moved.disposeAsync();
    log(moved.disposed);

    try {
        original.adopt(2, () => {});
    } catch(error) {
        log(error.constructor.name);
    }

    try {
        moved.adopt(3, 'not callable');
    } catch(error) {
        log(error.constructor.name);
    }
}

main().then(() => log('done'), (error) => log('failed', String(error)));
