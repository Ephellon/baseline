// Corpus §19: async functions, await, async generators, and job ordering.
// The order of the log lines is part of the test.
log("sync start");

async function fetchData(v) {
    const response = await Promise.resolve(v);
    return response * 2;
}

const asyncArrow = async (x) => await Promise.resolve(x * 2);

async function parallelWork() {
    const [pa, pb, pc] = await Promise.all([
        Promise.resolve(1),
        Promise.resolve(2),
        Promise.resolve(3)
    ]);
    return pa + pb + pc;
}

async function* asyncGen() {
    yield await Promise.resolve(1);
    yield await Promise.resolve(2);
}

fetchData(21).then(v => log("fetchData", v));
asyncArrow(5).then(v => log("asyncArrow", v));
parallelWork().then(v => log("parallelWork", v));

(async () => {
    const out = [];
    for await (const v of asyncGen()) out.push(v);
    log("asyncGen", out);
})();

(async () => {
    try {
        await Promise.reject(new TypeError("x"));
    } catch (e) {
        log("caught", e);
    }
})();

Promise.resolve().then(() => log("microtask"));
setTimeout(() => log("timer"), 0);
log("sync end");
