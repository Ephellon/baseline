// await using disposes as soon as the block exits and awaits exactly where
// DisposeResources does (ES2027 draft §7.5.4): an async dispose result, a sync dispose
// method's wrapper (whose own result is never awaited), and one Await for any
// run of null resources. Each case runs beside a chain of numbered jobs.

const cases = {
    async a(out) {
        await using x = { async [Symbol.asyncDispose]() { out.push('dispose'); } };
        out.push('body');
    },

    async b(out) {
        await using x = { [Symbol.dispose]() { out.push('dispose'); return { then(resolve) { out.push('then called'); resolve(); } }; } };
        out.push('body');
    },

    async c(out) {
        {
            await using x = null, y = undefined;
            using z = { [Symbol.dispose]() { out.push('z'); } };
            out.push('body');
        }

        out.push('after');
    },

    async d(out) {
        {
            await using x = null, y = null;
            out.push('body');
        }

        out.push('after');
    },

    async e(out) {
        try {
            await using x = { [Symbol.dispose]() { out.push('dispose'); throw new Error('e'); } };
            out.push('body');
        } catch(error) {
            out.push('caught');
        }
    },

    async f(out) {
        for(const flag of [false, true]) {
            if(flag)
                break;

            await using x = { async [Symbol.asyncDispose]() { out.push('loop dispose'); } };
        }

        {
            if(out.length) {
                out.push('skip');
            } else {
                await using never = null;
            }
        }

        out.push('end');
    }
};

const names = Object.keys(cases);

function run(index) {
    if(index === names.length)
        return;

    const out = [];
    let chain = Promise.resolve();

    for(let step = 1; step <= 5; ++step)
        chain = chain.then(() => out.push('t' + step));

    cases[names[index]](out).then(() => out.push('resolved'));
    out.push('sync after');

    setTimeout(() => {
        log(names[index], out.join(' '));
        run(index + 1);
    }, 0);
}

run(0);
